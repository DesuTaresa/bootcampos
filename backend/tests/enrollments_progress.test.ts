import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { AttendanceStatus } from "@prisma/client";
import { createApp } from "../src/app";
import { ConflictError } from "../src/lib/errors";
import { assertBatchCapacityAvailable } from "../src/modules/enrollments/enrollments.service";
import {
  createEnrollmentSchema,
  updateEnrollmentStatusSchema,
} from "../src/modules/enrollments/enrollments.schema";
import {
  calculateProgressMetrics,
  evaluateBootcampCompletion,
} from "../src/modules/progress/progress.service";

async function requestApp(
  path: string,
  options: {
    method?: string;
    body?: unknown;
  } = {}
): Promise<{ status: number; body: any }> {
  const app = createApp();
  const server = app.listen(0);

  return new Promise((resolve, reject) => {
    const address = server.address();
    if (!address || typeof address === "string") {
      server.close();
      return reject(new Error("Failed to bind test server"));
    }

    const payload = options.body ? JSON.stringify(options.body) : undefined;
    const req = http.request(
      `http://127.0.0.1:${address.port}${path}`,
      {
        method: options.method || "GET",
        headers: {
          "Content-Type": "application/json",
          ...(payload ? { "Content-Length": Buffer.byteLength(payload).toString() } : {}),
        },
      },
      (res) => {
        let raw = "";
        res.on("data", (chunk) => (raw += chunk));
        res.on("end", () => {
          server.close();
          let parsed: unknown = raw;
          try {
            parsed = JSON.parse(raw);
          } catch {
            // keep raw text
          }
          resolve({ status: res.statusCode ?? 0, body: parsed });
        });
      }
    );

    req.on("error", (err) => {
      server.close();
      reject(err);
    });

    if (payload) {
      req.write(payload);
    }
    req.end();
  });
}

test("assertBatchCapacityAvailable enforces maximum cohort size", () => {
  assert.doesNotThrow(() => assertBatchCapacityAvailable(29, 30));
  assert.throws(() => assertBatchCapacityAvailable(30, 30), ConflictError);
  assert.throws(() => assertBatchCapacityAvailable(35, 30), ConflictError);
});

test("calculateProgressMetrics computes weighted composite score and edge cases", () => {
  // Partial student progress:
  // Lessons: 5/10 = 50% (weight 0.35 -> 17.5)
  // Assignments: 1 graded at 90/100 + 1 pending (50) out of 2 = 70% (weight 0.35 -> 24.5)
  // Quizzes: 1/2 = 50% (weight 0.15 -> 7.5)
  // Attendance: 1 PRESENT (1) + 1 LATE (0.75) out of 2 = 88% (weight 0.15 -> 13.2)
  // Composite ~= 63%
  const partial = calculateProgressMetrics({
    completedLessons: 5,
    totalLessons: 10,
    completedMandatoryLessons: 5,
    totalMandatoryLessons: 8,
    totalAssignments: 2,
    submissions: [
      { score: 90, maxScore: 100 },
      { score: null, maxScore: 100 },
    ],
    passedQuizIdsCount: 1,
    totalQuizzes: 2,
    conductedClasses: 2,
    attendances: [
      { status: AttendanceStatus.PRESENT },
      { status: AttendanceStatus.LATE },
    ],
    totalMilestones: 4,
    approvedMilestones: 2,
  });

  assert.equal(partial.lessonProgress, 50);
  assert.equal(partial.pendingLessons, 5);
  assert.equal(partial.assignmentProgress, 70);
  assert.equal(partial.averageAssignmentGrade, 90);
  assert.equal(partial.quizProgress, 50);
  assert.equal(partial.attendanceRate, 88);
  assert.equal(partial.projectProgress, 50);
  assert.equal(partial.compositeScore, 63);

  // Empty curriculum edge case defaults cleanly to 100%
  const empty = calculateProgressMetrics({
    completedLessons: 0,
    totalLessons: 0,
    completedMandatoryLessons: 0,
    totalMandatoryLessons: 0,
    totalAssignments: 0,
    submissions: [],
    passedQuizIdsCount: 0,
    totalQuizzes: 0,
    conductedClasses: 0,
    attendances: [],
    totalMilestones: 0,
    approvedMilestones: 0,
  });
  assert.equal(empty.compositeScore, 100);
});

test("evaluateBootcampCompletion enforces configurable graduation requirements", () => {
  const readyMetrics = calculateProgressMetrics({
    completedLessons: 10,
    totalLessons: 10,
    completedMandatoryLessons: 8,
    totalMandatoryLessons: 8,
    totalAssignments: 2,
    submissions: [
      { score: 85, maxScore: 100 },
      { score: 95, maxScore: 100 },
    ],
    passedQuizIdsCount: 1,
    totalQuizzes: 1,
    conductedClasses: 4,
    attendances: [
      { status: AttendanceStatus.PRESENT },
      { status: AttendanceStatus.PRESENT },
      { status: AttendanceStatus.PRESENT },
      { status: AttendanceStatus.LATE },
    ],
    totalMilestones: 2,
    approvedMilestones: 2,
  });

  const eligible = evaluateBootcampCompletion(readyMetrics, {
    minAttendancePct: 80,
    minAssignmentAvgPct: 75,
    requireCapstone: true,
  });
  assert.equal(eligible.isEligibleForCompletion, true);

  // If capstone is required and only 1 of 2 milestones approved -> ineligible
  const missingCapstone = evaluateBootcampCompletion(
    { ...readyMetrics, approvedMilestones: 1 },
    {
      minAttendancePct: 80,
      minAssignmentAvgPct: 75,
      requireCapstone: true,
    }
  );
  assert.equal(missingCapstone.isEligibleForCompletion, false);
  assert.equal(missingCapstone.requirements.capstone.satisfied, false);
});

test("Enrollment Zod schemas and HTTP endpoints enforce validation and auth", async () => {
  const validEnroll = createEnrollmentSchema.safeParse({
    batchId: "550e8400-e29b-41d4-a716-446655440000",
  });
  assert.equal(validEnroll.success, true);

  const badStatus = updateEnrollmentStatusSchema.safeParse({
    status: "UNKNOWN_STATUS",
  });
  assert.equal(badStatus.success, false);

  const enrollmentsNoAuth = await requestApp("/api/enrollments");
  assert.equal(enrollmentsNoAuth.status, 401);

  const progressNoAuth = await requestApp(
    "/api/progress/enrollments/550e8400-e29b-41d4-a716-446655440000"
  );
  assert.equal(progressNoAuth.status, 401);

  const continueNoAuth = await requestApp(
    "/api/progress/enrollments/550e8400-e29b-41d4-a716-446655440000/continue"
  );
  assert.equal(continueNoAuth.status, 401);

  const completeNoAuth = await requestApp(
    "/api/progress/lessons/550e8400-e29b-41d4-a716-446655440000/complete",
    { method: "POST" }
  );
  assert.equal(completeNoAuth.status, 401);
});
