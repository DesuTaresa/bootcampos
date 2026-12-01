import express, { Request, Response } from "express";
import cors from "cors";
import helmet from "helmet";
import { env } from "./config/env";
import { prisma } from "./lib/prisma";

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.frontendUrl,
      credentials: true,
    })
  );
  app.use(express.json());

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

  app.use((_req: Request, res: Response) => {
    res.status(404).json({
      success: false,
      error: {
        code: "NOT_FOUND",
        message: "Route not found",
      },
    });
  });

  return app;
}
