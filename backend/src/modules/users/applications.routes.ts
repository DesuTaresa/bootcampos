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
  listApplicationsQuerySchema,
  ListApplicationsQuery,
  updateApplicationStatusSchema,
} from "./users.schema";
import {
  listGuestApplications,
  updateGuestApplicationStatus,
} from "./users.service";

const idParamSchema = z.object({
  id: z.string().uuid("Invalid application ID format"),
});

export const applicationsRouter = Router();

applicationsRouter.use(requireAuth, requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN));

applicationsRouter.get(
  "/",
  validateQuery(listApplicationsQuerySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await listGuestApplications(
        req.query as unknown as ListApplicationsQuery
      );
      return res.status(200).json({
        success: true,
        data: { applications: result.items },
        meta: result.meta,
      });
    } catch (err) {
      return next(err);
    }
  }
);

applicationsRouter.patch(
  "/:id/status",
  validateParams(idParamSchema),
  validateBody(updateApplicationStatusSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const application = await updateGuestApplicationStatus(
        req.user!,
        req.params.id,
        req.body.status,
        req.ip
      );
      return res.status(200).json({
        success: true,
        message: "Application status updated.",
        data: { application },
      });
    } catch (err) {
      return next(err);
    }
  }
);
