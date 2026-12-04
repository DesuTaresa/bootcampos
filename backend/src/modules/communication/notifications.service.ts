import { EnrollmentStatus, Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { recordAuditLog } from "../../lib/audit";
import { AuthenticatedUser } from "../../middleware/auth.middleware";
import { ForbiddenError, NotFoundError } from "../../lib/errors";
import {
  DispatchNotificationInput,
  ListNotificationsQuery,
} from "./communication.schema";

export async function listUserNotifications(
  userId: string,
  query: ListNotificationsQuery
) {
  const { unreadOnly, page, limit } = query;

  const where: Prisma.NotificationWhereInput = {
    userId,
    ...(unreadOnly ? { isRead: false } : {}),
  };

  const [total, unreadCount, items] = await prisma.$transaction([
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId, isRead: false } }),
    prisma.notification.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return {
    items,
    unreadCount,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function markNotificationRead(
  userId: string,
  notificationId: string
) {
  const existing = await prisma.notification.findUnique({
    where: { id: notificationId },
  });

  if (!existing) {
    throw new NotFoundError("Notification not found");
  }

  if (existing.userId !== userId) {
    throw new ForbiddenError("You can only mark your own notifications as read.");
  }

  return prisma.notification.update({
    where: { id: notificationId },
    data: { isRead: true },
  });
}

export async function markAllNotificationsRead(userId: string) {
  const result = await prisma.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true },
  });
  return { updatedCount: result.count };
}

export async function dispatchNotifications(
  actor: AuthenticatedUser,
  input: DispatchNotificationInput,
  ipAddress?: string
) {
  let targetUserIds: string[] = input.userIds ?? [];

  if (input.batchId) {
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
    const batchUserIds = batch.enrollments.map((e) => e.userId);
    targetUserIds = Array.from(new Set([...targetUserIds, ...batchUserIds]));
  }

  if (targetUserIds.length === 0) {
    return { sentCount: 0 };
  }

  await prisma.notification.createMany({
    data: targetUserIds.map((uid) => ({
      userId: uid,
      type: input.type,
      title: input.title,
      message: input.message,
      linkUrl: input.linkUrl ?? null,
    })),
  });

  await recordAuditLog({
    userId: actor.id,
    action: "NOTIFICATIONS_DISPATCHED",
    entity: "Notification",
    entityId: input.batchId ?? "CUSTOM_LIST",
    metadata: { recipientCount: targetUserIds.length, type: input.type },
    ipAddress,
  });

  return { sentCount: targetUserIds.length };
}
