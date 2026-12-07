import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { AttendanceStatus, RoleType } from "@prisma/client";
import { createApp } from "../src/app";
import { signAccessToken } from "../src/lib/jwt";
import { prisma } from "../src/lib/prisma";
import {
  computeRollingQrCode,
  qualifyAttendanceFromArrival,
} from "../src/modules/attendance/classes.service";
import {
  generateQrSchema,
  qrCheckInSchema,
} from "../src/modules/attendance/attendance.schema";

async function requestApp(
  path: string,
  options: {
    method?: string;
    token?: string;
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
          ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
          ...(payload
            ? { "Content-Length": Buffer.byteLength(payload).toString() }
            : {}),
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
            // keep text
          }
          resolve({ status: res.statusCode ?? 0, body: parsed });
        });
      }
    );

    req.on("error", (err) => {
      server.close();
      reject(err);
    });

    if (payload) req.write(payload);
    req.end();
  });
}

test("qualifyAttendanceFromArrival marks PRESENT before 10 min and LATE at 10+ min", () => {
  const start = new Date("2026-12-05T09:00:00Z");

  assert.equal(
    qualifyAttendanceFromArrival(new Date("2026-12-05T08:55:00Z"), start, 10),
    AttendanceStatus.PRESENT
  );
  assert.equal(
    qualifyAttendanceFromArrival(new Date("2026-12-05T09:00:00Z"), start, 10),
    AttendanceStatus.PRESENT
  );
  assert.equal(
    qualifyAttendanceFromArrival(new Date("2026-12-05T09:09:30Z"), start, 10),
    AttendanceStatus.PRESENT
  );
  assert.equal(
    qualifyAttendanceFromArrival(new Date("2026-12-05T09:10:00Z"), start, 10),
    AttendanceStatus.LATE
  );
  assert.equal(
    qualifyAttendanceFromArrival(new Date("2026-12-05T09:22:00Z"), start, 10),
    AttendanceStatus.LATE
  );

  assert.equal(generateQrSchema.safeParse({ ttlMinutes: 90 }).success, true);
  assert.equal(qrCheckInSchema.safeParse({ qrToken: "SES-ABCDEF1234" }).success, true);
  assert.equal(qrCheckInSchema.safeParse({ qrToken: "12" }).success, false);

  const rolling1 = computeRollingQrCode(
    "550e8400-e29b-41d4-a716-446655440000",
    "SES-SEED1234",
    150000
  );
  const rolling2 = computeRollingQrCode(
    "550e8400-e29b-41d4-a716-446655440000",
    "SES-SEED1234",
    165000
  );
  assert.match(rolling1.code, /^BCO-550E8400-10-[A-F0-9]{8}$/);
  assert.match(rolling2.code, /^BCO-550E8400-11-[A-F0-9]{8}$/);
  assert.notEqual(rolling1.code, rolling2.code);
});

test("HTTP QR attendance endpoints enforce authentication and Trainer/Admin RBAC", async () => {
  const unauthCheckIn = await requestApp("/api/classes/qr-checkin", {
    method: "POST",
    body: { qrToken: "SES-ABCDEF1234" },
  });
  assert.equal(unauthCheckIn.status, 401);

  const studentId = "44444444-4444-4444-8444-444444444444";
  const studentToken = signAccessToken({
    id: studentId,
    email: "student@bootcampos.dev",
    name: "Student Test",
    roles: [RoleType.STUDENT],
  });

  const origFindUnique = prisma.user.findUnique.bind(prisma.user);
  (prisma.user as any).findUnique = async () => ({
    id: studentId,
    email: "student@bootcampos.dev",
    name: "Student Test",
    isActive: true,
    roles: [{ role: { name: RoleType.STUDENT } }],
  });

  try {
    const studentGenQr = await requestApp(
      "/api/classes/550e8400-e29b-41d4-a716-446655440000/qr",
      {
        method: "POST",
        token: studentToken,
        body: { ttlMinutes: 60 },
      }
    );
    assert.equal(studentGenQr.status, 403);

    const studentGetQr = await requestApp(
      "/api/classes/550e8400-e29b-41d4-a716-446655440000/qr",
      { token: studentToken }
    );
    assert.equal(studentGetQr.status, 403);
  } finally {
    (prisma.user as any).findUnique = origFindUnique;
  }
});
