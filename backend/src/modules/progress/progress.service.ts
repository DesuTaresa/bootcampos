import { AttendanceStatus, EnrollmentStatus, MilestoneStatus, RoleType } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { AuthenticatedUser } from "../../middleware/auth.middleware";
import { assertEnrollmentReadAccess } from "../enrollments/enrollments.service";
import { hasAdminAccess } from "../users/users.service";
import { ForbiddenError, NotFoundError } from "../../lib/errors";

export interface ProgressCalculationInput {
  completedLessons: number;
  totalLessons: number;
  completedMandatoryLessons: number;
  totalMandatoryLessons: number;
  totalAssignments: number;
  submissions: Array<{
    score: number | null;
    maxScore: number;
  }>;
  passedQuizIdsCount: number;
  totalQuizzes: number;
  conductedClasses: number;
  attendances: Array<{ status: AttendanceStatus }>;
  totalMilestones: number;
  approvedMilestones: number;
}

export interface ProgressMetrics {
  compositeScore: number;
  lessonProgress: number;
  assignmentProgress: number;
  quizProgress: number;
  attendanceRate: number;
  projectProgress: number;
  completedLessons: number;
  pendingLessons: number;
  totalLessons: number;
  completedMandatoryLessons: number;
  totalMandatoryLessons: number;
  submittedAssignments: number;
  totalAssignments: number;
  averageAssignmentGrade: number;
  passedQuizzes: number;
  totalQuizzes: number;
  conductedClasses: number;
  approvedMilestones: number;
  totalMilestones: number;
}

export function calculateProgressMetrics(
  input: ProgressCalculationInput
): ProgressMetrics {
  const clampPct = (val: number) => Math.min(100, Math.max(0, Math.round(val)));

  const lessonProgress =
    input.totalLessons > 0
      ? clampPct((input.completedLessons / input.totalLessons) * 100)
      : 100;

  const graded = input.submissions.filter(
    (s): s is { score: number; maxScore: number } =>
      s.score !== null && s.maxScore > 0
  );

  const averageAssignmentGrade =
    graded.length > 0
      ? clampPct(
          graded.reduce((sum, s) => sum + (s.score / s.maxScore) * 100, 0) /
            graded.length
        )
      : 0;

  const assignmentProgress =
    input.totalAssignments > 0
      ? clampPct(
          input.submissions.reduce((sum, s) => {
            if (s.score !== null && s.maxScore > 0) {
              return sum + Math.min(100, (s.score / s.maxScore) * 100);
            }
            return sum + 50; // pending review credit
          }, 0) / input.totalAssignments
        )
      : 100;

  const quizProgress =
    input.totalQuizzes > 0
      ? clampPct((input.passedQuizIdsCount / input.totalQuizzes) * 100)
      : 100;

  const attendanceScore = input.attendances.reduce((sum, a) => {
    if (a.status === AttendanceStatus.PRESENT || a.status === AttendanceStatus.EXCUSED) {
      return sum + 1;
    }
    if (a.status === AttendanceStatus.LATE) {
      return sum + 0.75;
    }
    return sum;
  }, 0);

  const attendanceRate =
    input.conductedClasses > 0
      ? clampPct((attendanceScore / input.conductedClasses) * 100)
      : 100;

  const projectProgress =
    input.totalMilestones > 0
      ? clampPct((input.approvedMilestones / input.totalMilestones) * 100)
      : 100;

  // Weighted composite: 35% lessons, 35% assignments, 15% quizzes, 15% attendance
  const compositeScore = clampPct(
    lessonProgress * 0.35 +
      assignmentProgress * 0.35 +
      quizProgress * 0.15 +
      attendanceRate * 0.15
  );

  return {
    compositeScore,
    lessonProgress,
    assignmentProgress,
    quizProgress,
    attendanceRate,
    projectProgress,
    completedLessons: input.completedLessons,
    pendingLessons: Math.max(0, input.totalLessons - input.completedLessons),
    totalLessons: input.totalLessons,
    completedMandatoryLessons: input.completedMandatoryLessons,
    totalMandatoryLessons: input.totalMandatoryLessons,
    submittedAssignments: input.submissions.length,
    totalAssignments: input.totalAssignments,
    averageAssignmentGrade,
    passedQuizzes: input.passedQuizIdsCount,
    totalQuizzes: input.totalQuizzes,
    conductedClasses: input.conductedClasses,
    approvedMilestones: input.approvedMilestones,
    totalMilestones: input.totalMilestones,
  };
}

export function evaluateBootcampCompletion(
  metrics: ProgressMetrics,
  rules: {
    minAttendancePct: number;
    minAssignmentAvgPct: number;
    requireCapstone: boolean;
  }
) {
  const mandatoryLessonsMet =
    metrics.completedMandatoryLessons >= metrics.totalMandatoryLessons;
  const attendanceMet = metrics.attendanceRate >= rules.minAttendancePct;
  const assignmentMet =
    metrics.totalAssignments === 0 ||
    metrics.averageAssignmentGrade >= rules.minAssignmentAvgPct;
  const capstoneMet =
    !rules.requireCapstone ||
    metrics.totalMilestones === 0 ||
    metrics.approvedMilestones >= metrics.totalMilestones;

  return {
    isEligibleForCompletion:
      mandatoryLessonsMet && attendanceMet && assignmentMet && capstoneMet,
    requirements: {
      mandatoryLessons: {
        satisfied: mandatoryLessonsMet,
        current: metrics.completedMandatoryLessons,
        required: metrics.totalMandatoryLessons,
      },
      attendance: {
        satisfied: attendanceMet,
        currentPct: metrics.attendanceRate,
        requiredPct: rules.minAttendancePct,
      },
      assignments: {
        satisfied: assignmentMet,
        currentPct: metrics.averageAssignmentGrade,
        requiredPct: rules.minAssignmentAvgPct,
      },
      capstone: {
        satisfied: capstoneMet,
        approved: metrics.approvedMilestones,
        required: rules.requireCapstone ? metrics.totalMilestones : 0,
      },
    },
  };
}

async function resolveActiveStudentEnrollmentForLesson(
  userId: string,
  lessonId: string
) {
  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    include: {
      module: {
        include: {
          course: true,
        },
      },
    },
  });

  if (!lesson) {
    throw new NotFoundError("Lesson not found");
  }

  const enrollment = await prisma.enrollment.findFirst({
    where: {
      userId,
      status: { in: [EnrollmentStatus.ACTIVE, EnrollmentStatus.COMPLETED] },
      batch: {
        bootcampId: lesson.module.course.bootcampId,
      },
    },
  });

  if (!enrollment) {
    throw new ForbiddenError("You are not enrolled in this course's bootcamp.");
  }

  return { lesson, enrollment };
}

export async function recordLessonVisit(userId: string, lessonId: string) {
  const { enrollment } = await resolveActiveStudentEnrollmentForLesson(
    userId,
    lessonId
  );

  const now = new Date();
  const [progress] = await prisma.$transaction([
    prisma.lessonProgress.upsert({
      where: {
        enrollmentId_lessonId: {
          enrollmentId: enrollment.id,
          lessonId,
        },
      },
      update: { lastVisitedAt: now },
      create: {
        enrollmentId: enrollment.id,
        lessonId,
        isCompleted: false,
        lastVisitedAt: now,
      },
    }),
    prisma.enrollment.update({
      where: { id: enrollment.id },
      data: { lastAccessedLessonId: lessonId },
    }),
  ]);

  return progress;
}

export async function completeLesson(userId: string, lessonId: string) {
  const { enrollment } = await resolveActiveStudentEnrollmentForLesson(
    userId,
    lessonId
  );

  const existing = await prisma.lessonProgress.findUnique({
    where: {
      enrollmentId_lessonId: {
        enrollmentId: enrollment.id,
        lessonId,
      },
    },
  });

  const now = new Date();
  const isFirstCompletion = !existing?.isCompleted;

  const progress = await prisma.$transaction(async (tx) => {
    const updatedProgress = await tx.lessonProgress.upsert({
      where: {
        enrollmentId_lessonId: {
          enrollmentId: enrollment.id,
          lessonId,
        },
      },
      update: {
        isCompleted: true,
        completedAt: existing?.completedAt ?? now,
        lastVisitedAt: now,
      },
      create: {
        enrollmentId: enrollment.id,
        lessonId,
        isCompleted: true,
        completedAt: now,
        lastVisitedAt: now,
      },
    });

    await tx.enrollment.update({
      where: { id: enrollment.id },
      data: { lastAccessedLessonId: lessonId },
    });

    if (isFirstCompletion) {
      const profile = await tx.gamificationProfile.upsert({
        where: { enrollmentId: enrollment.id },
        update: {
          currentXP: { increment: 10 },
          lastActiveDate: now,
        },
        create: {
          enrollmentId: enrollment.id,
          currentXP: 10,
          currentStreakDays: 1,
          lastActiveDate: now,
        },
      });

      await tx.xpTransaction.create({
        data: {
          profileId: profile.id,
          amount: 10,
          reason: `Completed lesson ${lessonId}`,
        },
      });
    }

    return updatedProgress;
  });

  const summary = await computeEnrollmentProgressData(enrollment.id);
  return {
    progress,
    xpAwarded: isFirstCompletion ? 10 : 0,
    summary,
  };
}

export async function computeEnrollmentProgressData(enrollmentId: string) {
  const enrollment = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    include: {
      batch: {
        include: {
          bootcamp: {
            include: {
              courses: {
                orderBy: { sortOrder: "asc" },
                include: {
                  modules: {
                    orderBy: { sortOrder: "asc" },
                    include: {
                      lessons: {
                        orderBy: { sortOrder: "asc" },
                      },
                    },
                  },
                  assignments: true,
                  quizzes: true,
                },
              },
              projects: {
                include: {
                  milestones: true,
                },
              },
            },
          },
          classSchedules: true,
        },
      },
      lessonProgress: true,
      submissions: {
        include: { assignment: { select: { maxScore: true } } },
      },
      quizAttempts: true,
      attendances: true,
      projectSubmissions: true,
    },
  });

  if (!enrollment) {
    throw new NotFoundError("Enrollment not found");
  }

  const completedLessonIds = new Set(
    enrollment.lessonProgress.filter((lp) => lp.isCompleted).map((lp) => lp.lessonId)
  );

  const courses = enrollment.batch.bootcamp.courses;
  const allLessons = courses.flatMap((c) => c.modules.flatMap((m) => m.lessons));
  const mandatoryLessons = allLessons.filter((l) => l.isMandatory);

  const courseBreakdowns = courses.map((course) => {
    const lessons = course.modules.flatMap((m) => m.lessons);
    const completed = lessons.filter((l) => completedLessonIds.has(l.id)).length;
    const total = lessons.length;
    return {
      courseId: course.id,
      title: course.title,
      completedLessons: completed,
      totalLessons: total,
      percentage: total > 0 ? Math.round((completed / total) * 100) : 100,
    };
  });

  const passedQuizIds = new Set(
    enrollment.quizAttempts.filter((qa) => qa.passed).map((qa) => qa.quizId)
  );

  const now = new Date();
  const conductedClasses = enrollment.batch.classSchedules.filter(
    (cs) => cs.isCompleted || cs.scheduledStart <= now
  ).length;

  const totalMilestones = enrollment.batch.bootcamp.projects.reduce(
    (sum, p) => sum + p.milestones.length,
    0
  );
  const approvedMilestones = enrollment.projectSubmissions.filter(
    (ps) => ps.status === MilestoneStatus.APPROVED
  ).length;

  const metrics = calculateProgressMetrics({
    completedLessons: allLessons.filter((l) => completedLessonIds.has(l.id)).length,
    totalLessons: allLessons.length,
    completedMandatoryLessons: mandatoryLessons.filter((l) =>
      completedLessonIds.has(l.id)
    ).length,
    totalMandatoryLessons: mandatoryLessons.length,
    totalAssignments: courses.flatMap((c) => c.assignments).length,
    submissions: enrollment.submissions.map((s) => ({
      score: s.score,
      maxScore: s.assignment.maxScore,
    })),
    passedQuizIdsCount: passedQuizIds.size,
    totalQuizzes: courses.flatMap((c) => c.quizzes).length,
    conductedClasses,
    attendances: enrollment.attendances,
    totalMilestones,
    approvedMilestones,
  });

  const completion = evaluateBootcampCompletion(metrics, {
    minAttendancePct: enrollment.batch.bootcamp.minAttendancePct,
    minAssignmentAvgPct: enrollment.batch.bootcamp.minAssignmentAvgPct,
    requireCapstone: enrollment.batch.bootcamp.requireCapstone,
  });

  return {
    enrollmentId: enrollment.id,
    batchId: enrollment.batchId,
    bootcampTitle: enrollment.batch.bootcamp.title,
    metrics,
    completion,
    courseBreakdowns,
    completedLessonIds: Array.from(completedLessonIds),
    lastAccessedLessonId: enrollment.lastAccessedLessonId,
  };
}

export async function getEnrollmentProgress(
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
  return computeEnrollmentProgressData(enrollmentId);
}

export async function getContinueLearningInfo(
  actor: AuthenticatedUser,
  enrollmentId: string
) {
  const enrollment = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    include: {
      batch: {
        include: {
          bootcamp: {
            include: {
              courses: {
                orderBy: { sortOrder: "asc" },
                include: {
                  modules: {
                    orderBy: { sortOrder: "asc" },
                    include: {
                      lessons: {
                        orderBy: { sortOrder: "asc" },
                        select: {
                          id: true,
                          moduleId: true,
                          title: true,
                          durationMins: true,
                          sortOrder: true,
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      lessonProgress: true,
    },
  });

  if (!enrollment) {
    throw new NotFoundError("Enrollment not found");
  }

  await assertEnrollmentReadAccess(actor, enrollment);

  const completedIds = new Set(
    enrollment.lessonProgress.filter((lp) => lp.isCompleted).map((lp) => lp.lessonId)
  );

  const orderedLessons = enrollment.batch.bootcamp.courses.flatMap((c) =>
    c.modules.flatMap((m) =>
      m.lessons.map((l) => ({
        ...l,
        courseId: c.id,
        courseTitle: c.title,
        moduleTitle: m.title,
        isCompleted: completedIds.has(l.id),
      }))
    )
  );

  const lastAccessedLesson = enrollment.lastAccessedLessonId
    ? orderedLessons.find((l) => l.id === enrollment.lastAccessedLessonId) ?? null
    : null;

  const nextLesson =
    orderedLessons.find((l) => !l.isCompleted) ?? orderedLessons[0] ?? null;

  return {
    enrollmentId: enrollment.id,
    lastAccessedLesson,
    nextLesson,
    totalLessons: orderedLessons.length,
    completedLessons: orderedLessons.filter((l) => l.isCompleted).length,
  };
}

export async function getBatchStudentsProgress(
  actor: AuthenticatedUser,
  batchId: string
) {
  if (!hasAdminAccess(actor.roles)) {
    if (!actor.roles.includes(RoleType.TRAINER)) {
      throw new ForbiddenError("Insufficient permissions.");
    }
    const assigned = await prisma.trainerAssignment.findUnique({
      where: { userId_batchId: { userId: actor.id, batchId } },
    });
    if (!assigned) {
      throw new ForbiddenError("Trainers can only view progress for assigned batches.");
    }
  }

  const enrollments = await prisma.enrollment.findMany({
    where: { batchId },
    include: {
      user: { select: { id: true, name: true, email: true, avatarUrl: true } },
    },
    orderBy: { enrolledAt: "asc" },
  });

  const progressReports = await Promise.all(
    enrollments.map(async (enr) => {
      const data = await computeEnrollmentProgressData(enr.id);
      return {
        enrollmentId: enr.id,
        student: enr.user,
        status: enr.status,
        metrics: data.metrics,
        isEligibleForCompletion: data.completion.isEligibleForCompletion,
      };
    })
  );

  return progressReports;
}
