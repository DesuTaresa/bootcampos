import { NextFunction, Request, Response, Router } from "express";
import { RoleType } from "@prisma/client";
import { z } from "zod";
import { requireAuth, requireRole } from "../../middleware/auth.middleware";
import { validateParams } from "../../middleware/validate.middleware";
import {
  completeLesson,
  getBatchStudentsProgress,
  getContinueLearningInfo,
  getEnrollmentProgress,
  recordLessonVisit,
} from "./progress.service";

const lessonParamSchema = z.object({
  lessonId: z.string().uuid("Invalid lessonId format"),
});

const enrollmentParamSchema = z.object({
  enrollmentId: z.string().uuid("Invalid enrollmentId format"),
});

const batchParamSchema = z.object({
  batchId: z.string().uuid("Invalid batchId format"),
});

export const progressRouter = Router();

progressRouter.use(requireAuth);

progressRouter.post(
  "/lessons/:lessonId/visit",
  validateParams(lessonParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const progress = await recordLessonVisit(req.user!.id, req.params.lessonId);
      return res.status(200).json({
        success: true,
        data: { progress },
      });
    } catch (err) {
      return next(err);
    }
  }
);

progressRouter.post(
  "/lessons/:lessonId/complete",
  validateParams(lessonParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await completeLesson(req.user!.id, req.params.lessonId);
      return res.status(200).json({
        success: true,
        message: "Lesson marked complete.",
        data: result,
      });
    } catch (err) {
      return next(err);
    }
  }
);

progressRouter.get(
  "/enrollments/:enrollmentId",
  validateParams(enrollmentParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const report = await getEnrollmentProgress(req.user!, req.params.enrollmentId);
      return res.status(200).json({
        success: true,
        data: { progress: report },
      });
    } catch (err) {
      return next(err);
    }
  }
);

progressRouter.get(
  "/enrollments/:enrollmentId/continue",
  validateParams(enrollmentParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const resumeInfo = await getContinueLearningInfo(
        req.user!,
        req.params.enrollmentId
      );
      return res.status(200).json({
        success: true,
        data: resumeInfo,
      });
    } catch (err) {
      return next(err);
    }
  }
);

progressRouter.get(
  "/batches/:batchId/students",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateParams(batchParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const students = await getBatchStudentsProgress(req.user!, req.params.batchId);
      return res.status(200).json({
        success: true,
        data: { students },
      });
    } catch (err) {
      return next(err);
    }
  }
);
