import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createApp } from "../src/app";
import { ValidationError } from "../src/lib/errors";
import { assertScoreWithinMaxScore } from "../src/modules/assessments/assignments.service";
import { gradeQuizQuestions } from "../src/modules/assessments/quizzes.service";
import {
  createProjectSchema,
  createQuizSchema,
  submitAssignmentSchema,
  submitMilestoneSchema,
} from "../src/modules/assessments/assessments.schema";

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

test("assertScoreWithinMaxScore validates grading bounds", () => {
  assert.doesNotThrow(() => assertScoreWithinMaxScore(0, 100));
  assert.doesNotThrow(() => assertScoreWithinMaxScore(95.5, 100));
  assert.throws(() => assertScoreWithinMaxScore(-1, 100), ValidationError);
  assert.throws(() => assertScoreWithinMaxScore(101, 100), ValidationError);
});

test("gradeQuizQuestions calculates scores, pass status, and explanations", () => {
  const questions = [
    {
      id: "q1",
      points: 10,
      explanation: "Strict mode catches null/undefined bugs early.",
      options: [
        { id: "o1", isCorrect: true },
        { id: "o2", isCorrect: false },
      ],
    },
    {
      id: "q2",
      points: 20,
      explanation: "Prisma uses parameterized queries.",
      options: [
        { id: "o3", isCorrect: false },
        { id: "o4", isCorrect: true },
      ],
    },
  ];

  // Answered q2 (20pts) correctly, q1 wrong -> 20/30 = 67%
  const failedAttempt = gradeQuizQuestions(
    questions,
    [
      { questionId: "q1", selectedOptionId: "o2" },
      { questionId: "q2", selectedOptionId: "o4" },
    ],
    70
  );
  assert.equal(failedAttempt.earnedPoints, 20);
  assert.equal(failedAttempt.totalPoints, 30);
  assert.equal(failedAttempt.percentageScore, 67);
  assert.equal(failedAttempt.passed, false);

  // Both correct -> 100% PASSED
  const passedAttempt = gradeQuizQuestions(
    questions,
    [
      { questionId: "q1", selectedOptionId: "o1" },
      { questionId: "q2", selectedOptionId: "o4" },
    ],
    70
  );
  assert.equal(passedAttempt.percentageScore, 100);
  assert.equal(passedAttempt.passed, true);
});

test("Assessment, quiz, and project Zod schemas enforce business rules", () => {
  // Empty submission rejected
  assert.equal(submitAssignmentSchema.safeParse({}).success, false);
  assert.equal(
    submitAssignmentSchema.safeParse({
      githubRepo: "https://github.com/student/rest-api",
    }).success,
    true
  );

  // Quiz question without any correct option rejected
  const quizWithoutCorrectOption = createQuizSchema.safeParse({
    courseId: "550e8400-e29b-41d4-a716-446655440000",
    title: "TypeScript Quiz",
    questions: [
      {
        prompt: "What is TypeScript?",
        options: [
          { text: "Option A", isCorrect: false },
          { text: "Option B", isCorrect: false },
        ],
      },
    ],
  });
  assert.equal(quizWithoutCorrectOption.success, false);

  // Project with milestones validated
  const validProject = createProjectSchema.safeParse({
    bootcampId: "550e8400-e29b-41d4-a716-446655440000",
    title: "Capstone SaaS Platform",
    description: "Build a full-stack multi-tenant application.",
    milestones: [
      {
        title: "Database & Auth",
        description: "Implement Prisma schema and JWT auth.",
      },
    ],
  });
  assert.equal(validProject.success, true);

  assert.equal(
    submitMilestoneSchema.safeParse({ repoUrl: "not-a-url" }).success,
    false
  );
});

test("HTTP assessment, quiz, and project endpoints enforce authentication", async () => {
  const assignmentsNoAuth = await requestApp(
    "/api/assignments?courseId=550e8400-e29b-41d4-a716-446655440000"
  );
  assert.equal(assignmentsNoAuth.status, 401);

  const mySubsNoAuth = await requestApp("/api/submissions/mine");
  assert.equal(mySubsNoAuth.status, 401);

  const quizzesNoAuth = await requestApp(
    "/api/quizzes?courseId=550e8400-e29b-41d4-a716-446655440000"
  );
  assert.equal(quizzesNoAuth.status, 401);

  const projectsNoAuth = await requestApp(
    "/api/projects?bootcampId=550e8400-e29b-41d4-a716-446655440000"
  );
  assert.equal(projectsNoAuth.status, 401);

  const milestoneSubmitNoAuth = await requestApp(
    "/api/milestones/550e8400-e29b-41d4-a716-446655440000/submit",
    { method: "POST", body: { repoUrl: "https://github.com/user/repo" } }
  );
  assert.equal(milestoneSubmitNoAuth.status, 401);
});
