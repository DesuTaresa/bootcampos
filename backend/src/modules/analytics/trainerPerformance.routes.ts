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
  submitTrainerFeedbackSchema,
  trainerPerformanceQuerySchema,
  TrainerPerformanceQuery,
} from "./analytics.schema";
import {
  getTrainerPerformanceById,
  listAllTrainersPerformance,
  submitTrainerFeedback,
} from "./trainerPerformance.service";

const trainerIdParamSchema = z.object({
  trainerId: z.string().uuid("Invalid trainerId format"),
});

export const trainersRouter = Router();
trainersRouter.use(requireAuth);

trainersRouter.get(
  "/performance",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN),
  validateQuery(trainerPerformanceQuerySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const trainers = await listAllTrainersPerformance(
        req.user!,
        req.query as unknown as TrainerPerformanceQuery
      );
      return res.status(200).json({
        success: true,
        data: { trainers },
      });
    } catch (err) {
      return next(err);
    }
  }
);

trainersRouter.get(
  "/performance/me",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateQuery(trainerPerformanceQuerySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const report = await getTrainerPerformanceById(
        req.user!,
        req.user!.id,
        req.query as unknown as TrainerPerformanceQuery
      );
      return res.status(200).json({
        success: true,
        data: report,
      });
    } catch (err) {
      return next(err);
    }
  }
);

trainersRouter.get(
  "/performance/:trainerId",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateParams(trainerIdParamSchema),
  validateQuery(trainerPerformanceQuerySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const report = await getTrainerPerformanceById(
        req.user!,
        req.params.trainerId,
        req.query as unknown as TrainerPerformanceQuery
      );
      return res.status(200).json({
        success: true,
        data: report,
      });
    } catch (err) {
      return next(err);
    }
  }
);

trainersRouter.post(
  "/:trainerId/feedback",
  validateParams(trainerIdParamSchema),
  validateBody(submitTrainerFeedbackSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const feedback = await submitTrainerFeedback(
        req.user!,
        req.params.trainerId,
        req.body,
        req.ip
      );
      return res.status(201).json({
        success: true,
        message: "Trainer feedback submitted successfully.",
        data: { feedback },
      });
    } catch (err) {
      return next(err);
    }
  }
);
