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
  createQuizSchema,
  listByCourseQuerySchema,
  submitQuizAttemptSchema,
} from "./assessments.schema";
import {
  createQuiz,
  getQuizById,
  listQuizAttempts,
  listQuizzesByCourse,
  submitQuizAttempt,
} from "./quizzes.service";

const idParamSchema = z.object({
  id: z.string().uuid("Invalid quiz ID format"),
});

export const quizzesRouter = Router();
quizzesRouter.use(requireAuth);

quizzesRouter.get(
  "/",
  validateQuery(listByCourseQuerySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const quizzes = await listQuizzesByCourse(
        req.user!,
        req.query.courseId as string
      );
      return res.status(200).json({
        success: true,
        data: { quizzes },
      });
    } catch (err) {
      return next(err);
    }
  }
);

quizzesRouter.get(
  "/:id",
  validateParams(idParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const quiz = await getQuizById(req.user!, req.params.id);
      return res.status(200).json({
        success: true,
        data: { quiz },
      });
    } catch (err) {
      return next(err);
    }
  }
);

quizzesRouter.post(
  "/",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateBody(createQuizSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const quiz = await createQuiz(req.user!, req.body, req.ip);
      return res.status(201).json({
        success: true,
        message: "Quiz created successfully.",
        data: { quiz },
      });
    } catch (err) {
      return next(err);
    }
  }
);

quizzesRouter.post(
  "/:id/attempt",
  validateParams(idParamSchema),
  validateBody(submitQuizAttemptSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await submitQuizAttempt(
        req.user!,
        req.params.id,
        req.body,
        req.ip
      );
      return res.status(201).json({
        success: true,
        message: "Quiz attempt graded successfully.",
        data: result,
      });
    } catch (err) {
      return next(err);
    }
  }
);

quizzesRouter.get(
  "/:id/attempts",
  validateParams(idParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const attempts = await listQuizAttempts(req.user!, req.params.id);
      return res.status(200).json({
        success: true,
        data: { attempts },
      });
    } catch (err) {
      return next(err);
    }
  }
);
