import { EnrollmentStatus, Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { recordAuditLog } from "../../lib/audit";
import { AuthenticatedUser } from "../../middleware/auth.middleware";
import { hasAdminAccess } from "../users/users.service";
import { assertBatchTrainerOrAdminAccess } from "../attendance/classes.service";
import { ForbiddenError, NotFoundError } from "../../lib/errors";
import {
  CreateAnnouncementInput,
  ListAnnouncementsQuery,
  UpdateAnnouncementInput,
} from "./communication.schema";

export async function listAnnouncements(
  actor: AuthenticatedUser,
  query: ListAnnouncementsQuery
) {
  const { batchId, page, limit } = query;
  const isAdmin = hasAdminAccess(actor.roles);

  const scopeFilter: Prisma.AnnouncementWhereInput = isAdmin
    ? {}
    : {
        OR: [
          { batchId: null },
          { batch: { trainerAssignments: { some: { userId: actor.id } } } },
          {
            batch: {
              enrollments: {
                some: {
                  userId: actor.id,
                  status: { in: [EnrollmentStatus.ACTIVE, EnrollmentStatus.COMPLETED] },
                },
              },
            },
          },
        ],
      };

  const where: Prisma.AnnouncementWhereInput = {
    ...scopeFilter,
    ...(batchId ? { batchId } : {}),
  };

  const [total, items] = await prisma.$transaction([
    prisma.announcement.count({ where }),
    prisma.announcement.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
      include: {
        author: { select: { id: true, name: true, avatarUrl: true } },
        batch: { select: { id: true, name: true, code: true } },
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

export async function createAnnouncement(
  actor: AuthenticatedUser,
  input: CreateAnnouncementInput,
  ipAddress?: string
) {
  const isAdmin = hasAdminAccess(actor.roles);

  if (!input.batchId && !isAdmin) {
    throw new ForbiddenError(
      "Trainers can only publish batch-specific announcements."
    );
  }

  let recipientUserIds: string[] = [];

  if (input.batchId) {
    await assertBatchTrainerOrAdminAccess(actor, input.batchId);
    const batch = await prisma.batch.findUnique({
      where: { id: input.batchId },
      include: {
        enrollments: {
          where: { status: EnrollmentStatus.ACTIVE },
          select: { userId: true },
        },
      },
    });
    if (!batch) {
      throw new NotFoundError("Batch not found");
    }
    recipientUserIds = batch.enrollments.map((e) => e.userId);
  } else {
    const activeUsers = await prisma.user.findMany({
      where: { isActive: true },
      select: { id: true },
    });
    recipientUserIds = activeUsers
      .map((u) => u.id)
      .filter((id) => id !== actor.id);
  }

  const announcement = await prisma.$transaction(async (tx) => {
    const created = await tx.announcement.create({
      data: {
        authorId: actor.id,
        batchId: input.batchId ?? null,
        title: input.title,
        content: input.content,
        isPinned: input.isPinned,
      },
      include: {
        author: { select: { id: true, name: true } },
        batch: { select: { id: true, name: true, code: true } },
      },
    });

    if (recipientUserIds.length > 0) {
      await tx.notification.createMany({
        data: recipientUserIds.map((uid) => ({
          userId: uid,
          type: "ANNOUNCEMENT",
          title: input.title,
          message: input.content.slice(0, 300),
          linkUrl: "/announcements",
        })),
      });
    }

    return created;
  });

  await recordAuditLog({
    userId: actor.id,
    action: "ANNOUNCEMENT_CREATED",
    entity: "Announcement",
    entityId: announcement.id,
    metadata: { batchId: input.batchId ?? "GLOBAL", isPinned: input.isPinned },
    ipAddress,
  });

  return announcement;
}

export async function updateAnnouncement(
  actor: AuthenticatedUser,
  announcementId: string,
  input: UpdateAnnouncementInput,
  ipAddress?: string
) {
  const existing = await prisma.announcement.findUnique({
    where: { id: announcementId },
  });
  if (!existing) {
    throw new NotFoundError("Announcement not found");
  }

  if (!hasAdminAccess(actor.roles) && existing.authorId !== actor.id) {
    throw new ForbiddenError("You can only edit your own announcements.");
  }

  const updated = await prisma.announcement.update({
    where: { id: announcementId },
    data: input,
  });

  await recordAuditLog({
    userId: actor.id,
    action: "ANNOUNCEMENT_UPDATED",
    entity: "Announcement",
    entityId: announcementId,
    ipAddress,
  });

  return updated;
}

export async function deleteAnnouncement(
  actor: AuthenticatedUser,
  announcementId: string,
  ipAddress?: string
) {
  const existing = await prisma.announcement.findUnique({
    where: { id: announcementId },
  });
  if (!existing) {
    throw new NotFoundError("Announcement not found");
  }

  if (!hasAdminAccess(actor.roles) && existing.authorId !== actor.id) {
    throw new ForbiddenError("You can only delete your own announcements.");
  }

  await prisma.announcement.delete({ where: { id: announcementId } });

  await recordAuditLog({
    userId: actor.id,
    action: "ANNOUNCEMENT_DELETED",
    entity: "Announcement",
    entityId: announcementId,
    ipAddress,
  });
}
