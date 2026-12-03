import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { AttendanceStatus } from "@prisma/client";
import { createApp } from "../src/app";
import { ValidationError } from "../src/lib/errors";
import {
  assertValidScheduleWindow,
  qualifyAttendanceFromDuration,
} from "../src/modules/attendance/classes.service";
import { calculateAttendancePercentage } from "../src/modules/attendance/attendance.service";
import {
  createClassSchema,
  markAttendanceBulkSchema,
  telemetryPulseSchema,
} from "../src/modules/attendance/attendance.schema";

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

test("assertValidScheduleWindow and qualifyAttendanceFromDuration enforce live session rules", () => {
  const start = new Date("2026-10-01T10:00:00Z");
  const end = new Date("2026-10-01T11:30:00Z");
  assert.doesNotThrow(() => assertValidScheduleWindow(start, end));
  assert.throws(() => assertValidScheduleWindow(end, start), ValidationError);

  // 90-minute scheduled class:
  // >= 80% (>= 72 mins) -> PRESENT
  // 50%..79% (45..71 mins) -> LATE
  // < 50% (< 45 mins) -> ABSENT
  assert.equal(qualifyAttendanceFromDuration(72, 90), AttendanceStatus.PRESENT);
  assert.equal(qualifyAttendanceFromDuration(90, 90), AttendanceStatus.PRESENT);
  assert.equal(qualifyAttendanceFromDuration(45, 90), AttendanceStatus.LATE);
  assert.equal(qualifyAttendanceFromDuration(65, 90), AttendanceStatus.LATE);
  assert.equal(qualifyAttendanceFromDuration(44, 90), AttendanceStatus.ABSENT);
  assert.equal(qualifyAttendanceFromDuration(0, 90), AttendanceStatus.ABSENT);
});

test("calculateAttendancePercentage weights PRESENT, EXCUSED, LATE, and ABSENT accurately", () => {
  assert.equal(calculateAttendancePercentage([], 0), 100);

  const rate = calculateAttendancePercentage(
    [
      { status: AttendanceStatus.PRESENT },
      { status: AttendanceStatus.EXCUSED },
      { status: AttendanceStatus.LATE },
      { status: AttendanceStatus.ABSENT },
    ],
    4
  );
  // (1 + 1 + 0.75 + 0) / 4 = 2.75 / 4 = 68.75 -> 69%
  assert.equal(rate, 69);
});

test("Classes and attendance Zod schemas validate payloads", () => {
  const validClass = createClassSchema.safeParse({
    batchId: "550e8400-e29b-41d4-a716-446655440000",
    title: "Live Session: TypeScript & Prisma",
    scheduledStart: "2026-10-01T10:00:00Z",
    scheduledEnd: "2026-10-01T11:30:00Z",
    meetingProvider: "GOOGLE_MEET",
    meetingUrl: "https://meet.google.com/abc-defg-hij",
  });
  assert.equal(validClass.success, true);

  const badPulse = telemetryPulseSchema.safeParse({
    durationDeltaMinutes: 120,
  });
  assert.equal(badPulse.success, false);

  const validBulk = markAttendanceBulkSchema.safeParse({
    records: [
      {
        enrollmentId: "550e8400-e29b-41d4-a716-446655440000",
        status: AttendanceStatus.PRESENT,
        remarks: "Joined on time",
      },
    ],
  });
  assert.equal(validBulk.success, true);
});

test("HTTP classes and attendance routes enforce authentication", async () => {
  const classesNoAuth = await requestApp("/api/classes");
  assert.equal(classesNoAuth.status, 401);

  const telemetryNoAuth = await requestApp(
    "/api/classes/550e8400-e29b-41d4-a716-446655440000/telemetry",
    { method: "POST", body: { durationDeltaMinutes: 2 } }
  );
  assert.equal(telemetryNoAuth.status, 401);

  const markNoAuth = await requestApp(
    "/api/attendance/classes/550e8400-e29b-41d4-a716-446655440000/mark",
    { method: "POST", body: { records: [] } }
  );
  assert.equal(markNoAuth.status, 401);

  const poorNoAuth = await requestApp("/api/attendance/poor-attendance");
  assert.equal(poorNoAuth.status, 401);
});
