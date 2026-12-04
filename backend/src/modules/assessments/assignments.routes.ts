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
  createAssignmentSchema,
  gradeSubmissionSchema,
  listByCourseQuerySchema,
  submitAssignmentSchema,
  updateAssignmentSchema,
} from "./assessments.schema";
import {
  createAssignment,
  gradeSubmission,
  listAssignmentsByCourse,
  listAssignmentSubmissions,
  listMySubmissions,
  submitAssignment,
  updateAssignment,
} from "./assignments.service";

const idParamSchema = z.object({
  id: z.string().uuid("Invalid ID format"),
});

export const assignmentsRouter = Router();
assignmentsRouter.use(requireAuth);

assignmentsRouter.get(
  "/",
  validateQuery(listByCourseQuerySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const assignments = await listAssignmentsByCourse(
        req.user!,
        req.query.courseId as string
      );
      return res.status(200).json({
        success: true,
        data: { assignments },
      });
    } catch (err) {
      return next(err);
    }
  }
);

assignmentsRouter.post(
  "/",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateBody(createAssignmentSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const assignment = await createAssignment(req.user!, req.body, req.ip);
      return res.status(201).json({
        success: true,
        message: "Assignment created successfully.",
        data: { assignment },
      });
    } catch (err) {
      return next(err);
    }
  }
);

assignmentsRouter.patch(
  "/:id",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateParams(idParamSchema),
  validateBody(updateAssignmentSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const assignment = await updateAssignment(
        req.user!,
        req.params.id,
        req.body,
        req.ip
      );
      return res.status(200).json({
        success: true,
        message: "Assignment updated successfully.",
        data: { assignment },
      });
    } catch (err) {
      return next(err);
    }
  }
);

assignmentsRouter.get(
  "/:id/submissions",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateParams(idParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const submissions = await listAssignmentSubmissions(req.user!, req.params.id);
      return res.status(200).json({
        success: true,
        data: { submissions },
      });
    } catch (err) {
      return next(err);
    }
  }
);

assignmentsRouter.post(
  "/:id/submit",
  validateParams(idParamSchema),
  validateBody(submitAssignmentSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await submitAssignment(
        req.user!,
        req.params.id,
        req.body,
        req.ip
      );
      return res.status(200).json({
        success: true,
        message: "Assignment submitted successfully.",
        data: result,
      });
    } catch (err) {
      return next(err);
    }
  }
);

export const submissionsRouter = Router();
submissionsRouter.use(requireAuth);

submissionsRouter.get(
  "/mine",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const submissions = await listMySubmissions(req.user!);
      return res.status(200).json({
        success: true,
        data: { submissions },
      });
    } catch (err) {
      return next(err);
    }
  }
);

submissionsRouter.post(
  "/:id/grade",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateParams(idParamSchema),
  validateBody(gradeSubmissionSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await gradeSubmission(
        req.user!,
        req.params.id,
        req.body,
        req.ip
      );
      return res.status(200).json({
        success: true,
        message: "Submission evaluated successfully.",
        data: result,
      });
    } catch (err) {
      return next(err);
    }
  }
);
