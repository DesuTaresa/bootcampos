import express, { Request, Response } from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { env } from "./config/env";
import { prisma } from "./lib/prisma";
import { apiRateLimiter } from "./middleware/rateLimit.middleware";
import { errorHandler, notFoundHandler } from "./middleware/error.middleware";
import { authRouter } from "./modules/auth/auth.routes";
import { usersRouter } from "./modules/users/users.routes";
import { applicationsRouter } from "./modules/users/applications.routes";
import { publicRouter } from "./modules/public/public.routes";
import { bootcampsRouter } from "./modules/bootcamps/bootcamps.routes";
import { batchesRouter } from "./modules/bootcamps/batches.routes";
import {
  coursesRouter,
  lessonsRouter,
  modulesRouter,
} from "./modules/curriculum/curriculum.routes";
import { enrollmentsRouter } from "./modules/enrollments/enrollments.routes";
import { progressRouter } from "./modules/progress/progress.routes";
import { classesRouter } from "./modules/attendance/classes.routes";
import { attendanceRouter } from "./modules/attendance/attendance.routes";
import {
  assignmentsRouter,
  submissionsRouter,
} from "./modules/assessments/assignments.routes";
import { quizzesRouter } from "./modules/assessments/quizzes.routes";
import {
  milestonesRouter,
  projectsRouter,
} from "./modules/assessments/projects.routes";
import { ewsRouter } from "./modules/analytics/ews.routes";
import { trainersRouter } from "./modules/analytics/trainerPerformance.routes";
import { notificationsRouter } from "./modules/communication/notifications.routes";
import { announcementsRouter } from "./modules/communication/announcements.routes";
import { reportsRouter } from "./modules/communication/reports.routes";
import { gamificationRouter } from "./modules/extras/gamification.routes";
import { certificatesRouter } from "./modules/extras/certificates.routes";
import { billingRouter } from "./modules/extras/billing.routes";
import { verifyPublicCertificateByCode } from "./modules/extras/certificates.service";

export function createApp() {
  const app = express();

  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(
    cors({
      origin: env.frontendUrl,
      credentials: true,
    })
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());
  app.use("/api", apiRateLimiter);

  // Health check endpoint to verify backend startup
  app.get("/api/health", (_req: Request, res: Response) => {
    res.status(200).json({
      success: true,
      service: "bootcampos-backend",
      environment: env.nodeEnv,
      timestamp: new Date().toISOString(),
    });
  });

  // Database connectivity check
  app.get("/api/health/db", async (_req: Request, res: Response) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.status(200).json({
        success: true,
        database: "connected",
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      res.status(503).json({
        success: false,
        database: "disconnected",
        error: {
          code: "DB_UNAVAILABLE",
          message:
            error instanceof Error ? error.message : "Database connection failed",
        },
      });
    }
  });

  // Feature routes
  app.use("/api/auth", authRouter);
  app.use("/api/users", usersRouter);
  app.use("/api/applications", applicationsRouter);
  app.use("/api/public", publicRouter);
  app.use("/api/bootcamps", bootcampsRouter);
  app.use("/api/batches", batchesRouter);
  app.use("/api/courses", coursesRouter);
  app.use("/api/modules", modulesRouter);
  app.use("/api/lessons", lessonsRouter);
  app.use("/api/enrollments", enrollmentsRouter);
  app.use("/api/progress", progressRouter);
  app.use("/api/classes", classesRouter);
  app.use("/api/attendance", attendanceRouter);
  app.use("/api/assignments", assignmentsRouter);
  app.use("/api/submissions", submissionsRouter);
  app.use("/api/quizzes", quizzesRouter);
  app.use("/api/projects", projectsRouter);
  app.use("/api/milestones", milestonesRouter);
  app.use("/api/ews", ewsRouter);
  app.use("/api/trainers", trainersRouter);
  app.use("/api/notifications", notificationsRouter);
  app.use("/api/announcements", announcementsRouter);
  app.use("/api/reports", reportsRouter);
  app.use("/api/gamification", gamificationRouter);
  app.use("/api/certificates", certificatesRouter);
  app.use("/api/billing", billingRouter);

  // Public certificate verification endpoint (GET /api/verify/:code)
  app.get("/api/verify/:code", async (req, res, next) => {
    try {
      const certificate = await verifyPublicCertificateByCode(req.params.code);
      return res.status(200).json({
        success: true,
        data: { certificate },
      });
    } catch (err) {
      return next(err);
    }
  });

  // Error handling
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
