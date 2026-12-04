import { NextFunction, Request, Response, Router } from "express";
import { RoleType } from "@prisma/client";
import { z } from "zod";
import { requireAuth, requireRole } from "../../middleware/auth.middleware";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../../middleware/validate.middleware";
import {
  dispatchNotificationSchema,
  listNotificationsQuerySchema,
  ListNotificationsQuery,
} from "./communication.schema";
import {
  dispatchNotifications,
  listUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "./notifications.service";

const idParamSchema = z.object({
  id: z.string().uuid("Invalid notification ID format"),
});

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

notificationsRouter.get(
  "/",
  validateQuery(listNotificationsQuerySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await listUserNotifications(
        req.user!.id,
        req.query as unknown as ListNotificationsQuery
      );
      return res.status(200).json({
        success: true,
        data: {
          notifications: result.items,
          unreadCount: result.unreadCount,
        },
        meta: result.meta,
      });
    } catch (err) {
      return next(err);
    }
  }
);

notificationsRouter.patch(
  "/:id/read",
  validateParams(idParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const notification = await markNotificationRead(
        req.user!.id,
        req.params.id
      );
      return res.status(200).json({
        success: true,
        data: { notification },
      });
    } catch (err) {
      return next(err);
    }
  }
);

notificationsRouter.post(
  "/read-all",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await markAllNotificationsRead(req.user!.id);
      return res.status(200).json({
        success: true,
        message: "All notifications marked as read.",
        data: result,
      });
    } catch (err) {
      return next(err);
    }
  }
);

notificationsRouter.post(
  "/dispatch",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN),
  validateBody(dispatchNotificationSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await dispatchNotifications(req.user!, req.body, req.ip);
      return res.status(201).json({
        success: true,
        message: `Dispatched ${result.sentCount} notification(s).`,
        data: result,
      });
    } catch (err) {
      return next(err);
    }
  }
);
