import { EnrollmentStatus, Prisma, RoleType } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { recordAuditLog } from "../../lib/audit";
import { AuthenticatedUser } from "../../middleware/auth.middleware";
import { hasAdminAccess } from "../users/users.service";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../../lib/errors";
import {
  CreateEnrollmentInput,
  ListEnrollmentsQuery,
} from "./enrollments.schema";

export function assertBatchCapacityAvailable(
  activeCount: number,
  maxStudents: number
): void {
  if (activeCount >= maxStudents) {
    throw new ConflictError("This batch has reached maximum student capacity.");
  }
}

export async function assertEnrollmentReadAccess(
  actor: AuthenticatedUser,
  enrollment: { userId: string; batchId: string }
): Promise<void> {
  if (hasAdminAccess(actor.roles)) return;
  if (enrollment.userId === actor.id) return;

  if (actor.roles.includes(RoleType.TRAINER)) {
    const assigned = await prisma.trainerAssignment.findUnique({
      where: {
        userId_batchId: { userId: actor.id, batchId: enrollment.batchId },
      },
    });
    if (assigned) return;
  }

  throw new ForbiddenError("You are not authorized to access this enrollment.");
}

export async function listEnrollments(
  actor: AuthenticatedUser,
  query: ListEnrollmentsQuery
) {
  const { batchId, userId, status, page, limit } = query;
  const isAdmin = hasAdminAccess(actor.roles);
  const isTrainer = actor.roles.includes(RoleType.TRAINER);

  let scopeFilter: Prisma.EnrollmentWhereInput = {};
  if (!isAdmin) {
    if (isTrainer) {
      scopeFilter = {
        OR: [
          { userId: actor.id },
          { batch: { trainerAssignments: { some: { userId: actor.id } } } },
        ],
      };
    } else {
      scopeFilter = { userId: actor.id };
    }
  }

  const where: Prisma.EnrollmentWhereInput = {
    ...scopeFilter,
    ...(batchId ? { batchId } : {}),
    ...(userId && isAdmin ? { userId } : {}),
    ...(status ? { status } : {}),
  };

  const [total, items] = await prisma.$transaction([
    prisma.enrollment.count({ where }),
    prisma.enrollment.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { enrolledAt: "desc" },
      include: {
        user: {
          select: { id: true, name: true, email: true, avatarUrl: true },
        },
        batch: {
          include: {
            bootcamp: {
              select: { id: true, title: true, slug: true, durationWeeks: true },
            },
          },
        },
        gamification: {
          select: { currentXP: true, currentStreakDays: true },
        },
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

export async function getEnrollmentById(
  actor: AuthenticatedUser,
  enrollmentId: string
) {
  const enrollment = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    include: {
      user: {
        select: { id: true, name: true, email: true, avatarUrl: true },
      },
      batch: {
        include: {
          bootcamp: true,
        },
      },
      gamification: true,
      certificate: true,
    },
  });

  if (!enrollment) {
    throw new NotFoundError("Enrollment not found");
  }

  await assertEnrollmentReadAccess(actor, enrollment);
  return enrollment;
}

export async function createEnrollment(
  actor: AuthenticatedUser,
  input: CreateEnrollmentInput,
  ipAddress?: string
) {
  const isAdmin = hasAdminAccess(actor.roles);
  const targetUserId = input.userId ?? actor.id;

  if (!isAdmin && targetUserId !== actor.id) {
    throw new ForbiddenError("You can only enroll yourself in a batch.");
  }

  const [targetUser, batch, existingEnrollment, currentCount] = await Promise.all([
    prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, name: true, isActive: true },
    }),
    prisma.batch.findUnique({
      where: { id: input.batchId },
      include: { bootcamp: true },
    }),
    prisma.enrollment.findUnique({
      where: {
        userId_batchId: { userId: targetUserId, batchId: input.batchId },
      },
    }),
    prisma.enrollment.count({
      where: {
        batchId: input.batchId,
        status: { in: [EnrollmentStatus.ACTIVE, EnrollmentStatus.COMPLETED] },
      },
    }),
  ]);

  if (!targetUser || !targetUser.isActive) {
    throw new NotFoundError("Active student user not found.");
  }

  if (!batch || !batch.isActive) {
    throw new NotFoundError("Active batch not found.");
  }

  if (!isAdmin && !batch.bootcamp.isPublished) {
    throw new ValidationError("This bootcamp program is not open for self-enrollment.");
  }

  if (existingEnrollment) {
    throw new ConflictError("Student is already enrolled in this batch.");
  }

  assertBatchCapacityAvailable(currentCount, batch.maxStudents);

  const created = await prisma.$transaction(async (tx) => {
    const enrollment = await tx.enrollment.create({
      data: {
        userId: targetUserId,
        batchId: input.batchId,
        status: EnrollmentStatus.ACTIVE,
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
        batch: {
          include: {
            bootcamp: { select: { id: true, title: true, slug: true } },
          },
        },
      },
    });

    await tx.gamificationProfile.create({
      data: {
        enrollmentId: enrollment.id,
        currentXP: 0,
        currentStreakDays: 0,
      },
    });

    await tx.notification.create({
      data: {
        userId: targetUserId,
        type: "ENROLLMENT",
        title: "Enrollment Confirmed",
        message: `You have been enrolled in ${batch.name} (${batch.bootcamp.title}).`,
        linkUrl: "/student",
      },
    });

    return enrollment;
  });

  await recordAuditLog({
    userId: actor.id,
    action: "STUDENT_ENROLLED",
    entity: "Enrollment",
    entityId: created.id,
    metadata: { studentId: targetUserId, batchId: input.batchId },
    ipAddress,
  });

  return created;
}

export async function updateEnrollmentStatus(
  actor: AuthenticatedUser,
  enrollmentId: string,
  status: EnrollmentStatus,
  ipAddress?: string
) {
  const existing = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
  });
  if (!existing) {
    throw new NotFoundError("Enrollment not found");
  }

  const isCompleted = status === EnrollmentStatus.COMPLETED;

  const updated = await prisma.enrollment.update({
    where: { id: enrollmentId },
    data: {
      status,
      isCompleted,
      completedAt: isCompleted ? existing.completedAt ?? new Date() : null,
    },
  });

  await recordAuditLog({
    userId: actor.id,
    action: "ENROLLMENT_STATUS_UPDATED",
    entity: "Enrollment",
    entityId: enrollmentId,
    metadata: { status },
    ipAddress,
  });

  return updated;
}
