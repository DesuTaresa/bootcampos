import { EnrollmentStatus, RoleType } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { recordAuditLog } from "../../lib/audit";
import { awardEnrollmentXpOnce } from "../../lib/xp";
import { AuthenticatedUser } from "../../middleware/auth.middleware";
import { hasAdminAccess } from "../users/users.service";
import {
  assertBootcampReadAccess,
  assertBootcampWriteAccess,
} from "../curriculum/curriculum.service";
import { ForbiddenError, NotFoundError } from "../../lib/errors";
import { CreateQuizInput, SubmitQuizAttemptInput } from "./assessments.schema";

export interface QuizQuestionForGrading {
  id: string;
  points: number;
  explanation: string | null;
  options: Array<{ id: string; isCorrect: boolean }>;
}

export function gradeQuizQuestions(
  questions: QuizQuestionForGrading[],
  answers: Array<{ questionId: string; selectedOptionId: string }>,
  passScore: number
) {
  const answerMap = new Map(
    answers.map((a) => [a.questionId, a.selectedOptionId])
  );

  let totalPoints = 0;
  let earnedPoints = 0;

  const breakdown = questions.map((q) => {
    totalPoints += q.points;
    const selectedOptionId = answerMap.get(q.id) ?? null;
    const correctOption = q.options.find((o) => o.isCorrect);
    const isCorrect =
      Boolean(selectedOptionId) && selectedOptionId === correctOption?.id;

    if (isCorrect) {
      earnedPoints += q.points;
    }

    return {
      questionId: q.id,
      selectedOptionId,
      correctOptionId: correctOption?.id ?? null,
      isCorrect,
      pointsEarned: isCorrect ? q.points : 0,
      explanation: q.explanation,
    };
  });

  const percentageScore =
    totalPoints > 0 ? Math.round((earnedPoints / totalPoints) * 100) : 100;
  const passed = percentageScore >= passScore;

  return {
    earnedPoints,
    totalPoints,
    percentageScore,
    passed,
    breakdown,
  };
}

export async function listQuizzesByCourse(
  actor: AuthenticatedUser,
  courseId: string
) {
  const course = await prisma.course.findUnique({
    where: { id: courseId },
    select: { id: true, bootcampId: true },
  });
  if (!course) {
    throw new NotFoundError("Course not found");
  }

  await assertBootcampReadAccess(actor, course.bootcampId);

  const canManage =
    hasAdminAccess(actor.roles) || actor.roles.includes(RoleType.TRAINER);

  return prisma.quiz.findMany({
    where: {
      courseId,
      ...(!canManage ? { isPublished: true } : {}),
    },
    orderBy: { createdAt: "asc" },
    include: {
      _count: { select: { questions: true, attempts: true } },
    },
  });
}

export async function getQuizById(actor: AuthenticatedUser, quizId: string) {
  const quiz = await prisma.quiz.findUnique({
    where: { id: quizId },
    include: {
      course: { select: { bootcampId: true } },
      questions: {
        orderBy: { sortOrder: "asc" },
        include: { options: true },
      },
    },
  });

  if (!quiz) {
    throw new NotFoundError("Quiz not found");
  }

  await assertBootcampReadAccess(actor, quiz.course.bootcampId);

  const canViewKeys =
    hasAdminAccess(actor.roles) || actor.roles.includes(RoleType.TRAINER);

  if (!quiz.isPublished && !canViewKeys) {
    throw new NotFoundError("Quiz not found");
  }

  return {
    id: quiz.id,
    courseId: quiz.courseId,
    title: quiz.title,
    description: quiz.description,
    timeLimitMins: quiz.timeLimitMins,
    passScore: quiz.passScore,
    isPublished: quiz.isPublished,
    questions: quiz.questions.map((q) => ({
      id: q.id,
      prompt: q.prompt,
      points: q.points,
      sortOrder: q.sortOrder,
      ...(canViewKeys ? { explanation: q.explanation } : {}),
      options: q.options.map((o) => ({
        id: o.id,
        text: o.text,
        ...(canViewKeys ? { isCorrect: o.isCorrect } : {}),
      })),
    })),
  };
}

export async function createQuiz(
  actor: AuthenticatedUser,
  input: CreateQuizInput,
  ipAddress?: string
) {
  const course = await prisma.course.findUnique({
    where: { id: input.courseId },
    select: { id: true, bootcampId: true },
  });
  if (!course) {
    throw new NotFoundError("Course not found");
  }

  await assertBootcampWriteAccess(actor, course.bootcampId);

  const quiz = await prisma.quiz.create({
    data: {
      courseId: input.courseId,
      title: input.title,
      description: input.description ?? null,
      timeLimitMins: input.timeLimitMins,
      passScore: input.passScore,
      isPublished: input.isPublished,
      questions: {
        create: input.questions.map((q, idx) => ({
          prompt: q.prompt,
          explanation: q.explanation ?? null,
          points: q.points,
          sortOrder: q.sortOrder ?? idx,
          options: {
            create: q.options.map((o) => ({
              text: o.text,
              isCorrect: o.isCorrect,
            })),
          },
        })),
      },
    },
    include: {
      questions: { include: { options: true } },
    },
  });

  await recordAuditLog({
    userId: actor.id,
    action: "QUIZ_CREATED",
    entity: "Quiz",
    entityId: quiz.id,
    metadata: { courseId: input.courseId, questionCount: input.questions.length },
    ipAddress,
  });

  return quiz;
}

export async function submitQuizAttempt(
  actor: AuthenticatedUser,
  quizId: string,
  input: SubmitQuizAttemptInput,
  ipAddress?: string
) {
  const quiz = await prisma.quiz.findUnique({
    where: { id: quizId },
    include: {
      course: { select: { bootcampId: true } },
      questions: { include: { options: true } },
    },
  });

  if (!quiz || !quiz.isPublished) {
    throw new NotFoundError("Published quiz not found");
  }

  const enrollment = await prisma.enrollment.findFirst({
    where: {
      userId: actor.id,
      status: EnrollmentStatus.ACTIVE,
      batch: { bootcampId: quiz.course.bootcampId },
    },
  });

  if (!enrollment) {
    throw new ForbiddenError("Active enrollment in this course's bootcamp is required.");
  }

  const graded = gradeQuizQuestions(
    quiz.questions,
    input.answers,
    quiz.passScore
  );

  const now = new Date();

  const result = await prisma.$transaction(async (tx) => {
    const attempt = await tx.quizAttempt.create({
      data: {
        quizId,
        enrollmentId: enrollment.id,
        score: graded.percentageScore,
        passed: graded.passed,
        answersJson: JSON.stringify(input.answers),
        startedAt: input.startedAt ?? now,
        completedAt: now,
      },
    });

    let xpAwarded = 0;
    if (graded.passed) {
      xpAwarded = await awardEnrollmentXpOnce(tx, {
        enrollmentId: enrollment.id,
        amount: 50,
        reasonKey: `Passed quiz ${quizId}`,
        description: quiz.title,
      });
    }

    await tx.notification.create({
      data: {
        userId: actor.id,
        type: "QUIZ_COMPLETED",
        title: graded.passed ? "Quiz Passed" : "Quiz Completed",
        message: `${quiz.title}: scored ${graded.percentageScore}% (${
          graded.passed ? "PASSED" : "Try again"
        }).`,
        linkUrl: "/student/grades",
      },
    });

    return { attempt, xpAwarded };
  });

  await recordAuditLog({
    userId: actor.id,
    action: "QUIZ_ATTEMPT_SUBMITTED",
    entity: "QuizAttempt",
    entityId: result.attempt.id,
    metadata: { quizId, score: graded.percentageScore, passed: graded.passed },
    ipAddress,
  });

  return {
    attempt: result.attempt,
    xpAwarded: result.xpAwarded,
    earnedPoints: graded.earnedPoints,
    totalPoints: graded.totalPoints,
    breakdown: graded.breakdown,
  };
}

export async function listQuizAttempts(actor: AuthenticatedUser, quizId: string) {
  const quiz = await prisma.quiz.findUnique({
    where: { id: quizId },
    include: { course: { select: { bootcampId: true } } },
  });
  if (!quiz) {
    throw new NotFoundError("Quiz not found");
  }

  const isAdmin = hasAdminAccess(actor.roles);
  const isTrainer = actor.roles.includes(RoleType.TRAINER);

  if (!isAdmin && !isTrainer) {
    return prisma.quizAttempt.findMany({
      where: { quizId, enrollment: { userId: actor.id } },
      orderBy: { completedAt: "desc" },
    });
  }

  if (!isAdmin) {
    await assertBootcampWriteAccess(actor, quiz.course.bootcampId);
  }

  return prisma.quizAttempt.findMany({
    where: {
      quizId,
      ...(!isAdmin
        ? {
            enrollment: {
              batch: { trainerAssignments: { some: { userId: actor.id } } },
            },
          }
        : {}),
    },
    orderBy: { completedAt: "desc" },
    include: {
      enrollment: {
        include: {
          user: { select: { id: true, name: true, email: true } },
          batch: { select: { id: true, name: true, code: true } },
        },
      },
    },
  });
}
