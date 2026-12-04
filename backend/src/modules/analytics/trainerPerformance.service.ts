import { EnrollmentStatus, RoleType, SubmissionStatus } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { recordAuditLog } from "../../lib/audit";
import { AuthenticatedUser } from "../../middleware/auth.middleware";
import { hasAdminAccess } from "../users/users.service";
import { ForbiddenError, NotFoundError } from "../../lib/errors";
import {
  SubmitTrainerFeedbackInput,
  TrainerPerformanceQuery,
} from "./analytics.schema";

export interface TrainerMetricsRawInput {
  assignedCoursesCount: number;
  assignedBatchesCount: number;
  studentsTrainedCount: number;
  completedEnrollmentsCount: number;
  scheduledClassesCount: number;
  completedClassesCount: number;
  conductedWithAttendanceCount: number;
  gradedSubmissions: Array<{
    score: number;
    maxScore: number;
    submittedAt: Date;
    gradedAt: Date;
  }>;
  pendingGradingCount: number;
  learningMaterialCount: number;
  ratingAverage: number;
  ratingCount: number;
}

export interface TrainerPerformanceMetrics {
  assignedCoursesCount: number;
  assignedBatchesCount: number;
  studentsTrainedCount: number;
  scheduledClassesCount: number;
  completedClassesCount: number;
  scheduleAdherencePct: number;
  attendanceRecordingConsistencyPct: number;
  courseCompletionRatePct: number;
  gradedSubmissionsCount: number;
  pendingGradingCount: number;
  avgGradingTurnaroundHours: number;
  avgStudentScorePct: number;
  learningMaterialCount: number;
  ratingAverage: number;
  ratingCount: number;
}

export function computeTrainerPerformanceMetrics(
  input: TrainerMetricsRawInput
): TrainerPerformanceMetrics {
  const scheduleAdherencePct =
    input.scheduledClassesCount > 0
      ? Math.round(
          (input.completedClassesCount / input.scheduledClassesCount) * 100
        )
      : 100;

  const attendanceRecordingConsistencyPct =
    input.completedClassesCount > 0
      ? Math.round(
          (input.conductedWithAttendanceCount / input.completedClassesCount) * 100
        )
      : 100;

  const courseCompletionRatePct =
    input.studentsTrainedCount > 0
      ? Math.round(
          (input.completedEnrollmentsCount / input.studentsTrainedCount) * 100
        )
      : 0;

  const gradedCount = input.gradedSubmissions.length;

  const avgGradingTurnaroundHours =
    gradedCount > 0
      ? Number(
          (
            input.gradedSubmissions.reduce((sum, s) => {
              const diffHours = Math.max(
                0,
                (s.gradedAt.getTime() - s.submittedAt.getTime()) / (60 * 60 * 1000)
              );
              return sum + diffHours;
            }, 0) / gradedCount
          ).toFixed(1)
        )
      : 0;

  const avgStudentScorePct =
    gradedCount > 0
      ? Math.round(
          input.gradedSubmissions.reduce(
            (sum, s) =>
              sum + (s.maxScore > 0 ? (s.score / s.maxScore) * 100 : 0),
            0
          ) / gradedCount
        )
      : 0;

  return {
    assignedCoursesCount: input.assignedCoursesCount,
    assignedBatchesCount: input.assignedBatchesCount,
    studentsTrainedCount: input.studentsTrainedCount,
    scheduledClassesCount: input.scheduledClassesCount,
    completedClassesCount: input.completedClassesCount,
    scheduleAdherencePct,
    attendanceRecordingConsistencyPct,
    courseCompletionRatePct,
    gradedSubmissionsCount: gradedCount,
    pendingGradingCount: input.pendingGradingCount,
    avgGradingTurnaroundHours,
    avgStudentScorePct,
    learningMaterialCount: input.learningMaterialCount,
    ratingAverage: Number(input.ratingAverage.toFixed(2)),
    ratingCount: input.ratingCount,
  };
}

function isWithinRange(date: Date, start?: Date, end?: Date): boolean {
  if (start && date < start) return false;
  if (end && date > end) return false;
  return true;
}

async function collectTrainerMetricsForWindow(
  trainerId: string,
  startDate?: Date,
  endDate?: Date
) {
  const trainer = await prisma.user.findUnique({
    where: { id: trainerId },
    include: {
      trainerProfile: true,
      assignmentsTaught: {
        include: {
          batch: {
            include: {
              bootcamp: {
                include: {
                  courses: {
                    include: {
                      modules: {
                        include: {
                          lessons: { select: { id: true, createdAt: true } },
                        },
                      },
                    },
                  },
                },
              },
              enrollments: {
                select: {
                  id: true,
                  isCompleted: true,
                  status: true,
                  enrolledAt: true,
                },
              },
              classSchedules: {
                include: {
                  _count: { select: { attendances: true } },
                },
              },
            },
          },
        },
      },
      gradedSubmissions: {
        where: { status: SubmissionStatus.GRADED },
        include: {
          assignment: { select: { maxScore: true } },
        },
      },
    },
  });

  if (!trainer) {
    throw new NotFoundError("Trainer not found");
  }

  const assignedBatches = trainer.assignmentsTaught.map((ta) => ta.batch);
  const courseIds = new Set<string>();
  const lessonIds = new Set<string>();

  for (const batch of assignedBatches) {
    for (const course of batch.bootcamp.courses) {
      courseIds.add(course.id);
      for (const mod of course.modules) {
        for (const lesson of mod.lessons) {
          if (isWithinRange(lesson.createdAt, startDate, endDate)) {
            lessonIds.add(lesson.id);
          }
        }
      }
    }
  }

  const enrollments = assignedBatches.flatMap((b) =>
    b.enrollments.filter((e) => e.status !== EnrollmentStatus.DROPPED)
  );
  const batchIds = assignedBatches.map((b) => b.id);

  const schedulesInWindow = assignedBatches
    .flatMap((b) => b.classSchedules)
    .filter((cs) => isWithinRange(cs.scheduledStart, startDate, endDate));

  const now = new Date();
  const completedClasses = schedulesInWindow.filter(
    (cs) => cs.isCompleted || cs.scheduledEnd <= now
  );
  const conductedWithAttendance = completedClasses.filter(
    (cs) => cs._count.attendances > 0
  );

  const gradedInWindow = trainer.gradedSubmissions
    .filter(
      (s) =>
        s.score !== null &&
        s.gradedAt !== null &&
        isWithinRange(s.gradedAt, startDate, endDate)
    )
    .map((s) => ({
      score: s.score!,
      maxScore: s.assignment.maxScore,
      submittedAt: s.submittedAt,
      gradedAt: s.gradedAt!,
    }));

  const pendingGradingCount =
    batchIds.length > 0
      ? await prisma.submission.count({
          where: {
            status: SubmissionStatus.PENDING,
            enrollment: { batchId: { in: batchIds } },
          },
        })
      : 0;

  const metrics = computeTrainerPerformanceMetrics({
    assignedCoursesCount: courseIds.size,
    assignedBatchesCount: assignedBatches.length,
    studentsTrainedCount: enrollments.length,
    completedEnrollmentsCount: enrollments.filter((e) => e.isCompleted).length,
    scheduledClassesCount: schedulesInWindow.length,
    completedClassesCount: completedClasses.length,
    conductedWithAttendanceCount: conductedWithAttendance.length,
    gradedSubmissions: gradedInWindow,
    pendingGradingCount,
    learningMaterialCount: lessonIds.size,
    ratingAverage: trainer.trainerProfile?.ratingAverage ?? 5.0,
    ratingCount: trainer.trainerProfile?.ratingCount ?? 0,
  });

  return {
    trainer: {
      id: trainer.id,
      name: trainer.name,
      email: trainer.email,
      avatarUrl: trainer.avatarUrl,
      specialization: trainer.trainerProfile?.specialization ?? null,
    },
    metrics,
  };
}

export async function getTrainerPerformanceById(
  actor: AuthenticatedUser,
  trainerId: string,
  query: TrainerPerformanceQuery
) {
  if (!hasAdminAccess(actor.roles) && actor.id !== trainerId) {
    throw new ForbiddenError(
      "Trainers can only view their own performance metrics."
    );
  }

  const current = await collectTrainerMetricsForWindow(
    trainerId,
    query.startDate,
    query.endDate
  );

  let comparison = null;
  if (query.compareStartDate || query.compareEndDate) {
    const prev = await collectTrainerMetricsForWindow(
      trainerId,
      query.compareStartDate,
      query.compareEndDate
    );

    comparison = {
      metrics: prev.metrics,
      deltas: {
        completedClassesDelta:
          current.metrics.completedClassesCount - prev.metrics.completedClassesCount,
        scheduleAdherenceDeltaPct:
          current.metrics.scheduleAdherencePct - prev.metrics.scheduleAdherencePct,
        gradedSubmissionsDelta:
          current.metrics.gradedSubmissionsCount -
          prev.metrics.gradedSubmissionsCount,
        avgStudentScoreDeltaPct:
          current.metrics.avgStudentScorePct - prev.metrics.avgStudentScorePct,
      },
    };
  }

  return {
    ...current,
    period: {
      startDate: query.startDate ?? null,
      endDate: query.endDate ?? null,
    },
    ...(comparison ? { comparison } : {}),
  };
}

export async function listAllTrainersPerformance(
  actor: AuthenticatedUser,
  query: TrainerPerformanceQuery
) {
  const trainers = await prisma.user.findMany({
    where: {
      isActive: true,
      roles: { some: { role: { name: RoleType.TRAINER } } },
    },
    select: { id: true },
    orderBy: { name: "asc" },
  });

  const reports = await Promise.all(
    trainers.map((t) => getTrainerPerformanceById(actor, t.id, query))
  );

  return reports;
}

export async function submitTrainerFeedback(
  actor: AuthenticatedUser,
  trainerId: string,
  input: SubmitTrainerFeedbackInput,
  ipAddress?: string
) {
  const [assignment, enrollment] = await Promise.all([
    prisma.trainerAssignment.findUnique({
      where: { userId_batchId: { userId: trainerId, batchId: input.batchId } },
    }),
    prisma.enrollment.findUnique({
      where: { userId_batchId: { userId: actor.id, batchId: input.batchId } },
    }),
  ]);

  if (!assignment) {
    throw new NotFoundError("Trainer is not assigned to the specified batch.");
  }

  if (!enrollment) {
    throw new ForbiddenError(
      "Only students enrolled in this batch can rate the trainer."
    );
  }

  const feedback = await prisma.$transaction(async (tx) => {
    const saved = await tx.trainerFeedback.upsert({
      where: {
        trainerId_studentId_batchId: {
          trainerId,
          studentId: actor.id,
          batchId: input.batchId,
        },
      },
      update: {
        rating: input.rating,
        comment: input.comment ?? null,
      },
      create: {
        trainerId,
        studentId: actor.id,
        batchId: input.batchId,
        rating: input.rating,
        comment: input.comment ?? null,
      },
    });

    const stats = await tx.trainerFeedback.aggregate({
      where: { trainerId },
      _avg: { rating: true },
      _count: { rating: true },
    });

    await tx.trainerProfile.upsert({
      where: { userId: trainerId },
      update: {
        ratingAverage: stats._avg.rating ?? 5.0,
        ratingCount: stats._count.rating,
      },
      create: {
        userId: trainerId,
        ratingAverage: stats._avg.rating ?? 5.0,
        ratingCount: stats._count.rating,
      },
    });

    return saved;
  });

  await recordAuditLog({
    userId: actor.id,
    action: "TRAINER_FEEDBACK_SUBMITTED",
    entity: "TrainerFeedback",
    entityId: feedback.id,
    metadata: { trainerId, rating: input.rating },
    ipAddress,
  });

  return feedback;
}
