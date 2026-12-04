import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createApp } from "../src/app";
import {
  buildCsvReport,
  buildPdfReport,
  buildXlsxReport,
  PlatformAnalyticsReport,
} from "../src/modules/communication/reports.service";
import {
  createAnnouncementSchema,
  dispatchNotificationSchema,
  exportReportQuerySchema,
} from "../src/modules/communication/communication.schema";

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

const sampleReport: PlatformAnalyticsReport = {
  generatedAt: "2026-12-04T12:00:00.000Z",
  filters: {},
  kpis: {
    totalRegisteredStudents: 12,
    activeStudents: 10,
    totalTrainers: 3,
    activeBootcamps: 2,
    totalCourses: 6,
    totalBatches: 3,
    averageAttendanceRatePct: 89,
    averageStudentPerformancePct: 84,
    courseCompletionRatePct: 40,
  },
  enrollmentTrends: [{ month: "2026-10", count: 12 }],
  rows: [
    {
      enrollmentId: "enr-1",
      studentName: 'Chang, "Michael"',
      studentEmail: "michael@bootcampos.dev",
      bootcampTitle: "Full-Stack Web Development",
      batchName: "Cohort 2026-A",
      batchCode: "FSW-2026-A",
      status: "ACTIVE",
      attendanceRatePct: 95,
      averageGradePct: 92,
      lessonsCompleted: 14,
      enrolledAt: "2026-10-01T00:00:00.000Z",
    },
  ],
};

test("Report exporters generate valid CSV, XLSX, and PDF outputs", async () => {
  const csv = buildCsvReport(sampleReport);
  assert.ok(csv.includes("Enrollment ID,Student Name"));
  // Properly escaped comma + quotes
  assert.ok(csv.includes('"Chang, ""Michael"""'));

  const xlsx = await buildXlsxReport(sampleReport);
  assert.ok(Buffer.isBuffer(xlsx));
  assert.equal(xlsx.subarray(0, 2).toString("utf8"), "PK");

  const pdf = await buildPdfReport(sampleReport);
  assert.ok(Buffer.isBuffer(pdf));
  assert.equal(pdf.subarray(0, 5).toString("utf8"), "%PDF-");
});

test("Communication and report Zod schemas validate inputs", () => {
  assert.equal(
    dispatchNotificationSchema.safeParse({
      title: "Reminder",
      message: "Assignment due tomorrow",
    }).success,
    false
  );

  assert.equal(
    dispatchNotificationSchema.safeParse({
      batchId: "550e8400-e29b-41d4-a716-446655440000",
      title: "Reminder",
      message: "Assignment due tomorrow",
    }).success,
    true
  );

  assert.equal(
    createAnnouncementSchema.safeParse({
      title: "Welcome Week 1",
      content: "Please check your class schedule.",
      isPinned: true,
    }).success,
    true
  );

  assert.equal(
    exportReportQuerySchema.safeParse({ format: "xlsx" }).success,
    true
  );
  assert.equal(
    exportReportQuerySchema.safeParse({ format: "docx" }).success,
    false
  );
});

test("HTTP notification, announcement, and report endpoints enforce authentication", async () => {
  const notifications = await requestApp("/api/notifications");
  assert.equal(notifications.status, 401);

  const announcements = await requestApp("/api/announcements");
  assert.equal(announcements.status, 401);

  const reportOverview = await requestApp("/api/reports/overview");
  assert.equal(reportOverview.status, 401);

  const reportExport = await requestApp("/api/reports/export?format=pdf");
  assert.equal(reportExport.status, 401);
});
