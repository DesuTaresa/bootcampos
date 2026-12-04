import { NextFunction, Request, Response, Router } from "express";
import { z } from "zod";
import { requireAuth } from "../../middleware/auth.middleware";
import { validateParams, validateQuery } from "../../middleware/validate.middleware";
import { leaderboardQuerySchema, LeaderboardQuery } from "./extras.schema";
import {
  evaluateAndAwardBadges,
  getBatchLeaderboard,
  getGamificationProfile,
} from "./gamification.service";

const enrollmentParamSchema = z.object({
  enrollmentId: z.string().uuid("Invalid enrollmentId format"),
});

const batchParamSchema = z.object({
  batchId: z.string().uuid("Invalid batchId format"),
});

export const gamificationRouter = Router();
gamificationRouter.use(requireAuth);

gamificationRouter.get(
  "/enrollments/:enrollmentId/profile",
  validateParams(enrollmentParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const profile = await getGamificationProfile(
        req.user!,
        req.params.enrollmentId
      );
      return res.status(200).json({
        success: true,
        data: { gamification: profile },
      });
    } catch (err) {
      return next(err);
    }
  }
);

gamificationRouter.post(
  "/enrollments/:enrollmentId/evaluate-badges",
  validateParams(enrollmentParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await evaluateAndAwardBadges(
        req.user!,
        req.params.enrollmentId
      );
      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (err) {
      return next(err);
    }
  }
);

gamificationRouter.get(
  "/batches/:batchId/leaderboard",
  validateParams(batchParamSchema),
  validateQuery(leaderboardQuerySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { anonymous } = req.query as unknown as LeaderboardQuery;
      const leaderboard = await getBatchLeaderboard(
        req.user!,
        req.params.batchId,
        anonymous
      );
      return res.status(200).json({
        success: true,
        data: { leaderboard },
      });
    } catch (err) {
      return next(err);
    }
  }
);
