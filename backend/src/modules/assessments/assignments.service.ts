import { EnrollmentStatus, RoleType, SubmissionStatus } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { recordAuditLog } from "../../lib/audit";
import { awardEnrollmentXpOnce } from "../../lib/xp";
import { AuthenticatedUser } from "../../middleware/auth.middleware";
import { hasAdminAccess } from "../users/users.service";
import {
  assertBootcampReadAccess,
  assertBootcampWriteAccess,
} from "../curriculum/curriculum.service";
import { assertBatchTrainerOrAdminAccess } from "../attendance/classes.service";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../../lib/errors";
import {
  CreateAssignmentInput,
  GradeSubmissionInput,
  SubmitAssignmentInput,
  UpdateAssignmentInput,
} from "./assessments.schema";

export function assertScoreWithinMaxScore(score: number, maxScore: number): void {
  if (score < 0 || score > maxScore) {
    throw new ValidationError(
      `Score must be between 0 and ${maxScore}.`
    );
  }
}

export async function listAssignmentsByCourse(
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

  return prisma.assignment.findMany({
    where: { courseId },
    orderBy: { dueDate: "asc" },
    include: {
      _count: { select: { submissions: true } },
    },
  });
}

export async function createAssignment(
  actor: AuthenticatedUser,
  input: CreateAssignmentInput,
  ipAddress?: string
) {
  const course = await prisma.course.findUnique({
    where: { id: input.courseId },
    select: { id: true, bootcampId: true, title: true },
  });
  if (!course) {
    throw new NotFoundError("Course not found");
  }

  await assertBootcampWriteAccess(actor, course.bootcampId);

  const assignment = await prisma.assignment.create({
    data: input,
  });

  await recordAuditLog({
    userId: actor.id,
    action: "ASSIGNMENT_CREATED",
    entity: "Assignment",
    entityId: assignment.id,
    metadata: { courseId: input.courseId, title: assignment.title },
    ipAddress,
  });

  return assignment;
}

export async function updateAssignment(
  actor: AuthenticatedUser,
  assignmentId: string,
  input: UpdateAssignmentInput,
  ipAddress?: string
) {
  const existing = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    include: { course: { select: { bootcampId: true } } },
  });
  if (!existing) {
    throw new NotFoundError("Assignment not found");
  }

  await assertBootcampWriteAccess(actor, existing.course.bootcampId);

  const updated = await prisma.assignment.update({
    where: { id: assignmentId },
    data: input,
  });

  await recordAuditLog({
    userId: actor.id,
    action: "ASSIGNMENT_UPDATED",
    entity: "Assignment",
    entityId: assignmentId,
    ipAddress,
  });

  return updated;
}

export async function listAssignmentSubmissions(
  actor: AuthenticatedUser,
  assignmentId: string
) {
  const assignment = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    include: { course: { select: { bootcampId: true } } },
  });
  if (!assignment) {
    throw new NotFoundError("Assignment not found");
  }

  const isAdmin = hasAdminAccess(actor.roles);
  if (!isAdmin) {
    await assertBootcampWriteAccess(actor, assignment.course.bootcampId);
  }

  return prisma.submission.findMany({
    where: {
      assignmentId,
      ...(!isAdmin
        ? {
            enrollment: {
              batch: {
                trainerAssignments: { some: { userId: actor.id } },
              },
            },
          }
        : {}),
    },
    orderBy: { submittedAt: "desc" },
    include: {
      enrollment: {
        include: {
          user: { select: { id: true, name: true, email: true, avatarUrl: true } },
          batch: { select: { id: true, name: true, code: true } },
        },
      },
      gradedBy: { select: { id: true, name: true } },
    },
  });
}

export async function submitAssignment(
  actor: AuthenticatedUser,
  assignmentId: string,
  input: SubmitAssignmentInput,
  ipAddress?: string
) {
  const assignment = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    include: { course: { select: { bootcampId: true } } },
  });
  if (!assignment) {
    throw new NotFoundError("Assignment not found");
  }

  const enrollment = await prisma.enrollment.findFirst({
    where: {
      userId: actor.id,
      status: EnrollmentStatus.ACTIVE,
      batch: { bootcampId: assignment.course.bootcampId },
    },
  });
  if (!enrollment) {
    throw new ForbiddenError("Active enrollment in this course's bootcamp is required.");
  }

  const existing = await prisma.submission.findFirst({
    where: { assignmentId, enrollmentId: enrollment.id },
    orderBy: { submittedAt: "desc" },
  });

  if (
    existing &&
    !assignment.allowResubmission &&
    existing.status !== SubmissionStatus.RESUBMISSION_REQUESTED
  ) {
    throw new ConflictError("Resubmission is not permitted for this assignment.");
  }

  const now = new Date();
  const result = await prisma.$transaction(async (tx) => {
    const submission = existing
      ? await tx.submission.update({
          where: { id: existing.id },
          data: {
            githubRepo: input.githubRepo ?? null,
            liveDemoUrl: input.liveDemoUrl ?? null,
            fileUrl: input.fileUrl ?? null,
            studentNotes: input.studentNotes ?? null,
            status: SubmissionStatus.PENDING,
            score: null,
            feedback: null,
            gradedById: null,
            gradedAt: null,
            submittedAt: now,
          },
        })
      : await tx.submission.create({
          data: {
            assignmentId,
            enrollmentId: enrollment.id,
            githubRepo: input.githubRepo ?? null,
            liveDemoUrl: input.liveDemoUrl ?? null,
            fileUrl: input.fileUrl ?? null,
            studentNotes: input.studentNotes ?? null,
            status: SubmissionStatus.PENDING,
            submittedAt: now,
          },
        });

    const xpAwarded = await awardEnrollmentXpOnce(tx, {
      enrollmentId: enrollment.id,
      amount: 50,
      reasonKey: `Submitted assignment ${assignmentId}`,
      description: assignment.title,
    });

    return { submission, xpAwarded };
  });

  await recordAuditLog({
    userId: actor.id,
    action: existing ? "ASSIGNMENT_RESUBMITTED" : "ASSIGNMENT_SUBMITTED",
    entity: "Submission",
    entityId: result.submission.id,
    ipAddress,
  });

  return result;
}

export async function listMySubmissions(actor: AuthenticatedUser) {
  return prisma.submission.findMany({
    where: {
      enrollment: { userId: actor.id },
    },
    orderBy: { submittedAt: "desc" },
    include: {
      assignment: {
        select: {
          id: true,
          title: true,
          maxScore: true,
          dueDate: true,
          courseId: true,
        },
      },
      gradedBy: { select: { id: true, name: true } },
    },
  });
}

export async function gradeSubmission(
  actor: AuthenticatedUser,
  submissionId: string,
  input: GradeSubmissionInput,
  ipAddress?: string
) {
  const existing = await prisma.submission.findUnique({
    where: { id: submissionId },
    include: {
      assignment: true,
      enrollment: { select: { id: true, userId: true, batchId: true } },
    },
  });

  if (!existing) {
    throw new NotFoundError("Submission not found");
  }

  // Business Rule 8: Trainers can only grade submissions for students in their assigned batches
  await assertBatchTrainerOrAdminAccess(actor, existing.enrollment.batchId);
  assertScoreWithinMaxScore(input.score, existing.assignment.maxScore);

  const now = new Date();
  const isHighScore =
    input.status === SubmissionStatus.GRADED &&
    input.score / existing.assignment.maxScore >= 0.9;

  const result = await prisma.$transaction(async (tx) => {
    const submission = await tx.submission.update({
      where: { id: submissionId },
      data: {
        score: input.score,
        feedback: input.feedback,
        status: input.status,
        gradedById: actor.id,
        gradedAt: now,
      },
      include: {
        assignment: { select: { id: true, title: true, maxScore: true } },
      },
    });

    let xpAwarded = 0;
    if (isHighScore) {
      xpAwarded = await awardEnrollmentXpOnce(tx, {
        enrollmentId: existing.enrollment.id,
        amount: 75,
        reasonKey: `High score on assignment ${existing.assignmentId}`,
        description: existing.assignment.title,
      });
    }

    await tx.notification.create({
      data: {
        userId: existing.enrollment.userId,
        type: "ASSIGNMENT_GRADED",
        title:
          input.status === SubmissionStatus.RESUBMISSION_REQUESTED
            ? "Resubmission Requested"
            : "Assignment Graded",
        message: `${existing.assignment.title}: scored ${input.score}/${existing.assignment.maxScore}.`,
        linkUrl: "/student/grades",
      },
    });

    return { submission, xpAwarded };
  });

  await recordAuditLog({
    userId: actor.id,
    action: "SUBMISSION_GRADED",
    entity: "Submission",
    entityId: submissionId,
    metadata: { score: input.score, status: input.status },
    ipAddress,
  });

  return result;
}
