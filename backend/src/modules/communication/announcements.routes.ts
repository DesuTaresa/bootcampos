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
  createAnnouncementSchema,
  listAnnouncementsQuerySchema,
  ListAnnouncementsQuery,
  updateAnnouncementSchema,
} from "./communication.schema";
import {
  createAnnouncement,
  deleteAnnouncement,
  listAnnouncements,
  updateAnnouncement,
} from "./announcements.service";

const idParamSchema = z.object({
  id: z.string().uuid("Invalid announcement ID format"),
});

export const announcementsRouter = Router();
announcementsRouter.use(requireAuth);

announcementsRouter.get(
  "/",
  validateQuery(listAnnouncementsQuerySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await listAnnouncements(
        req.user!,
        req.query as unknown as ListAnnouncementsQuery
      );
      return res.status(200).json({
        success: true,
        data: { announcements: result.items },
        meta: result.meta,
      });
    } catch (err) {
      return next(err);
    }
  }
);

announcementsRouter.post(
  "/",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateBody(createAnnouncementSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const announcement = await createAnnouncement(req.user!, req.body, req.ip);
      return res.status(201).json({
        success: true,
        message: "Announcement published.",
        data: { announcement },
      });
    } catch (err) {
      return next(err);
    }
  }
);

announcementsRouter.patch(
  "/:id",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateParams(idParamSchema),
  validateBody(updateAnnouncementSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const announcement = await updateAnnouncement(
        req.user!,
        req.params.id,
        req.body,
        req.ip
      );
      return res.status(200).json({
        success: true,
        message: "Announcement updated.",
        data: { announcement },
      });
    } catch (err) {
      return next(err);
    }
  }
);

announcementsRouter.delete(
  "/:id",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateParams(idParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await deleteAnnouncement(req.user!, req.params.id, req.ip);
      return res.status(200).json({
        success: true,
        message: "Announcement deleted.",
      });
    } catch (err) {
      return next(err);
    }
  }
);
