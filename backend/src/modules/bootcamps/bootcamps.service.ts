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
  AssignTrainerInput,
  CreateBatchInput,
  CreateBootcampInput,
  ListBatchesQuery,
  ListBootcampsQuery,
  UpdateBatchInput,
  UpdateBootcampInput,
} from "./bootcamps.schema";

export function slugifyTitle(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function assertValidDateRange(startDate: Date, endDate: Date): void {
  if (endDate <= startDate) {
    throw new ValidationError("Batch endDate must be strictly after startDate.");
  }
}

export async function listPublicBootcamps(query: ListBootcampsQuery) {
  const { search, page, limit } = query;
  const where: Prisma.BootcampWhereInput = {
    isPublished: true,
    ...(search
      ? {
          OR: [
            { title: { contains: search, mode: "insensitive" } },
            { description: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [total, items] = await prisma.$transaction([
    prisma.bootcamp.count({ where }),
    prisma.bootcamp.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        slug: true,
        description: true,
        objectives: true,
        requirements: true,
        durationWeeks: true,
        price: true,
        thumbnail: true,
        _count: {
          select: {
            courses: true,
            batches: { where: { isActive: true } },
          },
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

export async function getPublicBootcampBySlug(slug: string) {
  const bootcamp = await prisma.bootcamp.findFirst({
    where: { slug, isPublished: true },
    select: {
      id: true,
      title: true,
      slug: true,
      description: true,
      objectives: true,
      requirements: true,
      durationWeeks: true,
      price: true,
      thumbnail: true,
      minAttendancePct: true,
      minAssignmentAvgPct: true,
      requireCapstone: true,
      courses: {
        orderBy: { sortOrder: "asc" },
        select: {
          id: true,
          title: true,
          description: true,
          sortOrder: true,
          modules: {
            orderBy: { sortOrder: "asc" },
            select: {
              id: true,
              title: true,
              description: true,
              sortOrder: true,
              lessons: {
                orderBy: { sortOrder: "asc" },
                select: {
                  id: true,
                  title: true,
                  durationMins: true,
                  sortOrder: true,
                },
              },
            },
          },
        },
      },
      batches: {
        where: { isActive: true },
        orderBy: { startDate: "asc" },
        select: {
          id: true,
          name: true,
          code: true,
          startDate: true,
          endDate: true,
          maxStudents: true,
          trainerAssignments: {
            select: {
              isLead: true,
              user: {
                select: { id: true, name: true, avatarUrl: true },
              },
            },
          },
        },
      },
    },
  });

  if (!bootcamp) {
    throw new NotFoundError("Bootcamp program not found");
  }

  return bootcamp;
}

export async function listBootcamps(
  actor: AuthenticatedUser,
  query: ListBootcampsQuery
) {
  const { isPublished, search, page, limit } = query;
  const isAdmin = hasAdminAccess(actor.roles);

  const where: Prisma.BootcampWhereInput = {
    ...(isAdmin
      ? typeof isPublished === "boolean"
        ? { isPublished }
        : {}
      : { isPublished: true }),
    ...(search
      ? {
          OR: [
            { title: { contains: search, mode: "insensitive" } },
            { description: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [total, items] = await prisma.$transaction([
    prisma.bootcamp.count({ where }),
    prisma.bootcamp.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        _count: {
          select: { courses: true, batches: true },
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

export async function getBootcampById(
  actor: AuthenticatedUser,
  bootcampId: string
) {
  const isAdmin = hasAdminAccess(actor.roles);
  const bootcamp = await prisma.bootcamp.findUnique({
    where: { id: bootcampId },
    include: {
      courses: {
        orderBy: { sortOrder: "asc" },
        include: {
          _count: { select: { modules: true } },
        },
      },
      batches: {
        orderBy: { startDate: "desc" },
        include: {
          _count: { select: { enrollments: true, trainerAssignments: true } },
        },
      },
    },
  });

  if (!bootcamp || (!bootcamp.isPublished && !isAdmin)) {
    throw new NotFoundError("Bootcamp not found");
  }

  return bootcamp;
}

export async function createBootcamp(
  actor: AuthenticatedUser,
  input: CreateBootcampInput,
  ipAddress?: string
) {
  const slug = input.slug || slugifyTitle(input.title);
  if (!slug) {
    throw new ValidationError("Unable to derive a valid slug from title.");
  }

  const existing = await prisma.bootcamp.findUnique({ where: { slug } });
  if (existing) {
    throw new ConflictError(`A bootcamp with slug '${slug}' already exists.`);
  }

  const created = await prisma.bootcamp.create({
    data: {
      title: input.title,
      slug,
      description: input.description,
      objectives: input.objectives ?? null,
      requirements: input.requirements ?? null,
      durationWeeks: input.durationWeeks,
      price: input.price,
      thumbnail: input.thumbnail ?? null,
      isPublished: input.isPublished,
      minAttendancePct: input.minAttendancePct,
      minAssignmentAvgPct: input.minAssignmentAvgPct,
      requireCapstone: input.requireCapstone,
    },
  });

  await recordAuditLog({
    userId: actor.id,
    action: "BOOTCAMP_CREATED",
    entity: "Bootcamp",
    entityId: created.id,
    metadata: { slug: created.slug, title: created.title },
    ipAddress,
  });

  return created;
}

export async function updateBootcamp(
  actor: AuthenticatedUser,
  bootcampId: string,
  input: UpdateBootcampInput,
  ipAddress?: string
) {
  const existing = await prisma.bootcamp.findUnique({ where: { id: bootcampId } });
  if (!existing) {
    throw new NotFoundError("Bootcamp not found");
  }

  if (input.slug && input.slug !== existing.slug) {
    const duplicate = await prisma.bootcamp.findUnique({
      where: { slug: input.slug },
    });
    if (duplicate) {
      throw new ConflictError(`A bootcamp with slug '${input.slug}' already exists.`);
    }
  }

  const updated = await prisma.bootcamp.update({
    where: { id: bootcampId },
    data: input,
  });

  await recordAuditLog({
    userId: actor.id,
    action: "BOOTCAMP_UPDATED",
    entity: "Bootcamp",
    entityId: bootcampId,
    ipAddress,
  });

  return updated;
}

export async function deleteBootcamp(
  actor: AuthenticatedUser,
  bootcampId: string,
  ipAddress?: string
) {
  const existing = await prisma.bootcamp.findUnique({ where: { id: bootcampId } });
  if (!existing) {
    throw new NotFoundError("Bootcamp not found");
  }

  await prisma.bootcamp.delete({ where: { id: bootcampId } });

  await recordAuditLog({
    userId: actor.id,
    action: "BOOTCAMP_DELETED",
    entity: "Bootcamp",
    entityId: bootcampId,
    metadata: { title: existing.title },
    ipAddress,
  });
}

// ============================================================================
// BATCHES & TRAINER ASSIGNMENTS
// ============================================================================

export async function listBatches(
  actor: AuthenticatedUser,
  query: ListBatchesQuery
) {
  const { bootcampId, isActive, page, limit } = query;
  const isAdmin = hasAdminAccess(actor.roles);
  const isTrainer = actor.roles.includes(RoleType.TRAINER);

  const scopeFilter: Prisma.BatchWhereInput = isAdmin
    ? {}
    : isTrainer
    ? {
        OR: [
          { trainerAssignments: { some: { userId: actor.id } } },
          {
            enrollments: {
              some: {
                userId: actor.id,
                status: { in: [EnrollmentStatus.ACTIVE, EnrollmentStatus.COMPLETED] },
              },
            },
          },
        ],
      }
    : {
        enrollments: {
          some: {
            userId: actor.id,
            status: { in: [EnrollmentStatus.ACTIVE, EnrollmentStatus.COMPLETED] },
          },
        },
      };

  const where: Prisma.BatchWhereInput = {
    ...scopeFilter,
    ...(bootcampId ? { bootcampId } : {}),
    ...(typeof isActive === "boolean" ? { isActive } : {}),
  };

  const [total, items] = await prisma.$transaction([
    prisma.batch.count({ where }),
    prisma.batch.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { startDate: "desc" },
      include: {
        bootcamp: { select: { id: true, title: true, slug: true } },
        trainerAssignments: {
          include: {
            user: { select: { id: true, name: true, email: true, avatarUrl: true } },
          },
        },
        _count: { select: { enrollments: true, classSchedules: true } },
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

export async function getBatchById(actor: AuthenticatedUser, batchId: string) {
  const isAdmin = hasAdminAccess(actor.roles);

  const batch = await prisma.batch.findUnique({
    where: { id: batchId },
    include: {
      bootcamp: true,
      trainerAssignments: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              avatarUrl: true,
              trainerProfile: true,
            },
          },
        },
      },
      _count: { select: { enrollments: true, classSchedules: true } },
    },
  });

  if (!batch) {
    throw new NotFoundError("Batch not found");
  }

  if (!isAdmin) {
    const isAssignedTrainer = batch.trainerAssignments.some(
      (ta) => ta.userId === actor.id
    );
    const enrollment = await prisma.enrollment.findUnique({
      where: { userId_batchId: { userId: actor.id, batchId } },
    });

    if (!isAssignedTrainer && !enrollment) {
      throw new ForbiddenError("You do not have access to this batch.");
    }
  }

  return batch;
}

export async function createBatch(
  actor: AuthenticatedUser,
  input: CreateBatchInput,
  ipAddress?: string
) {
  assertValidDateRange(input.startDate, input.endDate);

  const bootcamp = await prisma.bootcamp.findUnique({
    where: { id: input.bootcampId },
  });
  if (!bootcamp) {
    throw new NotFoundError("Bootcamp not found");
  }

  const existingCode = await prisma.batch.findUnique({
    where: { code: input.code },
  });
  if (existingCode) {
    throw new ConflictError(`Batch code '${input.code}' is already in use.`);
  }

  const batch = await prisma.batch.create({
    data: input,
    include: {
      bootcamp: { select: { id: true, title: true, slug: true } },
    },
  });

  await recordAuditLog({
    userId: actor.id,
    action: "BATCH_CREATED",
    entity: "Batch",
    entityId: batch.id,
    metadata: { code: batch.code, bootcampId: batch.bootcampId },
    ipAddress,
  });

  return batch;
}

export async function updateBatch(
  actor: AuthenticatedUser,
  batchId: string,
  input: UpdateBatchInput,
  ipAddress?: string
) {
  const existing = await prisma.batch.findUnique({ where: { id: batchId } });
  if (!existing) {
    throw new NotFoundError("Batch not found");
  }

  const effectiveStart = input.startDate ?? existing.startDate;
  const effectiveEnd = input.endDate ?? existing.endDate;
  assertValidDateRange(effectiveStart, effectiveEnd);

  const updated = await prisma.batch.update({
    where: { id: batchId },
    data: input,
  });

  await recordAuditLog({
    userId: actor.id,
    action: "BATCH_UPDATED",
    entity: "Batch",
    entityId: batchId,
    ipAddress,
  });

  return updated;
}

export async function assignTrainerToBatch(
  actor: AuthenticatedUser,
  batchId: string,
  input: AssignTrainerInput,
  ipAddress?: string
) {
  const batch = await prisma.batch.findUnique({ where: { id: batchId } });
  if (!batch) {
    throw new NotFoundError("Batch not found");
  }

  const trainer = await prisma.user.findUnique({
    where: { id: input.userId },
    include: { roles: { include: { role: true } } },
  });

  if (!trainer || !trainer.isActive) {
    throw new NotFoundError("Active trainer account not found");
  }

  const hasTrainerRole = trainer.roles.some(
    (ur) => ur.role.name === RoleType.TRAINER
  );
  if (!hasTrainerRole) {
    throw new ValidationError("Assigned user must have the TRAINER role.");
  }

  const assignment = await prisma.trainerAssignment.upsert({
    where: { userId_batchId: { userId: input.userId, batchId } },
    update: { isLead: input.isLead },
    create: {
      userId: input.userId,
      batchId,
      isLead: input.isLead,
    },
    include: {
      user: { select: { id: true, name: true, email: true } },
    },
  });

  await recordAuditLog({
    userId: actor.id,
    action: "TRAINER_ASSIGNED_TO_BATCH",
    entity: "TrainerAssignment",
    entityId: assignment.id,
    metadata: { batchId, trainerId: input.userId, isLead: input.isLead },
    ipAddress,
  });

  return assignment;
}

export async function removeTrainerFromBatch(
  actor: AuthenticatedUser,
  batchId: string,
  trainerId: string,
  ipAddress?: string
) {
  const existing = await prisma.trainerAssignment.findUnique({
    where: { userId_batchId: { userId: trainerId, batchId } },
  });
  if (!existing) {
    throw new NotFoundError("Trainer assignment not found for this batch.");
  }

  await prisma.trainerAssignment.delete({
    where: { id: existing.id },
  });

  await recordAuditLog({
    userId: actor.id,
    action: "TRAINER_REMOVED_FROM_BATCH",
    entity: "TrainerAssignment",
    entityId: existing.id,
    metadata: { batchId, trainerId },
    ipAddress,
  });
}
