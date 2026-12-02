import bcrypt from "bcryptjs";
import { RoleType } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { env } from "../../config/env";
import { generateOpaqueToken, signAccessToken } from "../../lib/jwt";
import { recordAuditLog } from "../../lib/audit";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from "../../lib/errors";
import {
  ChangePasswordInput,
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
} from "./auth.schema";

function sanitizeUser(user: {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  phone: string | null;
  isActive: boolean;
  isVerified: boolean;
  createdAt: Date;
  roles: Array<{ role: { name: RoleType } }>;
}) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatarUrl: user.avatarUrl,
    phone: user.phone,
    isActive: user.isActive,
    isVerified: user.isVerified,
    roles: user.roles.map((r) => r.role.name),
    createdAt: user.createdAt,
  };
}

export async function registerUser(input: RegisterInput, ipAddress?: string) {
  const existing = await prisma.user.findUnique({
    where: { email: input.email },
  });

  if (existing) {
    throw new ConflictError("An account with this email already exists.");
  }

  const passwordHash = await bcrypt.hash(input.password, env.bcryptRounds);
  const verificationToken = generateOpaqueToken(24);

  const studentRole = await prisma.role.upsert({
    where: { name: RoleType.STUDENT },
    update: {},
    create: {
      name: RoleType.STUDENT,
      description: "Enrolled learner accessing courses and assessments",
    },
  });

  const createdUser = await prisma.user.create({
    data: {
      email: input.email,
      name: input.name,
      phone: input.phone ?? null,
      passwordHash,
      isActive: true,
      isVerified: false,
      verificationToken,
      roles: {
        create: {
          roleId: studentRole.id,
        },
      },
      studentProfile: {
        create: {},
      },
    },
    include: {
      roles: {
        include: {
          role: true,
        },
      },
    },
  });

  await recordAuditLog({
    userId: createdUser.id,
    action: "USER_REGISTERED",
    entity: "User",
    entityId: createdUser.id,
    ipAddress,
  });

  return {
    user: sanitizeUser(createdUser),
    // Exposed only outside production so email verification can be tested without SMTP
    ...(env.nodeEnv !== "production" ? { verificationToken } : {}),
  };
}

export async function loginUser(input: LoginInput, ipAddress?: string) {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    include: {
      roles: {
        include: {
          role: true,
        },
      },
    },
  });

  if (!user) {
    throw new UnauthorizedError("Invalid email or password");
  }

  const passwordMatches = await bcrypt.compare(input.password, user.passwordHash);
  if (!passwordMatches) {
    throw new UnauthorizedError("Invalid email or password");
  }

  if (!user.isActive) {
    throw new ForbiddenError("Your account has been deactivated. Contact an administrator.");
  }

  const roles = user.roles.map((ur) => ur.role.name);
  const token = signAccessToken({
    id: user.id,
    email: user.email,
    name: user.name,
    roles,
  });

  await recordAuditLog({
    userId: user.id,
    action: "USER_LOGIN",
    entity: "User",
    entityId: user.id,
    ipAddress,
  });

  return {
    user: sanitizeUser(user),
    token,
  };
}

export async function verifyEmailToken(token: string, ipAddress?: string) {
  const user = await prisma.user.findFirst({
    where: { verificationToken: token },
  });

  if (!user) {
    throw new ValidationError("Invalid or expired email verification token.");
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      isVerified: true,
      verificationToken: null,
    },
    include: {
      roles: {
        include: {
          role: true,
        },
      },
    },
  });

  await recordAuditLog({
    userId: user.id,
    action: "EMAIL_VERIFIED",
    entity: "User",
    entityId: user.id,
    ipAddress,
  });

  return sanitizeUser(updated);
}

export async function requestPasswordReset(
  input: ForgotPasswordInput,
  ipAddress?: string
) {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
  });

  // Always respond identically to avoid revealing registered emails
  if (!user || !user.isActive) {
    return { sent: true };
  }

  const resetToken = generateOpaqueToken(24);
  const resetTokenExpiresAt = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes

  await prisma.user.update({
    where: { id: user.id },
    data: {
      resetToken,
      resetTokenExpiresAt,
    },
  });

  await recordAuditLog({
    userId: user.id,
    action: "PASSWORD_RESET_REQUESTED",
    entity: "User",
    entityId: user.id,
    ipAddress,
  });

  return {
    sent: true,
    ...(env.nodeEnv !== "production" ? { resetToken } : {}),
  };
}

export async function resetPasswordWithToken(
  input: ResetPasswordInput,
  ipAddress?: string
) {
  const user = await prisma.user.findFirst({
    where: {
      resetToken: input.token,
      resetTokenExpiresAt: { gt: new Date() },
    },
  });

  if (!user) {
    throw new ValidationError("Invalid or expired password reset token.");
  }

  const passwordHash = await bcrypt.hash(input.newPassword, env.bcryptRounds);

  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash,
      resetToken: null,
      resetTokenExpiresAt: null,
    },
  });

  await recordAuditLog({
    userId: user.id,
    action: "PASSWORD_RESET_COMPLETED",
    entity: "User",
    entityId: user.id,
    ipAddress,
  });
}

export async function changeUserPassword(
  userId: string,
  input: ChangePasswordInput,
  ipAddress?: string
) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
  });

  if (!user) {
    throw new NotFoundError("User not found");
  }

  const matches = await bcrypt.compare(input.currentPassword, user.passwordHash);
  if (!matches) {
    throw new UnauthorizedError("Current password is incorrect");
  }

  const passwordHash = await bcrypt.hash(input.newPassword, env.bcryptRounds);

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash },
  });

  await recordAuditLog({
    userId: user.id,
    action: "PASSWORD_CHANGED",
    entity: "User",
    entityId: user.id,
    ipAddress,
  });
}

export async function getAuthenticatedUserProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      roles: {
        include: {
          role: true,
        },
      },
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
