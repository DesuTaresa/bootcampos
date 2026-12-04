import { EnrollmentStatus, MilestoneStatus, RoleType } from "@prisma/client";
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
import { ForbiddenError, NotFoundError } from "../../lib/errors";
import {
  CreateProjectInput,
  ReviewMilestoneInput,
  SubmitMilestoneInput,
} from "./assessments.schema";

export async function listProjectsByBootcamp(
  actor: AuthenticatedUser,
  bootcampId: string
) {
  await assertBootcampReadAccess(actor, bootcampId);

  const isAdmin = hasAdminAccess(actor.roles);
  const isTrainer = actor.roles.includes(RoleType.TRAINER);

  const submissionWhere = isAdmin
    ? {}
    : isTrainer
    ? {
        enrollment: {
          batch: {
            trainerAssignments: { some: { userId: actor.id } },
          },
        },
      }
    : {
        enrollment: { userId: actor.id },
      };

  return prisma.project.findMany({
    where: { bootcampId },
    orderBy: { createdAt: "asc" },
    include: {
      milestones: {
        orderBy: { sortOrder: "asc" },
        include: {
          submissions: {
            where: submissionWhere,
            orderBy: { submittedAt: "desc" },
            include: {
              enrollment: {
                select: {
                  id: true,
                  batch: { select: { id: true, name: true, code: true } },
                  user: {
                    select: { id: true, name: true, email: true, avatarUrl: true },
                  },
                },
              },
            },
          },
        },
      },
    },
  });
}

export async function createProject(
  actor: AuthenticatedUser,
  input: CreateProjectInput,
  ipAddress?: string
) {
  const bootcamp = await prisma.bootcamp.findUnique({
    where: { id: input.bootcampId },
  });
  if (!bootcamp) {
    throw new NotFoundError("Bootcamp not found");
  }

  await assertBootcampWriteAccess(actor, input.bootcampId);

  const project = await prisma.project.create({
    data: {
      bootcampId: input.bootcampId,
      title: input.title,
      description: input.description,
      rubric: input.rubric ?? null,
      milestones: {
        create: input.milestones.map((m, idx) => ({
          title: m.title,
          description: m.description,
          sortOrder: m.sortOrder ?? idx,
          daysFromStart: m.daysFromStart,
        })),
      },
    },
    include: {
      milestones: { orderBy: { sortOrder: "asc" } },
    },
  });

  await recordAuditLog({
    userId: actor.id,
    action: "PROJECT_CREATED",
    entity: "Project",
    entityId: project.id,
    metadata: { bootcampId: input.bootcampId, title: project.title },
    ipAddress,
  });

  return project;
}

export async function submitProjectMilestone(
  actor: AuthenticatedUser,
  milestoneId: string,
  input: SubmitMilestoneInput,
  ipAddress?: string
) {
  const milestone = await prisma.projectMilestone.findUnique({
    where: { id: milestoneId },
    include: {
      project: { select: { bootcampId: true, title: true } },
    },
  });
  if (!milestone) {
    throw new NotFoundError("Project milestone not found");
  }

  const enrollment = await prisma.enrollment.findFirst({
    where: {
      userId: actor.id,
      status: EnrollmentStatus.ACTIVE,
      batch: { bootcampId: milestone.project.bootcampId },
    },
  });
  if (!enrollment) {
    throw new ForbiddenError("Active enrollment in this bootcamp is required.");
  }

  const submission = await prisma.projectSubmission.create({
    data: {
      milestoneId,
      enrollmentId: enrollment.id,
      repoUrl: input.repoUrl,
      prUrl: input.prUrl ?? null,
      demoUrl: input.demoUrl ?? null,
      status: MilestoneStatus.SUBMITTED,
    },
  });

  await recordAuditLog({
    userId: actor.id,
    action: "MILESTONE_SUBMITTED",
    entity: "ProjectSubmission",
    entityId: submission.id,
    metadata: { milestoneId, repoUrl: input.repoUrl },
    ipAddress,
  });

  return submission;
}

export async function reviewProjectMilestone(
  actor: AuthenticatedUser,
  submissionId: string,
  input: ReviewMilestoneInput,
  ipAddress?: string
) {
  const existing = await prisma.projectSubmission.findUnique({
    where: { id: submissionId },
    include: {
      milestone: true,
      enrollment: { select: { id: true, userId: true, batchId: true } },
    },
  });
  if (!existing) {
    throw new NotFoundError("Project milestone submission not found");
  }

  await assertBatchTrainerOrAdminAccess(actor, existing.enrollment.batchId);

  const now = new Date();
  const result = await prisma.$transaction(async (tx) => {
    const submission = await tx.projectSubmission.update({
      where: { id: submissionId },
      data: {
        status: input.status,
        reviewNotes: input.reviewNotes,
        reviewedById: actor.id,
        reviewedAt: now,
      },
    });

    let xpAwarded = 0;
    if (input.status === MilestoneStatus.APPROVED) {
      xpAwarded = await awardEnrollmentXpOnce(tx, {
        enrollmentId: existing.enrollment.id,
        amount: 100,
        reasonKey: `Approved milestone ${existing.milestoneId}`,
        description: existing.milestone.title,
      });
    }

    await tx.notification.create({
      data: {
        userId: existing.enrollment.userId,
        type: "MILESTONE_REVIEWED",
        title:
          input.status === MilestoneStatus.APPROVED
            ? "Project Milestone Approved!"
            : "Project Changes Requested",
        message: `${existing.milestone.title}: ${input.reviewNotes}`,
        linkUrl: "/student/projects",
      },
    });

    return { submission, xpAwarded };
  });

  await recordAuditLog({
    userId: actor.id,
    action: "MILESTONE_REVIEWED",
    entity: "ProjectSubmission",
    entityId: submissionId,
    metadata: { status: input.status },
    ipAddress,
  });

  return result;
}
