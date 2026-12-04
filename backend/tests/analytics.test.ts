import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { RiskLevel } from "@prisma/client";
import { createApp } from "../src/app";
import { evaluateStudentRiskScore } from "../src/modules/analytics/ews.service";
import { computeTrainerPerformanceMetrics } from "../src/modules/analytics/trainerPerformance.service";
import {
  resolveEwsAlertSchema,
  submitTrainerFeedbackSchema,
  trainerPerformanceQuerySchema,
} from "../src/modules/analytics/analytics.schema";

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

test("evaluateStudentRiskScore classifies LOW, MODERATE, and CRITICAL risk levels", () => {
  // Healthy student with no graded work yet -> LOW (0)
  const healthy = evaluateStudentRiskScore({
    attendanceRate: 95,
    overdueAssignmentCount: 0,
    averageAssessmentGrade: null,
    daysSinceLastActivity: 1,
  });
  assert.equal(healthy.riskLevel, RiskLevel.LOW);
  assert.equal(healthy.riskScore, 0);
  assert.equal(healthy.triggers.length, 0);

  // Sub-threshold attendance (25) + 1 overdue (20) -> MODERATE (45)
  const moderate = evaluateStudentRiskScore({
    attendanceRate: 75,
    overdueAssignmentCount: 1,
    averageAssessmentGrade: 72,
    daysSinceLastActivity: 2,
  });
  assert.equal(moderate.riskLevel, RiskLevel.MODERATE);
  assert.equal(moderate.riskScore, 45);
  assert.equal(moderate.triggers.length, 2);

  // Severe attendance (40) + 3 overdue (35) + failing grade (30) + inactive 10d (25) -> capped at 100 CRITICAL
  const critical = evaluateStudentRiskScore({
    attendanceRate: 50,
    overdueAssignmentCount: 3,
    averageAssessmentGrade: 40,
    daysSinceLastActivity: 10,
  });
  assert.equal(critical.riskLevel, RiskLevel.CRITICAL);
  assert.equal(critical.riskScore, 100);
  assert.equal(critical.triggers.length, 4);
});

test("computeTrainerPerformanceMetrics computes adherence, consistency, turnaround, and averages", () => {
  const t0 = new Date("2026-10-01T10:00:00Z");
  const t1 = new Date("2026-10-01T22:00:00Z"); // 12 hours turnaround
  const t2 = new Date("2026-10-02T10:00:00Z"); // 24 hours turnaround

  const metrics = computeTrainerPerformanceMetrics({
    assignedCoursesCount: 2,
    assignedBatchesCount: 2,
    studentsTrainedCount: 20,
    completedEnrollmentsCount: 15,
    scheduledClassesCount: 10,
    completedClassesCount: 8,
    conductedWithAttendanceCount: 7,
    gradedSubmissions: [
      { score: 90, maxScore: 100, submittedAt: t0, gradedAt: t1 },
      { score: 80, maxScore: 100, submittedAt: t0, gradedAt: t2 },
    ],
    pendingGradingCount: 3,
    learningMaterialCount: 18,
    ratingAverage: 4.85,
    ratingCount: 14,
  });

  assert.equal(metrics.scheduleAdherencePct, 80);
  assert.equal(metrics.attendanceRecordingConsistencyPct, 88);
  assert.equal(metrics.courseCompletionRatePct, 75);
  assert.equal(metrics.gradedSubmissionsCount, 2);
  assert.equal(metrics.avgGradingTurnaroundHours, 18);
  assert.equal(metrics.avgStudentScorePct, 85);
  assert.equal(metrics.ratingAverage, 4.85);
});

test("EWS and trainer performance Zod schemas validate inputs", () => {
  assert.equal(resolveEwsAlertSchema.safeParse({ actionTaken: "ok" }).success, false);
  assert.equal(
    resolveEwsAlertSchema.safeParse({
      actionTaken: "Met with student for 1-on-1 study plan review.",
    }).success,
    true
  );

  assert.equal(
    submitTrainerFeedbackSchema.safeParse({
      batchId: "550e8400-e29b-41d4-a716-446655440000",
      rating: 6,
    }).success,
    false
  );
  assert.equal(
    submitTrainerFeedbackSchema.safeParse({
      batchId: "550e8400-e29b-41d4-a716-446655440000",
      rating: 5,
      comment: "Very clear explanations!",
    }).success,
    true
  );

  assert.equal(
    trainerPerformanceQuerySchema.safeParse({
      startDate: "2026-10-01",
      endDate: "2026-10-31",
    }).success,
    true
  );
});

test("HTTP EWS and trainer performance endpoints enforce authentication", async () => {
  const ewsAlerts = await requestApp("/api/ews/alerts");
  assert.equal(ewsAlerts.status, 401);

  const myAlerts = await requestApp("/api/ews/my-alerts");
  assert.equal(myAlerts.status, 401);

  const evaluateNoAuth = await requestApp("/api/ews/evaluate", {
    method: "POST",
    body: {},
  });
  assert.equal(evaluateNoAuth.status, 401);

  const allTrainersNoAuth = await requestApp("/api/trainers/performance");
  assert.equal(allTrainersNoAuth.status, 401);

  const myPerfNoAuth = await requestApp("/api/trainers/performance/me");
  assert.equal(myPerfNoAuth.status, 401);
});
