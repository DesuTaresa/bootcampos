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
  markAttendanceBulkSchema,
  poorAttendanceQuerySchema,
  PoorAttendanceQuery,
} from "./attendance.schema";
import {
  getBatchAttendanceSummary,
  getClassAttendanceRoster,
  getPoorAttendanceReport,
  getStudentAttendanceHistory,
  markClassAttendance,
} from "./attendance.service";

const classParamSchema = z.object({
  classScheduleId: z.string().uuid("Invalid classScheduleId format"),
});

const enrollmentParamSchema = z.object({
  enrollmentId: z.string().uuid("Invalid enrollmentId format"),
});

const batchParamSchema = z.object({
  batchId: z.string().uuid("Invalid batchId format"),
});

export const attendanceRouter = Router();

attendanceRouter.use(requireAuth);

attendanceRouter.get(
  "/classes/:classScheduleId",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateParams(classParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await getClassAttendanceRoster(
        req.user!,
        req.params.classScheduleId
      );
      return res.status(200).json({
        success: true,
        data,
      });
    } catch (err) {
      return next(err);
    }
  }
);

attendanceRouter.post(
  "/classes/:classScheduleId/mark",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateParams(classParamSchema),
  validateBody(markAttendanceBulkSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const records = await markClassAttendance(
        req.user!,
        req.params.classScheduleId,
        req.body.records,
        req.ip
      );
      return res.status(200).json({
        success: true,
        message: "Attendance records saved.",
        data: { records },
      });
    } catch (err) {
      return next(err);
    }
  }
);

attendanceRouter.get(
  "/enrollments/:enrollmentId",
  validateParams(enrollmentParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const report = await getStudentAttendanceHistory(
        req.user!,
        req.params.enrollmentId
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

attendanceRouter.get(
  "/batches/:batchId/summary",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateParams(batchParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const summary = await getBatchAttendanceSummary(
        req.user!,
        req.params.batchId
      );
      return res.status(200).json({
        success: true,
        data: summary,
      });
    } catch (err) {
      return next(err);
    }
  }
);

attendanceRouter.get(
  "/poor-attendance",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateQuery(poorAttendanceQuerySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const flagged = await getPoorAttendanceReport(
        req.user!,
        req.query as unknown as PoorAttendanceQuery
      );
      return res.status(200).json({
        success: true,
        data: { students: flagged },
      });
    } catch (err) {
      return next(err);
    }
  }
);
