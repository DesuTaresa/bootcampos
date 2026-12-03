import { AttendanceStatus, EnrollmentStatus, RoleType } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { recordAuditLog } from "../../lib/audit";
import { AuthenticatedUser } from "../../middleware/auth.middleware";
import { assertEnrollmentReadAccess } from "../enrollments/enrollments.service";
import { hasAdminAccess } from "../users/users.service";
import { NotFoundError, ValidationError } from "../../lib/errors";
import {
  assertBatchTrainerOrAdminAccess,
  awardClassAttendanceXpIfFirst,
} from "./classes.service";
import { MarkAttendanceItem, PoorAttendanceQuery } from "./attendance.schema";

export function calculateAttendancePercentage(
  attendances: Array<{ status: AttendanceStatus }>,
  totalScheduledClasses: number
): number {
  if (totalScheduledClasses <= 0) return 100;

  const points = attendances.reduce((sum, a) => {
    if (a.status === AttendanceStatus.PRESENT || a.status === AttendanceStatus.EXCUSED) {
      return sum + 1;
    }
    if (a.status === AttendanceStatus.LATE) {
      return sum + 0.75;
    }
    return sum;
  }, 0);

  return Math.min(100, Math.max(0, Math.round((points / totalScheduledClasses) * 100)));
}

export async function getClassAttendanceRoster(
  actor: AuthenticatedUser,
  classScheduleId: string
) {
  const schedule = await prisma.classSchedule.findUnique({
    where: { id: classScheduleId },
    include: {
      batch: {
        include: {
          enrollments: {
            where: { status: { in: [EnrollmentStatus.ACTIVE, EnrollmentStatus.COMPLETED] } },
            include: {
              user: { select: { id: true, name: true, email: true, avatarUrl: true } },
            },
            orderBy: { user: { name: "asc" } },
          },
        },
      },
      attendances: true,
    },
  });

  if (!schedule) {
    throw new NotFoundError("Class schedule not found");
  }

  await assertBatchTrainerOrAdminAccess(actor, schedule.batchId);

  const attendanceMap = new Map(
    schedule.attendances.map((a) => [a.enrollmentId, a])
  );

  const roster = schedule.batch.enrollments.map((enr) => {
    const record = attendanceMap.get(enr.id);
    return {
      enrollmentId: enr.id,
      student: enr.user,
      status: record?.status ?? AttendanceStatus.ABSENT,
      joinTime: record?.joinTime ?? null,
      leaveTime: record?.leaveTime ?? null,
      durationMinutes: record?.durationMinutes ?? 0,
      remarks: record?.remarks ?? null,
      markedAt: record?.markedAt ?? null,
      isRecorded: Boolean(record),
    };
  });

  return {
    classSchedule: {
      id: schedule.id,
      title: schedule.title,
      scheduledStart: schedule.scheduledStart,
      scheduledEnd: schedule.scheduledEnd,
      batchId: schedule.batchId,
      batchCode: schedule.batch.code,
    },
    roster,
  };
}

export async function markClassAttendance(
  actor: AuthenticatedUser,
  classScheduleId: string,
  records: MarkAttendanceItem[],
  ipAddress?: string
) {
  const schedule = await prisma.classSchedule.findUnique({
    where: { id: classScheduleId },
    include: {
      batch: {
        include: {
          bootcamp: { select: { minAttendancePct: true } },
          enrollments: { select: { id: true, userId: true } },
        },
      },
    },
  });

  if (!schedule) {
    throw new NotFoundError("Class schedule not found");
  }

  await assertBatchTrainerOrAdminAccess(actor, schedule.batchId);

  const validEnrollmentIds = new Set(schedule.batch.enrollments.map((e) => e.id));
  for (const item of records) {
    if (!validEnrollmentIds.has(item.enrollmentId)) {
      throw new ValidationError(
        `Enrollment ${item.enrollmentId} does not belong to batch ${schedule.batch.code}.`
      );
    }
  }

  const now = new Date();
  const enrollmentUserMap = new Map(
    schedule.batch.enrollments.map((e) => [e.id, e.userId])
  );

  const results = await prisma.$transaction(async (tx) => {
    const updatedRecords = [];
    for (const item of records) {
      const att = await tx.attendance.upsert({
        where: {
          classScheduleId_enrollmentId: {
            classScheduleId,
            enrollmentId: item.enrollmentId,
          },
        },
        update: {
          status: item.status,
          remarks: item.remarks ?? null,
          markedById: actor.id,
          markedAt: now,
        },
        create: {
          classScheduleId,
          enrollmentId: item.enrollmentId,
          status: item.status,
          remarks: item.remarks ?? null,
          markedById: actor.id,
          markedAt: now,
        },
      });

      if (item.status === AttendanceStatus.PRESENT) {
        await awardClassAttendanceXpIfFirst(
          tx,
          item.enrollmentId,
          classScheduleId,
          schedule.title
        );
      }

      if (item.status === AttendanceStatus.ABSENT) {
        const studentUserId = enrollmentUserMap.get(item.enrollmentId);
        if (studentUserId) {
          const conductedCount = await tx.classSchedule.count({
            where: {
              batchId: schedule.batchId,
              OR: [{ isCompleted: true }, { scheduledStart: { lte: now } }],
            },
          });
          const studentAttendances = await tx.attendance.findMany({
            where: { enrollmentId: item.enrollmentId },
            select: { status: true },
          });
          const rate = calculateAttendancePercentage(
            studentAttendances,
            conductedCount
          );
          if (rate < schedule.batch.bootcamp.minAttendancePct) {
            await tx.notification.create({
              data: {
                userId: studentUserId,
                type: "ATTENDANCE_WARNING",
                title: "Attendance Warning",
                message: `Your attendance in ${schedule.batch.name} is ${rate}%, below the required ${schedule.batch.bootcamp.minAttendancePct}%.`,
                linkUrl: "/student/classes",
              },
            });
          }
        }
      }

      updatedRecords.push(att);
    }
    return updatedRecords;
  });

  await recordAuditLog({
    userId: actor.id,
    action: "ATTENDANCE_MARKED",
    entity: "ClassSchedule",
    entityId: classScheduleId,
    metadata: { count: records.length },
    ipAddress,
  });

  return results;
}

export async function getStudentAttendanceHistory(
  actor: AuthenticatedUser,
  enrollmentId: string
) {
  const enrollment = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    include: {
      user: { select: { id: true, name: true, email: true } },
      batch: {
        include: {
          bootcamp: { select: { id: true, title: true, minAttendancePct: true } },
          classSchedules: {
            orderBy: { scheduledStart: "desc" },
          },
        },
      },
      attendances: true,
    },
  });

  if (!enrollment) {
    throw new NotFoundError("Enrollment not found");
  }

  await assertEnrollmentReadAccess(actor, enrollment);

  const now = new Date();
  const conductedSchedules = enrollment.batch.classSchedules.filter(
    (cs) => cs.isCompleted || cs.scheduledStart <= now
  );
  const attMap = new Map(
    enrollment.attendances.map((a) => [a.classScheduleId, a])
  );

  const history = enrollment.batch.classSchedules.map((cs) => {
    const rec = attMap.get(cs.id);
    return {
      classScheduleId: cs.id,
      title: cs.title,
      scheduledStart: cs.scheduledStart,
      scheduledEnd: cs.scheduledEnd,
      isConducted: cs.isCompleted || cs.scheduledStart <= now,
      status: rec?.status ?? null,
      joinTime: rec?.joinTime ?? null,
      leaveTime: rec?.leaveTime ?? null,
      durationMinutes: rec?.durationMinutes ?? 0,
      remarks: rec?.remarks ?? null,
    };
  });

  const attendanceRate = calculateAttendancePercentage(
    enrollment.attendances,
    conductedSchedules.length
  );

  return {
    enrollmentId: enrollment.id,
    student: enrollment.user,
    batch: {
      id: enrollment.batch.id,
      name: enrollment.batch.name,
      code: enrollment.batch.code,
      minAttendancePct: enrollment.batch.bootcamp.minAttendancePct,
    },
    attendanceRate,
    conductedClasses: conductedSchedules.length,
    isAtRisk: attendanceRate < enrollment.batch.bootcamp.minAttendancePct,
    history,
  };
}

export async function getBatchAttendanceSummary(
  actor: AuthenticatedUser,
  batchId: string
) {
  await assertBatchTrainerOrAdminAccess(actor, batchId);

  const batch = await prisma.batch.findUnique({
    where: { id: batchId },
    include: {
      bootcamp: { select: { title: true, minAttendancePct: true } },
      classSchedules: true,
      enrollments: {
        where: { status: { in: [EnrollmentStatus.ACTIVE, EnrollmentStatus.COMPLETED] } },
        include: {
          user: { select: { id: true, name: true, email: true, avatarUrl: true } },
          attendances: true,
        },
      },
    },
  });

  if (!batch) {
    throw new NotFoundError("Batch not found");
  }

  const now = new Date();
  const conductedClasses = batch.classSchedules.filter(
    (cs) => cs.isCompleted || cs.scheduledStart <= now
  ).length;

  const students = batch.enrollments.map((enr) => {
    const present = enr.attendances.filter(
      (a) => a.status === AttendanceStatus.PRESENT
    ).length;
    const late = enr.attendances.filter(
      (a) => a.status === AttendanceStatus.LATE
    ).length;
    const absent = enr.attendances.filter(
      (a) => a.status === AttendanceStatus.ABSENT
    ).length;
    const excused = enr.attendances.filter(
      (a) => a.status === AttendanceStatus.EXCUSED
    ).length;

    const attendanceRate = calculateAttendancePercentage(
      enr.attendances,
      conductedClasses
    );

    return {
      enrollmentId: enr.id,
      student: enr.user,
      present,
      late,
      absent,
      excused,
      attendanceRate,
      isAtRisk: attendanceRate < batch.bootcamp.minAttendancePct,
    };
  });

  const averageAttendanceRate =
    students.length > 0
      ? Math.round(
          students.reduce((sum, s) => sum + s.attendanceRate, 0) / students.length
        )
      : 100;

  return {
    batchId: batch.id,
    batchName: batch.name,
    batchCode: batch.code,
    minAttendancePct: batch.bootcamp.minAttendancePct,
    conductedClasses,
    averageAttendanceRate,
    students,
  };
}

export async function getPoorAttendanceReport(
  actor: AuthenticatedUser,
  query: PoorAttendanceQuery
) {
  const isAdmin = hasAdminAccess(actor.roles);

  if (query.batchId) {
    await assertBatchTrainerOrAdminAccess(actor, query.batchId);
  }

  const batches = await prisma.batch.findMany({
    where: {
      isActive: true,
      ...(query.batchId ? { id: query.batchId } : {}),
      ...(!isAdmin && actor.roles.includes(RoleType.TRAINER)
        ? { trainerAssignments: { some: { userId: actor.id } } }
        : {}),
    },
    include: {
      bootcamp: { select: { title: true, minAttendancePct: true } },
      classSchedules: true,
      enrollments: {
        where: { status: EnrollmentStatus.ACTIVE },
        include: {
          user: { select: { id: true, name: true, email: true } },
          attendances: true,
        },
      },
    },
  });

  const now = new Date();
  const flaggedStudents: Array<{
    enrollmentId: string;
    student: { id: string; name: string; email: string };
    batchId: string;
    batchName: string;
    batchCode: string;
    attendanceRate: number;
    thresholdPct: number;
    conductedClasses: number;
  }> = [];

  for (const batch of batches) {
    const conducted = batch.classSchedules.filter(
      (cs) => cs.isCompleted || cs.scheduledStart <= now
    ).length;

    if (conducted === 0) continue;

    for (const enr of batch.enrollments) {
      const rate = calculateAttendancePercentage(enr.attendances, conducted);
      if (rate < query.threshold) {
        flaggedStudents.push({
          enrollmentId: enr.id,
          student: enr.user,
          batchId: batch.id,
          batchName: batch.name,
          batchCode: batch.code,
          attendanceRate: rate,
          thresholdPct: query.threshold,
          conductedClasses: conducted,
        });
      }
    }
  }

  return flaggedStudents.sort((a, b) => a.attendanceRate - b.attendanceRate);
}
