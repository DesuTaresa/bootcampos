import { NextFunction, Request, Response, Router } from "express";
import { validateBody } from "../../middleware/validate.middleware";
import { authRateLimiter } from "../../middleware/rateLimit.middleware";
import { createGuestApplicationSchema } from "../users/users.schema";
import {
  createGuestApplication,
  listPublicTrainers,
} from "../users/users.service";

export const publicRouter = Router();

// Public trainer showcase (sanitized — no personal emails or phones)
publicRouter.get(
  "/trainers",
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const trainers = await listPublicTrainers();
      return res.status(200).json({
        success: true,
        data: { trainers },
      });
    } catch (err) {
      return next(err);
    }
  }
);

// Public guest enrollment application / contact inquiry
publicRouter.post(
  "/applications",
  authRateLimiter,
  validateBody(createGuestApplicationSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const application = await createGuestApplication(req.body);
      return res.status(201).json({
        success: true,
        message: "Your application has been submitted successfully.",
        data: { application },
      });
    } catch (err) {
      return next(err);
    }
  }
);
