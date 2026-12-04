import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { EnrollmentStatus, Prisma, RoleType } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { recordAuditLog } from "../../lib/audit";
import { AuthenticatedUser } from "../../middleware/auth.middleware";
import { calculateAttendancePercentage } from "../attendance/attendance.service";
import { ReportFilterQuery } from "./communication.schema";

export interface ReportStudentRow {
  enrollmentId: string;
  studentName: string;
  studentEmail: string;
  bootcampTitle: string;
  batchName: string;
  batchCode: string;
  status: string;
  attendanceRatePct: number;
  averageGradePct: number;
  lessonsCompleted: number;
  enrolledAt: string;
}

export interface PlatformAnalyticsReport {
  generatedAt: string;
  filters: ReportFilterQuery;
  kpis: {
    totalRegisteredStudents: number;
    activeStudents: number;
    totalTrainers: number;
    activeBootcamps: number;
    totalCourses: number;
    totalBatches: number;
    averageAttendanceRatePct: number;
    averageStudentPerformancePct: number;
    courseCompletionRatePct: number;
  };
  enrollmentTrends: Array<{ month: string; count: number }>;
  rows: ReportStudentRow[];
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvReport(report: PlatformAnalyticsReport): string {
  const headers = [
    "Enrollment ID",
    "Student Name",
    "Student Email",
    "Bootcamp",
    "Batch",
    "Batch Code",
    "Status",
    "Attendance %",
    "Average Grade %",
    "Lessons Completed",
    "Enrolled At",
  ];

  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...report.rows.map((r) =>
      [
        r.enrollmentId,
        r.studentName,
        r.studentEmail,
        r.bootcampTitle,
        r.batchName,
        r.batchCode,
        r.status,
        r.attendanceRatePct,
        r.averageGradePct,
        r.lessonsCompleted,
        r.enrolledAt,
      ]
        .map(escapeCsvCell)
        .join(",")
    ),
  ];

  return lines.join("\n");
}

export async function buildXlsxReport(
  report: PlatformAnalyticsReport
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "BootcampOS";
  workbook.created = new Date();

  const summarySheet = workbook.addWorksheet("Summary KPIs");
  summarySheet.columns = [
    { header: "Metric", key: "metric", width: 34 },
    { header: "Value", key: "value", width: 20 },
  ];

  const kpis = report.kpis;
  summarySheet.addRows([
    { metric: "Generated At", value: report.generatedAt },
    { metric: "Total Registered Students", value: kpis.totalRegisteredStudents },
    { metric: "Active Students", value: kpis.activeStudents },
    { metric: "Total Trainers", value: kpis.totalTrainers },
    { metric: "Active Bootcamps", value: kpis.activeBootcamps },
    { metric: "Total Courses", value: kpis.totalCourses },
    { metric: "Total Batches", value: kpis.totalBatches },
    { metric: "Average Attendance Rate (%)", value: kpis.averageAttendanceRatePct },
    {
      metric: "Average Student Performance (%)",
      value: kpis.averageStudentPerformancePct,
    },
    { metric: "Course Completion Rate (%)", value: kpis.courseCompletionRatePct },
  ]);

  const studentsSheet = workbook.addWorksheet("Student Performance");
  studentsSheet.columns = [
    { header: "Student Name", key: "studentName", width: 24 },
    { header: "Email", key: "studentEmail", width: 28 },
    { header: "Bootcamp", key: "bootcampTitle", width: 30 },
    { header: "Batch Code", key: "batchCode", width: 15 },
    { header: "Status", key: "status", width: 14 },
    { header: "Attendance %", key: "attendanceRatePct", width: 14 },
    { header: "Average Grade %", key: "averageGradePct", width: 16 },
    { header: "Lessons Completed", key: "lessonsCompleted", width: 18 },
    { header: "Enrolled At", key: "enrolledAt", width: 22 },
  ];
  studentsSheet.addRows(report.rows);

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function buildPdfReport(
  report: PlatformAnalyticsReport
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: "A4" });
    const chunks: Buffer[] = [];

    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fontSize(18).text("BootcampOS — Platform Analytics Report", {
      underline: true,
    });
    doc.moveDown(0.5);
    doc.fontSize(9).fillColor("#555555").text(`Generated: ${report.generatedAt}`);
    doc.moveDown(1);

    doc.fillColor("#000000").fontSize(13).text("Executive Summary");
    doc.moveDown(0.4);

    const k = report.kpis;
    doc.fontSize(10).text(
      [
        `Registered Students: ${k.totalRegisteredStudents} (Active: ${k.activeStudents})`,
        `Trainers: ${k.totalTrainers} | Active Bootcamps: ${k.activeBootcamps} | Courses: ${k.totalCourses} | Batches: ${k.totalBatches}`,
        `Average Attendance Rate: ${k.averageAttendanceRatePct}%`,
        `Average Student Performance: ${k.averageStudentPerformancePct}%`,
        `Course Completion Rate: ${k.courseCompletionRatePct}%`,
      ].join("\n")
    );

    doc.moveDown(1);
    doc.fontSize(13).text(`Student Records (${report.rows.length})`);
    doc.moveDown(0.4);

    if (report.rows.length === 0) {
      doc.fontSize(10).text("No enrollment records match the selected filters.");
    } else {
      report.rows.slice(0, 60).forEach((r, idx) => {
        doc
          .fontSize(9)
          .text(
            `${idx + 1}. ${r.studentName} (${r.batchCode}) — ${r.status} | Att: ${r.attendanceRatePct}% | Grade: ${r.averageGradePct}% | Lessons: ${r.lessonsCompleted}`
          );
      });
    }

    doc.end();
  });
}

export async function getPlatformAnalyticsOverview(
  filters: ReportFilterQuery
): Promise<PlatformAnalyticsReport> {
  const enrollmentWhere: Prisma.EnrollmentWhereInput = {
    ...(filters.studentId ? { userId: filters.studentId } : {}),
    ...(filters.batchId ? { batchId: filters.batchId } : {}),
    ...(filters.startDate || filters.endDate
      ? {
          enrolledAt: {
            ...(filters.startDate ? { gte: filters.startDate } : {}),
            ...(filters.endDate ? { lte: filters.endDate } : {}),
          },
        }
      : {}),
    batch: {
      ...(filters.bootcampId ? { bootcampId: filters.bootcampId } : {}),
      ...(filters.trainerId
        ? { trainerAssignments: { some: { userId: filters.trainerId } } }
        : {}),
    },
  };

  const [
    totalRegisteredStudents,
    activeStudents,
    totalTrainers,
    activeBootcamps,
    totalCourses,
    totalBatches,
    enrollments,
  ] = await Promise.all([
    prisma.user.count({
      where: { roles: { some: { role: { name: RoleType.STUDENT } } } },
    }),
    prisma.user.count({
      where: {
        isActive: true,
        roles: { some: { role: { name: RoleType.STUDENT } } },
      },
    }),
    prisma.user.count({
      where: {
        isActive: true,
        roles: { some: { role: { name: RoleType.TRAINER } } },
      },
    }),
    prisma.bootcamp.count({ where: { isPublished: true } }),
    prisma.course.count(),
    prisma.batch.count(),
    prisma.enrollment.findMany({
      where: enrollmentWhere,
      orderBy: { enrolledAt: "asc" },
      include: {
        user: { select: { name: true, email: true } },
        batch: {
          include: {
            bootcamp: { select: { title: true } },
            classSchedules: { select: { isCompleted: true, scheduledStart: true } },
          },
        },
        attendances: { select: { status: true } },
        submissions: {
          where: { score: { not: null } },
          include: { assignment: { select: { maxScore: true } } },
        },
        lessonProgress: {
          where: { isCompleted: true },
          select: { id: true },
        },
      },
    }),
  ]);

  const now = new Date();
  const trendMap = new Map<string, number>();

  const rows: ReportStudentRow[] = enrollments.map((enr) => {
    const monthKey = enr.enrolledAt.toISOString().slice(0, 7); // YYYY-MM
    trendMap.set(monthKey, (trendMap.get(monthKey) ?? 0) + 1);

    const conducted = enr.batch.classSchedules.filter(
      (cs) => cs.isCompleted || cs.scheduledStart <= now
    ).length;

    const attendanceRatePct = calculateAttendancePercentage(
      enr.attendances,
      conducted
    );

    const gradedScores = enr.submissions
      .filter((s) => s.score !== null && s.assignment.maxScore > 0)
      .map((s) => (s.score! / s.assignment.maxScore) * 100);

    const averageGradePct =
      gradedScores.length > 0
        ? Math.round(
            gradedScores.reduce((sum, v) => sum + v, 0) / gradedScores.length
          )
        : 0;

    return {
      enrollmentId: enr.id,
      studentName: enr.user.name,
      studentEmail: enr.user.email,
      bootcampTitle: enr.batch.bootcamp.title,
      batchName: enr.batch.name,
      batchCode: enr.batch.code,
      status: enr.status,
      attendanceRatePct,
      averageGradePct,
      lessonsCompleted: enr.lessonProgress.length,
      enrolledAt: enr.enrolledAt.toISOString(),
    };
  });

  const averageAttendanceRatePct =
    rows.length > 0
      ? Math.round(
          rows.reduce((sum, r) => sum + r.attendanceRatePct, 0) / rows.length
        )
      : 100;

  const rowsWithGrades = rows.filter((r) => r.averageGradePct > 0);
  const averageStudentPerformancePct =
    rowsWithGrades.length > 0
      ? Math.round(
          rowsWithGrades.reduce((sum, r) => sum + r.averageGradePct, 0) /
            rowsWithGrades.length
        )
      : 0;

  const completedCount = enrollments.filter(
    (e) => e.isCompleted || e.status === EnrollmentStatus.COMPLETED
  ).length;
  const courseCompletionRatePct =
    enrollments.length > 0
      ? Math.round((completedCount / enrollments.length) * 100)
      : 0;

  const enrollmentTrends = Array.from(trendMap.entries()).map(
    ([month, count]) => ({ month, count })
  );

  return {
    generatedAt: now.toISOString(),
    filters,
    kpis: {
      totalRegisteredStudents,
      activeStudents,
      totalTrainers,
      activeBootcamps,
      totalCourses,
      totalBatches,
      averageAttendanceRatePct,
      averageStudentPerformancePct,
      courseCompletionRatePct,
    },
    enrollmentTrends,
    rows,
  };
}

export async function exportPlatformReport(
  actor: AuthenticatedUser,
  format: "csv" | "xlsx" | "pdf",
  filters: ReportFilterQuery,
  ipAddress?: string
) {
  const report = await getPlatformAnalyticsOverview(filters);

  await recordAuditLog({
    userId: actor.id,
    action: "REPORT_EXPORTED",
    entity: "Report",
    entityId: format.toUpperCase(),
    metadata: filters as Record<string, unknown>,
    ipAddress,
  });

  if (format === "xlsx") {
    const buffer = await buildXlsxReport(report);
    return {
      contentType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      filename: "bootcampos-report.xlsx",
      body: buffer,
    };
  }

  if (format === "pdf") {
    const buffer = await buildPdfReport(report);
    return {
      contentType: "application/pdf",
      filename: "bootcampos-report.pdf",
      body: buffer,
    };
  }

  const csv = buildCsvReport(report);
  return {
    contentType: "text/csv; charset=utf-8",
    filename: "bootcampos-report.csv",
    body: csv,
  };
}
