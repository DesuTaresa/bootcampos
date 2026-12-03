import { AttendanceStatus, EnrollmentStatus, Prisma, RoleType } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { recordAuditLog } from "../../lib/audit";
import { AuthenticatedUser } from "../../middleware/auth.middleware";
import { hasAdminAccess } from "../users/users.service";
import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../../lib/errors";
import {
  CreateClassInput,
  ListClassesQuery,
  TelemetryPulseInput,
  UpdateClassInput,
} from "./attendance.schema";

export function assertValidScheduleWindow(start: Date, end: Date): void {
  if (end <= start) {
    throw new ValidationError("Class scheduledEnd must be after scheduledStart.");
  }
}

export function qualifyAttendanceFromDuration(
  attendedMinutes: number,
  scheduledMinutes: number
): AttendanceStatus {
  if (scheduledMinutes <= 0) {
    return attendedMinutes > 0 ? AttendanceStatus.PRESENT : AttendanceStatus.ABSENT;
  }
  const ratio = attendedMinutes / scheduledMinutes;
  if (ratio >= 0.8) return AttendanceStatus.PRESENT;
  if (ratio >= 0.5) return AttendanceStatus.LATE;
  return AttendanceStatus.ABSENT;
}

export async function assertBatchTrainerOrAdminAccess(
  actor: AuthenticatedUser,
  batchId: string
): Promise<void> {
  if (hasAdminAccess(actor.roles)) return;

  if (actor.roles.includes(RoleType.TRAINER)) {
    const assignment = await prisma.trainerAssignment.findUnique({
      where: { userId_batchId: { userId: actor.id, batchId } },
    });
    if (assignment) return;
  }

  throw new ForbiddenError(
    "You are not authorized to manage classes or attendance for this batch."
  );
}

export async function awardClassAttendanceXpIfFirst(
  tx: Prisma.TransactionClient,
  enrollmentId: string,
  classScheduleId: string,
  classTitle: string
): Promise<number> {
  const reason = `Attended live class ${classScheduleId}`;
  const profile = await tx.gamificationProfile.upsert({
    where: { enrollmentId },
    update: {},
    create: {
      enrollmentId,
      currentXP: 0,
      currentStreakDays: 1,
    },
  });

  const alreadyAwarded = await tx.xpTransaction.findFirst({
    where: { profileId: profile.id, reason },
  });
  if (alreadyAwarded) return 0;

  await tx.gamificationProfile.update({
    where: { id: profile.id },
    data: {
      currentXP: { increment: 25 },
      lastActiveDate: new Date(),
    },
  });

  await tx.xpTransaction.create({
    data: {
      profileId: profile.id,
      amount: 25,
      reason: `${reason} (${classTitle})`.slice(0, 200),
    },
  });

  return 25;
}

export async function listClasses(
  actor: AuthenticatedUser,
  query: ListClassesQuery
) {
  const { batchId, upcoming, page, limit } = query;
  const isAdmin = hasAdminAccess(actor.roles);
  const isTrainer = actor.roles.includes(RoleType.TRAINER);
  const now = new Date();

  const scopeFilter: Prisma.ClassScheduleWhereInput = isAdmin
    ? {}
    : isTrainer
    ? {
        OR: [
          { batch: { trainerAssignments: { some: { userId: actor.id } } } },
          {
            batch: {
              enrollments: {
                some: {
                  userId: actor.id,
                  status: { in: [EnrollmentStatus.ACTIVE, EnrollmentStatus.COMPLETED] },
                },
              },
            },
          },
        ],
      }
    : {
        batch: {
          enrollments: {
            some: {
              userId: actor.id,
              status: { in: [EnrollmentStatus.ACTIVE, EnrollmentStatus.COMPLETED] },
            },
          },
        },
      };

  const where: Prisma.ClassScheduleWhereInput = {
    ...scopeFilter,
    ...(batchId ? { batchId } : {}),
    ...(upcoming === true
      ? { isCompleted: false, scheduledEnd: { gte: now } }
      : upcoming === false
      ? { OR: [{ isCompleted: true }, { scheduledEnd: { lt: now } }] }
      : {}),
  };

  const [total, items] = await prisma.$transaction([
    prisma.classSchedule.count({ where }),
    prisma.classSchedule.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { scheduledStart: upcoming ? "asc" : "desc" },
      include: {
        batch: { select: { id: true, name: true, code: true } },
        trainer: { select: { id: true, name: true, avatarUrl: true } },
        _count: { select: { attendances: true } },
      },
    }),
  ]);

  return {
    items,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function getClassById(actor: AuthenticatedUser, classId: string) {
  const schedule = await prisma.classSchedule.findUnique({
    where: { id: classId },
    include: {
      batch: { select: { id: true, name: true, code: true, bootcampId: true } },
      trainer: { select: { id: true, name: true, avatarUrl: true } },
    },
  });

  if (!schedule) {
    throw new NotFoundError("Class schedule not found");
  }

  if (!hasAdminAccess(actor.roles)) {
    const [trainerAccess, enrollmentAccess] = await Promise.all([
      prisma.trainerAssignment.findUnique({
        where: { userId_batchId: { userId: actor.id, batchId: schedule.batchId } },
      }),
      prisma.enrollment.findFirst({
        where: {
          userId: actor.id,
          batchId: schedule.batchId,
          status: { in: [EnrollmentStatus.ACTIVE, EnrollmentStatus.COMPLETED] },
        },
      }),
    ]);

    if (!trainerAccess && !enrollmentAccess) {
      throw new ForbiddenError("You do not have access to this class session.");
    }
  }

  return schedule;
}

export async function createClassSchedule(
  actor: AuthenticatedUser,
  input: CreateClassInput,
  ipAddress?: string
) {
  assertValidScheduleWindow(input.scheduledStart, input.scheduledEnd);
  await assertBatchTrainerOrAdminAccess(actor, input.batchId);

  const batch = await prisma.batch.findUnique({
    where: { id: input.batchId },
    include: {
      enrollments: {
        where: { status: EnrollmentStatus.ACTIVE },
        select: { userId: true },
      },
    },
  });

  if (!batch) {
    throw new NotFoundError("Batch not found");
  }

  const created = await prisma.$transaction(async (tx) => {
    const schedule = await tx.classSchedule.create({
      data: {
        batchId: input.batchId,
        trainerId: actor.id,
        title: input.title,
        description: input.description ?? null,
        scheduledStart: input.scheduledStart,
        scheduledEnd: input.scheduledEnd,
        meetingProvider: input.meetingProvider,
        meetingUrl: input.meetingUrl ?? null,
      },
      include: {
        batch: { select: { id: true, name: true, code: true } },
      },
    });

    if (batch.enrollments.length > 0) {
      await tx.notification.createMany({
        data: batch.enrollments.map((enr) => ({
          userId: enr.userId,
          type: "CLASS_SCHEDULED",
          title: "New Live Class Scheduled",
          message: `${input.title} starts on ${input.scheduledStart.toISOString()}.`,
          linkUrl: "/student/classes",
        })),
      });
    }

    return schedule;
  });

  await recordAuditLog({
    userId: actor.id,
    action: "CLASS_SCHEDULED",
    entity: "ClassSchedule",
    entityId: created.id,
    metadata: { batchId: input.batchId, title: created.title },
    ipAddress,
  });

  return created;
}

export async function updateClassSchedule(
  actor: AuthenticatedUser,
  classId: string,
  input: UpdateClassInput,
  ipAddress?: string
) {
  const existing = await prisma.classSchedule.findUnique({
    where: { id: classId },
    include: {
      batch: {
        include: {
          enrollments: {
            where: { status: EnrollmentStatus.ACTIVE },
            select: { userId: true },
          },
        },
      },
    },
  });

  if (!existing) {
    throw new NotFoundError("Class schedule not found");
  }

  await assertBatchTrainerOrAdminAccess(actor, existing.batchId);

  const effectiveStart = input.scheduledStart ?? existing.scheduledStart;
  const effectiveEnd = input.scheduledEnd ?? existing.scheduledEnd;
  assertValidScheduleWindow(effectiveStart, effectiveEnd);

  const scheduleChanged =
    (input.scheduledStart &&
      input.scheduledStart.getTime() !== existing.scheduledStart.getTime()) ||
    (input.scheduledEnd &&
      input.scheduledEnd.getTime() !== existing.scheduledEnd.getTime());

  const updated = await prisma.$transaction(async (tx) => {
    const schedule = await tx.classSchedule.update({
      where: { id: classId },
      data: input,
    });

    if (scheduleChanged && existing.batch.enrollments.length > 0) {
      await tx.notification.createMany({
        data: existing.batch.enrollments.map((enr) => ({
          userId: enr.userId,
          type: "CLASS_RESCHEDULED",
          title: "Class Schedule Updated",
          message: `${schedule.title} was updated to ${effectiveStart.toISOString()}.`,
          linkUrl: "/student/classes",
        })),
      });
    }

    return schedule;
  });

  await recordAuditLog({
    userId: actor.id,
    action: "CLASS_UPDATED",
    entity: "ClassSchedule",
    entityId: classId,
    ipAddress,
  });

  return updated;
}

export async function deleteClassSchedule(
  actor: AuthenticatedUser,
  classId: string,
  ipAddress?: string
) {
  const existing = await prisma.classSchedule.findUnique({
    where: { id: classId },
  });
  if (!existing) {
    throw new NotFoundError("Class schedule not found");
  }

  await assertBatchTrainerOrAdminAccess(actor, existing.batchId);

  await prisma.classSchedule.delete({ where: { id: classId } });

  await recordAuditLog({
    userId: actor.id,
    action: "CLASS_DELETED",
    entity: "ClassSchedule",
    entityId: classId,
    ipAddress,
  });
}

export async function joinLiveClassSession(
  actor: AuthenticatedUser,
  classId: string
) {
  const schedule = await prisma.classSchedule.findUnique({
    where: { id: classId },
  });
  if (!schedule) {
    throw new NotFoundError("Class schedule not found");
  }

  const enrollment = await prisma.enrollment.findUnique({
    where: {
      userId_batchId: { userId: actor.id, batchId: schedule.batchId },
    },
  });

  if (!enrollment || enrollment.status !== EnrollmentStatus.ACTIVE) {
    throw new ForbiddenError("Active enrollment in this batch is required to join.");
  }

  const now = new Date();
  const existing = await prisma.attendance.findUnique({
    where: {
      classScheduleId_enrollmentId: {
        classScheduleId: classId,
        enrollmentId: enrollment.id,
      },
    },
  });

  const attendance = await prisma.attendance.upsert({
    where: {
      classScheduleId_enrollmentId: {
        classScheduleId: classId,
        enrollmentId: enrollment.id,
      },
    },
    update: {
      joinTime: existing?.joinTime ?? now,
    },
    create: {
      classScheduleId: classId,
      enrollmentId: enrollment.id,
      status: AttendanceStatus.ABSENT,
      joinTime: now,
      durationMinutes: 0,
    },
  });

  return {
    classSchedule: {
      id: schedule.id,
      title: schedule.title,
      meetingProvider: schedule.meetingProvider,
      meetingUrl: schedule.meetingUrl,
      scheduledStart: schedule.scheduledStart,
      scheduledEnd: schedule.scheduledEnd,
    },
    attendance,
  };
}

export async function recordLiveClassTelemetry(
  actor: AuthenticatedUser,
  classId: string,
  input: TelemetryPulseInput
) {
  const schedule = await prisma.classSchedule.findUnique({
    where: { id: classId },
  });
  if (!schedule) {
    throw new NotFoundError("Class schedule not found");
  }

  const enrollment = await prisma.enrollment.findUnique({
    where: {
      userId_batchId: { userId: actor.id, batchId: schedule.batchId },
    },
  });

  if (!enrollment || enrollment.status !== EnrollmentStatus.ACTIVE) {
    throw new ForbiddenError("Active enrollment in this batch is required.");
  }

  const scheduledDurationMins = Math.max(
    1,
    Math.round(
      (schedule.scheduledEnd.getTime() - schedule.scheduledStart.getTime()) /
        60000
    )
  );

  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.attendance.findUnique({
      where: {
        classScheduleId_enrollmentId: {
          classScheduleId: classId,
          enrollmentId: enrollment.id,
        },
      },
    });

    const totalMinutes =
      (existing?.durationMinutes ?? 0) + input.durationDeltaMinutes;
    const computedStatus = qualifyAttendanceFromDuration(
      totalMinutes,
      scheduledDurationMins
    );

    // Preserve manual EXCUSED override if already granted
    const finalStatus =
      existing?.status === AttendanceStatus.EXCUSED
        ? AttendanceStatus.EXCUSED
        : computedStatus;

    const attendance = await tx.attendance.upsert({
      where: {
        classScheduleId_enrollmentId: {
          classScheduleId: classId,
          enrollmentId: enrollment.id,
        },
      },
      update: {
        durationMinutes: totalMinutes,
        leaveTime: input.isLeaving ? now : existing?.leaveTime ?? now,
        status: finalStatus,
        markedAt: now,
      },
      create: {
        classScheduleId: classId,
        enrollmentId: enrollment.id,
        joinTime: now,
        leaveTime: now,
        durationMinutes: totalMinutes,
        status: finalStatus,
        markedAt: now,
      },
    });

    let xpAwarded = 0;
    if (finalStatus === AttendanceStatus.PRESENT) {
      xpAwarded = await awardClassAttendanceXpIfFirst(
        tx,
        enrollment.id,
        classId,
        schedule.title
      );
    }

    return { attendance, xpAwarded };
  });
}
