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
  createEnrollmentSchema,
  listEnrollmentsQuerySchema,
  ListEnrollmentsQuery,
  updateEnrollmentStatusSchema,
} from "./enrollments.schema";
import {
  createEnrollment,
  getEnrollmentById,
  listEnrollments,
  updateEnrollmentStatus,
} from "./enrollments.service";

const idParamSchema = z.object({
  id: z.string().uuid("Invalid enrollment ID format"),
});

export const enrollmentsRouter = Router();

enrollmentsRouter.use(requireAuth);

enrollmentsRouter.get(
  "/",
  validateQuery(listEnrollmentsQuerySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await listEnrollments(
        req.user!,
        req.query as unknown as ListEnrollmentsQuery
      );
      return res.status(200).json({
        success: true,
        data: { enrollments: result.items },
        meta: result.meta,
      });
    } catch (err) {
      return next(err);
    }
  }
);

enrollmentsRouter.post(
  "/",
  validateBody(createEnrollmentSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const enrollment = await createEnrollment(req.user!, req.body, req.ip);
      return res.status(201).json({
        success: true,
        message: "Enrollment created successfully.",
        data: { enrollment },
      });
    } catch (err) {
      return next(err);
    }
  }
);

enrollmentsRouter.get(
  "/:id",
  validateParams(idParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const enrollment = await getEnrollmentById(req.user!, req.params.id);
      return res.status(200).json({
        success: true,
        data: { enrollment },
      });
    } catch (err) {
      return next(err);
    }
  }
);

enrollmentsRouter.patch(
  "/:id/status",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN),
  validateParams(idParamSchema),
  validateBody(updateEnrollmentStatusSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const enrollment = await updateEnrollmentStatus(
        req.user!,
        req.params.id,
        req.body.status,
        req.ip
      );
      return res.status(200).json({
        success: true,
        message: "Enrollment status updated.",
        data: { enrollment },
      });
    } catch (err) {
      return next(err);
    }
  }
);
