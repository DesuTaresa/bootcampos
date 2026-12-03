import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createApp } from "../src/app";
import { ValidationError } from "../src/lib/errors";
import {
  assertValidDateRange,
  slugifyTitle,
} from "../src/modules/bootcamps/bootcamps.service";
import {
  createBatchSchema,
  createBootcampSchema,
} from "../src/modules/bootcamps/bootcamps.schema";
import {
  createCourseSchema,
  createLessonSchema,
  createModuleSchema,
} from "../src/modules/curriculum/curriculum.schema";

async function requestApp(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    headers?: Record<string, string>;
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
          ...(options.headers || {}),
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

test("slugifyTitle and assertValidDateRange enforce valid metadata", () => {
  assert.equal(
    slugifyTitle("  Full-Stack Web Development (2026)! "),
    "full-stack-web-development-2026"
  );

  const start = new Date("2026-09-01T00:00:00Z");
  const end = new Date("2026-12-01T00:00:00Z");

  assert.doesNotThrow(() => assertValidDateRange(start, end));
  assert.throws(() => assertValidDateRange(end, start), ValidationError);
  assert.throws(() => assertValidDateRange(start, start), ValidationError);
});

test("Bootcamp, batch, and curriculum Zod schemas validate inputs", () => {
  const validBootcamp = createBootcampSchema.safeParse({
    title: "Backend Engineering Track",
    description: "Learn Node.js, TypeScript, and PostgreSQL in depth.",
    durationWeeks: 12,
    price: 1999,
  });
  assert.equal(validBootcamp.success, true);

  const badBootcamp = createBootcampSchema.safeParse({
    title: "Hi",
    description: "Short",
    minAttendancePct: 150,
  });
  assert.equal(badBootcamp.success, false);

  const badBatch = createBatchSchema.safeParse({
    bootcampId: "not-a-uuid",
    name: "Cohort A",
    code: "bad code!",
    startDate: "2026-09-01",
    endDate: "2026-12-01",
  });
  assert.equal(badBatch.success, false);

  const validCourse = createCourseSchema.safeParse({
    bootcampId: "550e8400-e29b-41d4-a716-446655440000",
    title: "TypeScript Foundations",
    description: "Strict types, generics, and domain modeling.",
  });
  assert.equal(validCourse.success, true);

  const validModule = createModuleSchema.safeParse({
    courseId: "550e8400-e29b-41d4-a716-446655440000",
    title: "Module 1: Type System",
  });
  assert.equal(validModule.success, true);

  const validLesson = createLessonSchema.safeParse({
    moduleId: "550e8400-e29b-41d4-a716-446655440000",
    title: "Lesson 1: Generics",
    videoUrl: "https://example.com/video.mp4",
    attachmentUrl: "https://example.com/slides.pdf",
    durationMins: 45,
  });
  assert.equal(validLesson.success, true);
});

test("HTTP bootcamp, batch, curriculum, and public catalog routes enforce auth and validation", async () => {
  const bootcampsNoAuth = await requestApp("/api/bootcamps");
  assert.equal(bootcampsNoAuth.status, 401);

  const batchesNoAuth = await requestApp("/api/batches");
  assert.equal(batchesNoAuth.status, 401);

  const coursesNoAuth = await requestApp(
    "/api/courses?bootcampId=550e8400-e29b-41d4-a716-446655440000"
  );
  assert.equal(coursesNoAuth.status, 401);

  const modulesNoAuth = await requestApp("/api/modules", {
    method: "POST",
    body: {},
  });
  assert.equal(modulesNoAuth.status, 401);

  const lessonsNoAuth = await requestApp(
    "/api/lessons/550e8400-e29b-41d4-a716-446655440000"
  );
  assert.equal(lessonsNoAuth.status, 401);

  const badPublicQuery = await requestApp("/api/public/bootcamps?page=abc");
  assert.equal(badPublicQuery.status, 400);
  assert.equal(badPublicQuery.body.error.code, "VALIDATION_FAILED");
});
