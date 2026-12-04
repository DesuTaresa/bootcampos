import { EnrollmentStatus, Prisma, RiskLevel, RoleType } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { recordAuditLog } from "../../lib/audit";
import { AuthenticatedUser } from "../../middleware/auth.middleware";
import { hasAdminAccess } from "../users/users.service";
import { assertBatchTrainerOrAdminAccess } from "../attendance/classes.service";
import { calculateAttendancePercentage } from "../attendance/attendance.service";
import { ForbiddenError, NotFoundError } from "../../lib/errors";
import { EvaluateEwsInput, ListEwsAlertsQuery } from "./analytics.schema";

export interface EwsRiskInput {
  attendanceRate: number;
  overdueAssignmentCount: number;
  averageAssessmentGrade: number | null;
  daysSinceLastActivity: number;
}

export interface EwsRiskResult {
  riskScore: number;
  riskLevel: RiskLevel;
  triggers: string[];
}

export function evaluateStudentRiskScore(input: EwsRiskInput): EwsRiskResult {
  let riskScore = 0;
  const triggers: string[] = [];

  if (input.attendanceRate < 70) {
    riskScore += 40;
    triggers.push(`Severe attendance deficit (${Math.round(input.attendanceRate)}%)`);
  } else if (input.attendanceRate < 80) {
    riskScore += 25;
    triggers.push(`Sub-threshold attendance (${Math.round(input.attendanceRate)}%)`);
  }

  if (input.overdueAssignmentCount >= 3) {
    riskScore += 35;
    triggers.push(`${input.overdueAssignmentCount} overdue assignments unsubmitted`);
  } else if (input.overdueAssignmentCount >= 1) {
    riskScore += 20;
    triggers.push(`${input.overdueAssignmentCount} overdue assignment(s)`);
  }

  if (input.averageAssessmentGrade !== null) {
    if (input.averageAssessmentGrade < 50) {
      riskScore += 30;
      triggers.push(
        `Failing assessment average (${Math.round(input.averageAssessmentGrade)}%)`
      );
    } else if (input.averageAssessmentGrade < 65) {
      riskScore += 15;
      triggers.push(
        `Below-par assessment average (${Math.round(input.averageAssessmentGrade)}%)`
      );
    }
  }

  if (input.daysSinceLastActivity >= 7) {
    riskScore += 25;
    triggers.push(`Prolonged LMS inactivity (${input.daysSinceLastActivity} days)`);
  } else if (input.daysSinceLastActivity >= 4) {
    riskScore += 15;
    triggers.push(`LMS inactivity (${input.daysSinceLastActivity} days)`);
  }

  const bounded = Math.min(100, Math.max(0, riskScore));
  const riskLevel =
    bounded >= 60
      ? RiskLevel.CRITICAL
      : bounded >= 30
      ? RiskLevel.MODERATE
      : RiskLevel.LOW;

  return {
    riskScore: bounded,
    riskLevel,
    triggers,
  };
}

function parseTriggers(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function listEwsAlerts(
  actor: AuthenticatedUser,
  query: ListEwsAlertsQuery
) {
  const isAdmin = hasAdminAccess(actor.roles);
  const { batchId, riskLevel, isResolved, page, limit } = query;

  if (batchId && !isAdmin) {
    await assertBatchTrainerOrAdminAccess(actor, batchId);
  }

  const where: Prisma.EarlyWarningAlertWhereInput = {
    ...(riskLevel ? { riskLevel } : {}),
    ...(typeof isResolved === "boolean" ? { isResolved } : {}),
    enrollment: {
      ...(batchId ? { batchId } : {}),
      ...(!isAdmin && actor.roles.includes(RoleType.TRAINER)
        ? { batch: { trainerAssignments: { some: { userId: actor.id } } } }
        : {}),
    },
  };

  const [total, rows] = await prisma.$transaction([
    prisma.earlyWarningAlert.count({ where }),
    prisma.earlyWarningAlert.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: [{ isResolved: "asc" }, { riskScore: "desc" }, { createdAt: "desc" }],
      include: {
        enrollment: {
          include: {
            user: { select: { id: true, name: true, email: true, avatarUrl: true } },
            batch: {
              include: {
                bootcamp: { select: { id: true, title: true } },
              },
            },
          },
        },
        resolvedBy: { select: { id: true, name: true } },
      },
    }),
  ]);

  return {
    items: rows.map((row) => ({
      id: row.id,
      enrollmentId: row.enrollmentId,
      student: row.enrollment.user,
      batch: {
        id: row.enrollment.batch.id,
        name: row.enrollment.batch.name,
        code: row.enrollment.batch.code,
        bootcampTitle: row.enrollment.batch.bootcamp.title,
      },
      riskScore: row.riskScore,
      riskLevel: row.riskLevel,
      triggers: parseTriggers(row.triggers),
      isResolved: row.isResolved,
      actionTaken: row.actionTaken,
      resolvedBy: row.resolvedBy,
      resolvedAt: row.resolvedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    })),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function listMyEwsAlerts(actor: AuthenticatedUser) {
  const rows = await prisma.earlyWarningAlert.findMany({
    where: {
      enrollment: { userId: actor.id },
      isResolved: false,
    },
    orderBy: { riskScore: "desc" },
    include: {
      enrollment: {
        include: {
          batch: { select: { id: true, name: true, code: true } },
        },
      },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    batch: row.enrollment.batch,
    riskScore: row.riskScore,
    riskLevel: row.riskLevel,
    triggers: parseTriggers(row.triggers),
    createdAt: row.createdAt,
  }));
}

export async function evaluateEwsAlerts(
  actor: AuthenticatedUser,
  input: EvaluateEwsInput,
  ipAddress?: string
) {
  const isAdmin = hasAdminAccess(actor.roles);

  if (input.batchId) {
    await assertBatchTrainerOrAdminAccess(actor, input.batchId);
  } else if (!isAdmin && !input.enrollmentId) {
    throw new ForbiddenError("Trainers must specify a batchId or enrollmentId to evaluate.");
  }

  const enrollments = await prisma.enrollment.findMany({
    where: {
      status: EnrollmentStatus.ACTIVE,
      ...(input.enrollmentId ? { id: input.enrollmentId } : {}),
      ...(input.batchId ? { batchId: input.batchId } : {}),
      ...(!isAdmin && actor.roles.includes(RoleType.TRAINER)
        ? { batch: { trainerAssignments: { some: { userId: actor.id } } } }
        : {}),
    },
    include: {
      user: { select: { id: true, name: true } },
      batch: {
        include: {
          bootcamp: {
            include: {
              courses: {
                include: {
                  assignments: true,
                },
              },
            },
          },
          classSchedules: true,
          trainerAssignments: { select: { userId: true } },
        },
      },
      attendances: true,
      submissions: {
        include: { assignment: { select: { maxScore: true } } },
      },
      quizAttempts: true,
      lessonProgress: { orderBy: { lastVisitedAt: "desc" }, take: 1 },
      gamification: { select: { lastActiveDate: true } },
    },
  });

  if (input.enrollmentId && enrollments.length === 0) {
    throw new NotFoundError("Active enrollment not found or inaccessible.");
  }

  const now = new Date();
  const evaluated: Array<{
    enrollmentId: string;
    studentName: string;
    riskScore: number;
    riskLevel: RiskLevel;
    triggers: string[];
  }> = [];

  for (const enr of enrollments) {
    const conducted = enr.batch.classSchedules.filter(
      (cs) => cs.isCompleted || cs.scheduledStart <= now
    ).length;

    const attendanceRate = calculateAttendancePercentage(enr.attendances, conducted);

    const allAssignments = enr.batch.bootcamp.courses.flatMap((c) => c.assignments);
    const submittedIds = new Set(enr.submissions.map((s) => s.assignmentId));
    const overdueAssignmentCount = allAssignments.filter(
      (a) => a.dueDate < now && !submittedIds.has(a.id)
    ).length;

    const gradeScores: number[] = [];
    for (const s of enr.submissions) {
      if (s.score !== null && s.assignment.maxScore > 0) {
        gradeScores.push((s.score / s.assignment.maxScore) * 100);
      }
    }
    for (const qa of enr.quizAttempts) {
      gradeScores.push(qa.score);
    }

    const averageAssessmentGrade =
      gradeScores.length > 0
        ? gradeScores.reduce((sum, g) => sum + g, 0) / gradeScores.length
        : null;

    const lastActivityCandidates = [
      enr.enrolledAt,
      enr.gamification?.lastActiveDate,
      enr.lessonProgress[0]?.lastVisitedAt,
    ].filter((d): d is Date => Boolean(d));

    const latestActivity = new Date(
      Math.max(...lastActivityCandidates.map((d) => d.getTime()))
    );
    const daysSinceLastActivity = Math.max(
      0,
      Math.floor((now.getTime() - latestActivity.getTime()) / (24 * 60 * 60 * 1000))
    );

    const risk = evaluateStudentRiskScore({
      attendanceRate,
      overdueAssignmentCount,
      averageAssessmentGrade,
      daysSinceLastActivity,
    });

    const existingOpen = await prisma.earlyWarningAlert.findFirst({
      where: { enrollmentId: enr.id, isResolved: false },
    });

    if (risk.riskLevel === RiskLevel.LOW) {
      if (existingOpen) {
        await prisma.earlyWarningAlert.update({
          where: { id: existingOpen.id },
          data: {
            isResolved: true,
            actionTaken: "Automatically resolved after metrics returned to safe thresholds.",
            resolvedAt: now,
          },
        });
      }
    } else if (existingOpen) {
      await prisma.earlyWarningAlert.update({
        where: { id: existingOpen.id },
        data: {
          riskScore: risk.riskScore,
          riskLevel: risk.riskLevel,
          triggers: JSON.stringify(risk.triggers),
        },
      });
    } else {
      await prisma.earlyWarningAlert.create({
        data: {
          enrollmentId: enr.id,
          riskScore: risk.riskScore,
          riskLevel: risk.riskLevel,
          triggers: JSON.stringify(risk.triggers),
        },
      });

      if (risk.riskLevel === RiskLevel.CRITICAL) {
        const trainerIds = enr.batch.trainerAssignments.map((ta) => ta.userId);
        if (trainerIds.length > 0) {
          await prisma.notification.createMany({
            data: trainerIds.map((tid) => ({
              userId: tid,
              type: "EWS_CRITICAL",
              title: "Critical Early Warning Alert",
              message: `${enr.user.name} in ${enr.batch.name} flagged at risk (${risk.riskScore}/100).`,
              linkUrl: "/trainer/ews",
            })),
          });
        }
      }
    }

    evaluated.push({
      enrollmentId: enr.id,
      studentName: enr.user.name,
      ...risk,
    });
  }

  await recordAuditLog({
    userId: actor.id,
    action: "EWS_EVALUATED",
    entity: "EarlyWarningAlert",
    entityId: input.batchId ?? input.enrollmentId ?? "PLATFORM",
    metadata: { evaluatedCount: evaluated.length },
    ipAddress,
  });

  return evaluated;
}

export async function resolveEwsAlert(
  actor: AuthenticatedUser,
  alertId: string,
  actionTaken: string,
  ipAddress?: string
) {
  const alert = await prisma.earlyWarningAlert.findUnique({
    where: { id: alertId },
    include: {
      enrollment: { select: { batchId: true } },
    },
  });

  if (!alert) {
    throw new NotFoundError("Early warning alert not found");
  }

  await assertBatchTrainerOrAdminAccess(actor, alert.enrollment.batchId);

  const updated = await prisma.earlyWarningAlert.update({
    where: { id: alertId },
    data: {
      isResolved: true,
      actionTaken,
      resolvedById: actor.id,
      resolvedAt: new Date(),
    },
  });

  await recordAuditLog({
    userId: actor.id,
    action: "EWS_ALERT_RESOLVED",
    entity: "EarlyWarningAlert",
    entityId: alertId,
    metadata: { actionTaken },
    ipAddress,
  });

  return updated;
}
