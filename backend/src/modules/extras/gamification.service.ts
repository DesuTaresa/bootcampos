import { AttendanceStatus, EnrollmentStatus, RoleType } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { AuthenticatedUser } from "../../middleware/auth.middleware";
import { assertEnrollmentReadAccess } from "../enrollments/enrollments.service";
import { hasAdminAccess } from "../users/users.service";
import { ForbiddenError, NotFoundError } from "../../lib/errors";

export function determineEligibleBadgeCodes(params: {
  currentXP: number;
  presentCount: number;
  absentCount: number;
  approvedMilestonesCount: number;
}): string[] {
  const eligible: string[] = [];

  if (params.currentXP >= 10) eligible.push("FIRST_STEP");
  if (params.currentXP >= 150) eligible.push("CODE_WARRIOR");
  if (params.approvedMilestonesCount >= 1 || params.currentXP >= 500) {
    eligible.push("MASTER_DEVELOPER");
  }
  if (params.presentCount >= 5 && params.absentCount === 0) {
    eligible.push("PERFECT_ATTENDANCE");
  }

  return eligible;
}

export async function getGamificationProfile(
  actor: AuthenticatedUser,
  enrollmentId: string
) {
  const enrollment = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    select: { userId: true, batchId: true },
  });
  if (!enrollment) {
    throw new NotFoundError("Enrollment not found");
  }

  await assertEnrollmentReadAccess(actor, enrollment);

  const [profile, allBadges] = await Promise.all([
    prisma.gamificationProfile.upsert({
      where: { enrollmentId },
      update: {},
      create: { enrollmentId, currentXP: 0, currentStreakDays: 0 },
      include: {
        userBadges: {
          include: { badge: true },
          orderBy: { awardedAt: "desc" },
        },
        xpTransactions: {
          orderBy: { createdAt: "desc" },
          take: 25,
        },
      },
    }),
    prisma.badge.findMany({ orderBy: { xpBonus: "asc" } }),
  ]);

  const earnedMap = new Map(
    profile.userBadges.map((ub) => [ub.badgeId, ub.awardedAt])
  );

  return {
    enrollmentId,
    currentXP: profile.currentXP,
    currentStreakDays: profile.currentStreakDays,
    lastActiveDate: profile.lastActiveDate,
    earnedBadges: profile.userBadges.map((ub) => ({
      ...ub.badge,
      awardedAt: ub.awardedAt,
    })),
    badgesCatalog: allBadges.map((b) => ({
      ...b,
      unlocked: earnedMap.has(b.id),
      awardedAt: earnedMap.get(b.id) ?? null,
    })),
    xpTransactions: profile.xpTransactions,
  };
}

export async function evaluateAndAwardBadges(
  actor: AuthenticatedUser,
  enrollmentId: string
) {
  const enrollment = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    include: {
      attendances: { select: { status: true } },
      projectSubmissions: { select: { status: true } },
      gamification: {
        include: { userBadges: true },
      },
    },
  });

  if (!enrollment) {
    throw new NotFoundError("Enrollment not found");
  }

  await assertEnrollmentReadAccess(actor, enrollment);

  const profile =
    enrollment.gamification ??
    (await prisma.gamificationProfile.create({
      data: { enrollmentId, currentXP: 0, currentStreakDays: 0 },
      include: { userBadges: true },
    }));

  const presentCount = enrollment.attendances.filter(
    (a) => a.status === AttendanceStatus.PRESENT
  ).length;
  const absentCount = enrollment.attendances.filter(
    (a) => a.status === AttendanceStatus.ABSENT
  ).length;
  const approvedMilestonesCount = enrollment.projectSubmissions.filter(
    (p) => p.status === "APPROVED"
  ).length;

  const eligibleCodes = determineEligibleBadgeCodes({
    currentXP: profile.currentXP,
    presentCount,
    absentCount,
    approvedMilestonesCount,
  });

  if (eligibleCodes.length === 0) {
    return { newlyAwarded: [] };
  }

  const allMatchingBadges = await prisma.badge.findMany({
    where: { code: { in: eligibleCodes } },
  });

  const ownedIds = new Set(profile.userBadges.map((ub) => ub.badgeId));
  const toAward = allMatchingBadges.filter((b) => !ownedIds.has(b.id));

  if (toAward.length === 0) {
    return { newlyAwarded: [] };
  }

  await prisma.$transaction(async (tx) => {
    for (const badge of toAward) {
      await tx.userBadge.create({
        data: { profileId: profile.id, badgeId: badge.id },
      });

      await tx.gamificationProfile.update({
        where: { id: profile.id },
        data: { currentXP: { increment: badge.xpBonus } },
      });

      await tx.xpTransaction.create({
        data: {
          profileId: profile.id,
          amount: badge.xpBonus,
          reason: `Badge unlocked: ${badge.name}`,
        },
      });

      await tx.notification.create({
        data: {
          userId: enrollment.userId,
          type: "BADGE_UNLOCKED",
          title: "New Badge Unlocked!",
          message: `You earned the '${badge.name}' badge (+${badge.xpBonus} XP).`,
          linkUrl: "/student/leaderboard",
        },
      });
    }
  });

  return { newlyAwarded: toAward };
}

export async function getBatchLeaderboard(
  actor: AuthenticatedUser,
  batchId: string,
  anonymous = false
) {
  const isAdmin = hasAdminAccess(actor.roles);

  if (!isAdmin) {
    const [trainerAccess, studentEnrollment] = await Promise.all([
      actor.roles.includes(RoleType.TRAINER)
        ? prisma.trainerAssignment.findUnique({
            where: { userId_batchId: { userId: actor.id, batchId } },
          })
        : null,
      prisma.enrollment.findUnique({
        where: { userId_batchId: { userId: actor.id, batchId } },
      }),
    ]);

    if (!trainerAccess && !studentEnrollment) {
      throw new ForbiddenError("You do not have access to this batch leaderboard.");
    }
  }

  const enrollments = await prisma.enrollment.findMany({
    where: {
      batchId,
      status: { in: [EnrollmentStatus.ACTIVE, EnrollmentStatus.COMPLETED] },
    },
    include: {
      user: { select: { id: true, name: true, avatarUrl: true } },
      gamification: {
        include: {
          userBadges: {
            include: { badge: true },
          },
        },
      },
    },
  });

  const ranked = enrollments
    .map((enr) => ({
      enrollmentId: enr.id,
      userId: enr.user.id,
      name:
        anonymous && enr.user.id !== actor.id
          ? `Trainee #${enr.id.slice(0, 6).toUpperCase()}`
          : enr.user.name,
      avatarUrl: anonymous && enr.user.id !== actor.id ? null : enr.user.avatarUrl,
      isCurrentUser: enr.user.id === actor.id,
      currentXP: enr.gamification?.currentXP ?? 0,
      currentStreakDays: enr.gamification?.currentStreakDays ?? 0,
      badges: enr.gamification?.userBadges.map((ub) => ub.badge) ?? [],
    }))
    .sort((a, b) => b.currentXP - a.currentXP);

  return ranked.map((entry, idx) => ({
    rank: idx + 1,
    ...entry,
  }));
}
