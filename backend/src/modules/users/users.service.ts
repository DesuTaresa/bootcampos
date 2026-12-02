import bcrypt from "bcryptjs";
import { ApplicationStatus, Prisma, RoleType } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { env } from "../../config/env";
import { sanitizeUser } from "../../lib/serializers";
import { recordAuditLog } from "../../lib/audit";
import { AuthenticatedUser } from "../../middleware/auth.middleware";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../../lib/errors";
import {
  CreateGuestApplicationInput,
  CreateUserByAdminInput,
  ListApplicationsQuery,
  ListUsersQuery,
  UpdateMyProfileInput,
  UpdateStudentProfileInput,
  UpdateTrainerProfileInput,
} from "./users.schema";

const ELEVATED_ROLES: RoleType[] = [RoleType.SUPER_ADMIN, RoleType.ADMIN];

export function hasAdminAccess(roles: RoleType[]): boolean {
  return roles.some((r) => ELEVATED_ROLES.includes(r));
}

export function assertCanAssignRoles(actorRoles: RoleType[], requestedRoles: RoleType[]): void {
  const isSuperAdmin = actorRoles.includes(RoleType.SUPER_ADMIN);
  const requestsElevated = requestedRoles.some((r) => ELEVATED_ROLES.includes(r));

  if (requestsElevated && !isSuperAdmin) {
    throw new ForbiddenError("Only a Super Administrator can assign Admin or Super Admin roles.");
  }
}

export function assertProfileOwnershipOrAdmin(
  actor: AuthenticatedUser,
  targetUserId: string
): void {
  if (actor.id !== targetUserId && !hasAdminAccess(actor.roles)) {
    throw new ForbiddenError("You can only modify your own profile.");
  }
}

export async function listUsers(query: ListUsersQuery) {
  const { role, isActive, search, page, limit } = query;

  const where: Prisma.UserWhereInput = {
    ...(typeof isActive === "boolean" ? { isActive } : {}),
    ...(role
      ? {
          roles: {
            some: {
              role: { name: role },
            },
          },
        }
      : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [total, users] = await prisma.$transaction([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        roles: { include: { role: true } },
        studentProfile: true,
        trainerProfile: true,
      },
    }),
  ]);

  return {
    items: users.map((u) => ({
      ...sanitizeUser(u),
      studentProfile: u.studentProfile,
      trainerProfile: u.trainerProfile,
    })),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function getUserById(actor: AuthenticatedUser, targetUserId: string) {
  const isSelf = actor.id === targetUserId;
  const isAdmin = hasAdminAccess(actor.roles);
  const isTrainer = actor.roles.includes(RoleType.TRAINER);

  if (!isSelf && !isAdmin) {
    if (!isTrainer) {
      throw new ForbiddenError("You are not authorized to view another user's private record.");
    }

    // Trainers may only view students enrolled in batches assigned to them
    const sharedBatchEnrollment = await prisma.enrollment.findFirst({
      where: {
        userId: targetUserId,
        batch: {
          trainerAssignments: {
            some: { userId: actor.id },
          },
        },
      },
    });

    if (!sharedBatchEnrollment) {
      throw new ForbiddenError(
        "Trainers can only access student records within their assigned batches."
      );
    }
  }

  const user = await prisma.user.findUnique({
    where: { id: targetUserId },
    include: {
      roles: { include: { role: true } },
      studentProfile: true,
      trainerProfile: true,
    },
  });

  if (!user) {
    throw new NotFoundError("User not found");
  }

  return {
    ...sanitizeUser(user),
    studentProfile: user.studentProfile,
    trainerProfile: user.trainerProfile,
  };
}

async function resolveRoleIds(roles: RoleType[]): Promise<number[]> {
  const uniqueRoles = Array.from(new Set(roles));
  const roleRecords = await Promise.all(
    uniqueRoles.map((name) =>
      prisma.role.upsert({
        where: { name },
        update: {},
        create: { name },
      })
    )
  );
  return roleRecords.map((r) => r.id);
}

export async function createUserByAdmin(
  actor: AuthenticatedUser,
  input: CreateUserByAdminInput,
  ipAddress?: string
) {
  assertCanAssignRoles(actor.roles, input.roles);

  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) {
    throw new ConflictError("A user with this email already exists.");
  }

  const passwordHash = await bcrypt.hash(input.password, env.bcryptRounds);
  const roleIds = await resolveRoleIds(input.roles);

  const hasStudent = input.roles.includes(RoleType.STUDENT);
  const hasTrainer = input.roles.includes(RoleType.TRAINER);

  const created = await prisma.user.create({
    data: {
      email: input.email,
      name: input.name,
      phone: input.phone ?? null,
      passwordHash,
      isActive: input.isActive,
      isVerified: input.isVerified,
      roles: {
        create: roleIds.map((roleId) => ({ roleId })),
      },
      ...(hasStudent ? { studentProfile: { create: {} } } : {}),
      ...(hasTrainer
        ? {
            trainerProfile: {
              create: {
                specialization: input.specialization ?? null,
                experienceYears: input.experienceYears ?? 0,
              },
            },
          }
        : {}),
    },
    include: {
      roles: { include: { role: true } },
      studentProfile: true,
      trainerProfile: true,
    },
  });

  await recordAuditLog({
    userId: actor.id,
    action: "ADMIN_CREATE_USER",
    entity: "User",
    entityId: created.id,
    metadata: { roles: input.roles },
    ipAddress,
  });

  return {
    ...sanitizeUser(created),
    studentProfile: created.studentProfile,
    trainerProfile: created.trainerProfile,
  };
}

export async function updateUserStatus(
  actor: AuthenticatedUser,
  targetUserId: string,
  isActive: boolean,
  ipAddress?: string
) {
  if (actor.id === targetUserId && !isActive) {
    throw new ValidationError("You cannot deactivate your own account.");
  }

  const target = await prisma.user.findUnique({
    where: { id: targetUserId },
    include: { roles: { include: { role: true } } },
  });

  if (!target) {
    throw new NotFoundError("User not found");
  }

  const targetRoles = target.roles.map((ur) => ur.role.name);
  const targetIsElevated = targetRoles.some((r) => ELEVATED_ROLES.includes(r));

  if (targetIsElevated && !actor.roles.includes(RoleType.SUPER_ADMIN)) {
    throw new ForbiddenError(
      "Only a Super Administrator can activate or deactivate Admin accounts."
    );
  }

  const updated = await prisma.user.update({
    where: { id: targetUserId },
    data: { isActive },
    include: { roles: { include: { role: true } } },
  });

  await recordAuditLog({
    userId: actor.id,
    action: isActive ? "USER_ACTIVATED" : "USER_DEACTIVATED",
    entity: "User",
    entityId: targetUserId,
    ipAddress,
  });

  return sanitizeUser(updated);
}

export async function assignUserRoles(
  actor: AuthenticatedUser,
  targetUserId: string,
  roles: RoleType[],
  ipAddress?: string
) {
  assertCanAssignRoles(actor.roles, roles);

  const target = await prisma.user.findUnique({
    where: { id: targetUserId },
    include: { roles: { include: { role: true } } },
  });

  if (!target) {
    throw new NotFoundError("User not found");
  }

  const existingRoles = target.roles.map((ur) => ur.role.name);
  if (
    existingRoles.some((r) => ELEVATED_ROLES.includes(r)) &&
    !actor.roles.includes(RoleType.SUPER_ADMIN)
  ) {
    throw new ForbiddenError("Only a Super Administrator can modify an Admin's roles.");
  }

  const roleIds = await resolveRoleIds(roles);

  await prisma.$transaction(async (tx) => {
    await tx.userRole.deleteMany({ where: { userId: targetUserId } });
    await tx.userRole.createMany({
      data: roleIds.map((roleId) => ({ userId: targetUserId, roleId })),
    });

    if (roles.includes(RoleType.STUDENT)) {
      await tx.studentProfile.upsert({
        where: { userId: targetUserId },
        update: {},
        create: { userId: targetUserId },
      });
    }

    if (roles.includes(RoleType.TRAINER)) {
      await tx.trainerProfile.upsert({
        where: { userId: targetUserId },
        update: {},
        create: { userId: targetUserId },
      });
    }
  });

  const updated = await prisma.user.findUniqueOrThrow({
    where: { id: targetUserId },
    include: { roles: { include: { role: true } } },
  });

  await recordAuditLog({
    userId: actor.id,
    action: "USER_ROLES_UPDATED",
    entity: "User",
    entityId: targetUserId,
    metadata: { roles },
    ipAddress,
  });

  return sanitizeUser(updated);
}

export async function updateOwnProfile(
  actor: AuthenticatedUser,
  input: UpdateMyProfileInput,
  ipAddress?: string
) {
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: actor.id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
      },
    });

    if (input.studentProfile && actor.roles.includes(RoleType.STUDENT)) {
      await tx.studentProfile.upsert({
        where: { userId: actor.id },
        update: input.studentProfile,
        create: { userId: actor.id, ...input.studentProfile },
      });
    }

    if (input.trainerProfile && actor.roles.includes(RoleType.TRAINER)) {
      await tx.trainerProfile.upsert({
        where: { userId: actor.id },
        update: input.trainerProfile,
        create: { userId: actor.id, ...input.trainerProfile },
      });
    }
  });

  const updated = await prisma.user.findUniqueOrThrow({
    where: { id: actor.id },
    include: {
      roles: { include: { role: true } },
      studentProfile: true,
      trainerProfile: true,
    },
  });

  await recordAuditLog({
    userId: actor.id,
    action: "PROFILE_UPDATED",
    entity: "User",
    entityId: actor.id,
    ipAddress,
  });

  return {
    ...sanitizeUser(updated),
    studentProfile: updated.studentProfile,
    trainerProfile: updated.trainerProfile,
  };
}

export async function updateStudentProfile(
  actor: AuthenticatedUser,
  targetUserId: string,
  input: UpdateStudentProfileInput,
  ipAddress?: string
) {
  assertProfileOwnershipOrAdmin(actor, targetUserId);

  const user = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!user) {
    throw new NotFoundError("User not found");
  }

  const profile = await prisma.studentProfile.upsert({
    where: { userId: targetUserId },
    update: input,
    create: { userId: targetUserId, ...input },
  });

  await recordAuditLog({
    userId: actor.id,
    action: "STUDENT_PROFILE_UPDATED",
    entity: "StudentProfile",
    entityId: profile.id,
    ipAddress,
  });

  return profile;
}

export async function updateTrainerProfile(
  actor: AuthenticatedUser,
  targetUserId: string,
  input: UpdateTrainerProfileInput,
  ipAddress?: string
) {
  assertProfileOwnershipOrAdmin(actor, targetUserId);

  const user = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!user) {
    throw new NotFoundError("User not found");
  }

  const profile = await prisma.trainerProfile.upsert({
    where: { userId: targetUserId },
    update: input,
    create: { userId: targetUserId, ...input },
  });

  await recordAuditLog({
    userId: actor.id,
    action: "TRAINER_PROFILE_UPDATED",
    entity: "TrainerProfile",
    entityId: profile.id,
    ipAddress,
  });

  return profile;
}

export async function listPublicTrainers() {
  const trainers = await prisma.user.findMany({
    where: {
      isActive: true,
      roles: {
        some: {
          role: { name: RoleType.TRAINER },
        },
      },
    },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      avatarUrl: true,
      trainerProfile: {
        select: {
          specialization: true,
          experienceYears: true,
          bio: true,
          ratingAverage: true,
          ratingCount: true,
        },
      },
    },
  });

  return trainers;
}

export async function createGuestApplication(input: CreateGuestApplicationInput) {
  if (input.bootcampId) {
    const bootcamp = await prisma.bootcamp.findUnique({
      where: { id: input.bootcampId },
      select: { id: true, isPublished: true },
    });
    if (!bootcamp || !bootcamp.isPublished) {
      throw new NotFoundError("Selected bootcamp program was not found.");
    }
  }

  return prisma.guestApplication.create({
    data: {
      fullName: input.fullName,
      email: input.email,
      phone: input.phone ?? null,
      bootcampId: input.bootcampId ?? null,
      motivation: input.motivation,
      status: ApplicationStatus.PENDING,
    },
  });
}

export async function listGuestApplications(query: ListApplicationsQuery) {
  const { status, page, limit } = query;
  const where: Prisma.GuestApplicationWhereInput = status ? { status } : {};

  const [total, items] = await prisma.$transaction([
    prisma.guestApplication.count({ where }),
    prisma.guestApplication.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        bootcamp: {
          select: { id: true, title: true, slug: true },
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

export async function updateGuestApplicationStatus(
  actor: AuthenticatedUser,
  applicationId: string,
  status: ApplicationStatus,
  ipAddress?: string
) {
  const existing = await prisma.guestApplication.findUnique({
    where: { id: applicationId },
  });

  if (!existing) {
    throw new NotFoundError("Application not found");
  }

  const updated = await prisma.guestApplication.update({
    where: { id: applicationId },
    data: { status },
  });

  await recordAuditLog({
    userId: actor.id,
    action: "APPLICATION_STATUS_UPDATED",
    entity: "GuestApplication",
    entityId: applicationId,
    metadata: { status },
    ipAddress,
  });

  return updated;
}
