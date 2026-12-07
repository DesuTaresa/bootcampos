import crypto from "crypto";
import { AttendanceStatus, EnrollmentStatus, Prisma, RoleType } from "@prisma/client";
import { env } from "../../config/env";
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
  GenerateQrInput,
  ListClassesQuery,
  TelemetryPulseInput,
  UpdateClassInput,
} from "./attendance.schema";

export function assertValidScheduleWindow(start: Date, end: Date): void {
  if (end <= start) {
    throw new ValidationError("Class scheduledEnd must be after scheduledStart.");
  }
}

export function qualifyAttendanceFromArrival(
  scannedAt: Date,
  scheduledStart: Date,
  lateAfterMinutes = 10
): AttendanceStatus {
  const minutesLate = (scannedAt.getTime() - scheduledStart.getTime()) / 60000;
  if (minutesLate >= lateAfterMinutes) {
    return AttendanceStatus.LATE;
  }
  return AttendanceStatus.PRESENT;
}

const QR_WINDOW_MS = 15000;

export function computeRollingQrCode(
  classId: string,
  qrSeed: string,
  timestampMs = Date.now()
): { code: string; step: number; refreshesInSec: number } {
  const step = Math.floor(timestampMs / QR_WINDOW_MS);
  const shortId = classId.replace(/-/g, "").slice(0, 8).toUpperCase();
  const sig = crypto
    .createHmac("sha256", qrSeed)
    .update(`${classId}:${step}`)
    .digest("hex")
    .slice(0, 8)
    .toUpperCase();
  const refreshesInSec = Math.max(
    1,
    15 - (Math.floor(timestampMs / 1000) % 15)
  );
  return {
    code: `BCO-${shortId}-${step}-${sig}`,
    step,
    refreshesInSec,
  };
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

  const showQrSecrets = isAdmin || isTrainer;
  const serialized = items.map((item) => ({
    ...item,
    qrToken: showQrSecrets ? item.qrToken : null,
    hasActiveQr: Boolean(
      item.qrToken && item.qrExpiresAt && item.qrExpiresAt > now && !item.isCompleted
    ),
  }));

  return {
    items: serialized,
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
        lateAfterMinutes: input.lateAfterMinutes ?? 10,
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

    if (input.isCompleted) {
      const enrollments = await tx.enrollment.findMany({
        where: { batchId: existing.batchId, status: EnrollmentStatus.ACTIVE },
        select: { id: true },
      });
      const existingAtt = await tx.attendance.findMany({
        where: { classScheduleId: classId },
        select: { enrollmentId: true },
      });
      const attendedSet = new Set(existingAtt.map((a) => a.enrollmentId));
      const missingIds = enrollments
        .map((e) => e.id)
        .filter((id) => !attendedSet.has(id));
      if (missingIds.length > 0) {
        await tx.attendance.createMany({
          data: missingIds.map((enrollmentId) => ({
            classScheduleId: classId,
            enrollmentId,
            status: AttendanceStatus.ABSENT,
            remarks: "Did not attend / no QR scan before session ended",
            markedById: actor.id,
          })),
          skipDuplicates: true,
        });
      }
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

export async function generateClassQrSession(
  actor: AuthenticatedUser,
  classId: string,
  input: GenerateQrInput,
  ipAddress?: string
) {
  const existing = await prisma.classSchedule.findUnique({
    where: { id: classId },
    include: {
      batch: { select: { id: true, name: true, code: true } },
    },
  });
  if (!existing) {
    throw new NotFoundError("Class schedule not found");
  }

  await assertBatchTrainerOrAdminAccess(actor, existing.batchId);

  const now = new Date();
  const qrToken = `SES-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
  const qrExpiresAt = new Date(now.getTime() + input.ttlMinutes * 60000);
  const lateAfterMinutes = input.lateAfterMinutes ?? existing.lateAfterMinutes ?? 10;

  const updated = await prisma.classSchedule.update({
    where: { id: classId },
    data: {
      qrToken,
      qrGeneratedAt: now,
      qrExpiresAt,
      lateAfterMinutes,
    },
    include: {
      batch: { select: { id: true, name: true, code: true } },
    },
  });

  await recordAuditLog({
    userId: actor.id,
    action: "CLASS_QR_GENERATED",
    entity: "ClassSchedule",
    entityId: classId,
    metadata: { ttlMinutes: input.ttlMinutes, lateAfterMinutes },
    ipAddress,
  });

  const checkInBase = `${env.frontendUrl.replace(/\/$/, "")}/student/classes`;
  const rolling = computeRollingQrCode(classId, qrToken, now.getTime());
  const checkInUrl = `${checkInBase}?code=${encodeURIComponent(rolling.code)}`;

  return {
    classSchedule: updated,
    qrToken: rolling.code,
    staticToken: qrToken,
    checkInUrl,
    refreshesInSec: rolling.refreshesInSec,
    qrGeneratedAt: now,
    qrExpiresAt,
    lateAfterMinutes,
  };
}

export async function getLiveClassQrFrame(
  actor: AuthenticatedUser,
  classId: string
) {
  const schedule = await prisma.classSchedule.findUnique({
    where: { id: classId },
    include: {
      batch: { select: { id: true, name: true, code: true } },
    },
  });
  if (!schedule) {
    throw new NotFoundError("Class schedule not found");
  }

  await assertBatchTrainerOrAdminAccess(actor, schedule.batchId);

  const now = new Date();
  let seed = schedule.qrToken;
  let expiresAt = schedule.qrExpiresAt;
  if (!seed || !expiresAt || expiresAt <= now) {
    seed = `SES-${crypto.randomBytes(8).toString("hex").toUpperCase()}`;
    expiresAt = new Date(now.getTime() + 120 * 60000);
    await prisma.classSchedule.update({
      where: { id: classId },
      data: {
        qrToken: seed,
        qrGeneratedAt: now,
        qrExpiresAt: expiresAt,
      },
    });
  }

  const rolling = computeRollingQrCode(classId, seed, now.getTime());
  const checkInUrl = `${env.frontendUrl.replace(/\/$/, "")}/student/classes?code=${encodeURIComponent(rolling.code)}`;

  return {
    classSchedule: schedule,
    qrToken: rolling.code,
    checkInUrl,
    refreshesInSec: rolling.refreshesInSec,
    qrExpiresAt: expiresAt,
    lateAfterMinutes: schedule.lateAfterMinutes ?? 10,
  };
}

export async function checkInWithQrCode(
  actor: AuthenticatedUser,
  rawToken: string,
  ipAddress?: string
) {
  const trimmed = rawToken.trim();
  let token = trimmed;
  try {
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
      const parsed = new URL(trimmed);
      token =
        parsed.searchParams.get("code") ||
        parsed.searchParams.get("qrToken") ||
        trimmed;
    }
  } catch {
    token = trimmed;
  }

  const now = new Date();
  let schedule: {
    id: string;
    batchId: string;
    title: string;
    scheduledStart: Date;
    scheduledEnd: Date;
    isCompleted: boolean;
    qrToken: string | null;
    qrExpiresAt: Date | null;
    lateAfterMinutes: number;
    batch: { id: string; name: string; code: string };
  } | null = null;

  const rollingMatch = /^BCO-([A-F0-9]{8})-(\d+)-([A-F0-9]{8})$/i.exec(token);
  if (rollingMatch) {
    const [, shortId, stepStr, providedSig] = rollingMatch;
    const scannedStep = Number(stepStr);
    const currentStep = Math.floor(now.getTime() / QR_WINDOW_MS);

    if (Math.abs(currentStep - scannedStep) > 2) {
      throw new ValidationError(
        "This 15-second QR code expired. Keep your camera pointed at the mentor's screen for the fresh code."
      );
    }

    const candidates = await prisma.classSchedule.findMany({
      where: {
        isCompleted: false,
        qrToken: { not: null },
        qrExpiresAt: { gt: now },
      },
      include: {
        batch: { select: { id: true, name: true, code: true } },
      },
    });

    schedule =
      candidates.find((cand) => {
        if (cand.id.replace(/-/g, "").slice(0, 8).toUpperCase() !== shortId.toUpperCase()) {
          return false;
        }
        if (!cand.qrToken) return false;
        const expected = crypto
          .createHmac("sha256", cand.qrToken)
          .update(`${cand.id}:${scannedStep}`)
          .digest("hex")
          .slice(0, 8)
          .toUpperCase();
        return expected === providedSig.toUpperCase();
      }) ?? null;
  } else {
    schedule = await prisma.classSchedule.findUnique({
      where: { qrToken: token },
      include: {
        batch: { select: { id: true, name: true, code: true } },
      },
    });
  }

  if (!schedule) {
    throw new NotFoundError("Invalid or unrecognized session QR code.");
  }

  if (schedule.isCompleted) {
    throw new ValidationError("This class session has already ended.");
  }
  if (!schedule.qrExpiresAt || schedule.qrExpiresAt < now) {
    throw new ValidationError(
      "This session QR code has expired. Please ask your trainer to refresh the QR code."
    );
  }

  const enrollment = await prisma.enrollment.findUnique({
    where: {
      userId_batchId: { userId: actor.id, batchId: schedule.batchId },
    },
  });
  if (!enrollment || enrollment.status !== EnrollmentStatus.ACTIVE) {
    throw new ForbiddenError(
      "You must be actively enrolled in this batch to check in via QR code."
    );
  }

  const lateThreshold = schedule.lateAfterMinutes ?? 10;
  const computedStatus = qualifyAttendanceFromArrival(
    now,
    schedule.scheduledStart,
    lateThreshold
  );
  const minutesAfterStart = Math.round(
    (now.getTime() - schedule.scheduledStart.getTime()) / 60000
  );

  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.attendance.findUnique({
      where: {
        classScheduleId_enrollmentId: {
          classScheduleId: schedule.id,
          enrollmentId: enrollment.id,
        },
      },
    });

    const finalStatus =
      existing?.status === AttendanceStatus.EXCUSED ||
      existing?.status === AttendanceStatus.PRESENT
        ? existing.status
        : computedStatus;

    const remark =
      finalStatus === AttendanceStatus.PRESENT
        ? `QR check-in on time (${minutesAfterStart} min vs start)`
        : `QR check-in late (+${minutesAfterStart} min after start, limit ${lateThreshold}m)`;

    const attendance = await tx.attendance.upsert({
      where: {
        classScheduleId_enrollmentId: {
          classScheduleId: schedule.id,
          enrollmentId: enrollment.id,
        },
      },
      update: {
        joinTime: existing?.joinTime ?? now,
        status: finalStatus,
        remarks: remark,
        markedById: actor.id,
        markedAt: now,
      },
      create: {
        classScheduleId: schedule.id,
        enrollmentId: enrollment.id,
        joinTime: now,
        durationMinutes: 0,
        status: finalStatus,
        remarks: remark,
        markedById: actor.id,
        markedAt: now,
      },
    });

    let xpAwarded = 0;
    if (finalStatus === AttendanceStatus.PRESENT) {
      xpAwarded = await awardClassAttendanceXpIfFirst(
        tx,
        enrollment.id,
        schedule.id,
        schedule.title
      );
    }

    return { attendance, finalStatus, xpAwarded };
  });

  await recordAuditLog({
    userId: actor.id,
    action: "CLASS_QR_CHECKIN",
    entity: "Attendance",
    entityId: result.attendance.id,
    metadata: {
      classScheduleId: schedule.id,
      status: result.finalStatus,
      minutesAfterStart,
    },
    ipAddress,
  });

  return {
    attendance: result.attendance,
    status: result.finalStatus,
    minutesAfterStart,
    lateAfterMinutes: lateThreshold,
    xpAwarded: result.xpAwarded,
    classSchedule: {
      id: schedule.id,
      title: schedule.title,
      batch: schedule.batch,
      scheduledStart: schedule.scheduledStart,
      scheduledEnd: schedule.scheduledEnd,
    },
  };
}

export async function finalizeClassAbsences(
  actor: AuthenticatedUser,
  classId: string,
  ipAddress?: string
) {
  const schedule = await prisma.classSchedule.findUnique({
    where: { id: classId },
  });
  if (!schedule) {
    throw new NotFoundError("Class schedule not found");
  }

  await assertBatchTrainerOrAdminAccess(actor, schedule.batchId);

  const absentCount = await prisma.$transaction(async (tx) => {
    const enrollments = await tx.enrollment.findMany({
      where: { batchId: schedule.batchId, status: EnrollmentStatus.ACTIVE },
      select: { id: true },
    });
    const existing = await tx.attendance.findMany({
      where: { classScheduleId: classId },
      select: { enrollmentId: true },
    });
    const seen = new Set(existing.map((e) => e.enrollmentId));
    const missing = enrollments
      .map((e) => e.id)
      .filter((id) => !seen.has(id));

    if (missing.length > 0) {
      await tx.attendance.createMany({
        data: missing.map((enrollmentId) => ({
          classScheduleId: classId,
          enrollmentId,
          status: AttendanceStatus.ABSENT,
          remarks: "Absent — no session QR scan recorded",
          markedById: actor.id,
        })),
        skipDuplicates: true,
      });
    }

    await tx.classSchedule.update({
      where: { id: classId },
      data: { isCompleted: true },
    });

    return missing.length;
  });

  await recordAuditLog({
    userId: actor.id,
    action: "CLASS_ABSENCES_FINALIZED",
    entity: "ClassSchedule",
    entityId: classId,
    metadata: { absentMarkedCount: absentCount },
    ipAddress,
  });

  return { classId, absentMarkedCount: absentCount };
}
