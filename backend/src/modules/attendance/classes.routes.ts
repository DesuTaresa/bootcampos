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
  createClassSchema,
  generateQrSchema,
  listClassesQuerySchema,
  ListClassesQuery,
  qrCheckInSchema,
  telemetryPulseSchema,
  updateClassSchema,
} from "./attendance.schema";
import {
  checkInWithQrCode,
  createClassSchedule,
  deleteClassSchedule,
  finalizeClassAbsences,
  generateClassQrSession,
  getClassById,
  getLiveClassQrFrame,
  joinLiveClassSession,
  listClasses,
  recordLiveClassTelemetry,
  updateClassSchedule,
} from "./classes.service";

const idParamSchema = z.object({
  id: z.string().uuid("Invalid class schedule ID format"),
});

export const classesRouter = Router();

classesRouter.use(requireAuth);

classesRouter.get(
  "/",
  validateQuery(listClassesQuerySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await listClasses(
        req.user!,
        req.query as unknown as ListClassesQuery
      );
      return res.status(200).json({
        success: true,
        data: { classes: result.items },
        meta: result.meta,
      });
    } catch (err) {
      return next(err);
    }
  }
);

classesRouter.post(
  "/qr-checkin",
  validateBody(qrCheckInSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await checkInWithQrCode(
        req.user!,
        req.body.qrToken,
        req.ip
      );
      return res.status(200).json({
        success: true,
        message: `Checked in as ${result.status}.`,
        data: result,
      });
    } catch (err) {
      return next(err);
    }
  }
);

classesRouter.get(
  "/:id",
  validateParams(idParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const schedule = await getClassById(req.user!, req.params.id);
      return res.status(200).json({
        success: true,
        data: { classSchedule: schedule },
      });
    } catch (err) {
      return next(err);
    }
  }
);

classesRouter.post(
  "/",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateBody(createClassSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const schedule = await createClassSchedule(req.user!, req.body, req.ip);
      return res.status(201).json({
        success: true,
        message: "Live class scheduled successfully.",
        data: { classSchedule: schedule },
      });
    } catch (err) {
      return next(err);
    }
  }
);

classesRouter.patch(
  "/:id",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateParams(idParamSchema),
  validateBody(updateClassSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const schedule = await updateClassSchedule(
        req.user!,
        req.params.id,
        req.body,
        req.ip
      );
      return res.status(200).json({
        success: true,
        message: "Class schedule updated successfully.",
        data: { classSchedule: schedule },
      });
    } catch (err) {
      return next(err);
    }
  }
);

classesRouter.delete(
  "/:id",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateParams(idParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await deleteClassSchedule(req.user!, req.params.id, req.ip);
      return res.status(200).json({
        success: true,
        message: "Class schedule deleted.",
      });
    } catch (err) {
      return next(err);
    }
  }
);

classesRouter.post(
  "/:id/join",
  validateParams(idParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const session = await joinLiveClassSession(req.user!, req.params.id);
      return res.status(200).json({
        success: true,
        data: session,
      });
    } catch (err) {
      return next(err);
    }
  }
);

classesRouter.post(
  "/:id/telemetry",
  validateParams(idParamSchema),
  validateBody(telemetryPulseSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await recordLiveClassTelemetry(
        req.user!,
        req.params.id,
        req.body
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

classesRouter.get(
  "/:id/qr",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateParams(idParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await getLiveClassQrFrame(req.user!, req.params.id);
      return res.status(200).json({
        success: true,
        data,
      });
    } catch (err) {
      return next(err);
    }
  }
);

classesRouter.post(
  "/:id/qr",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateParams(idParamSchema),
  validateBody(generateQrSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await generateClassQrSession(
        req.user!,
        req.params.id,
        req.body,
        req.ip
      );
      return res.status(200).json({
        success: true,
        message: "Session QR code ready.",
        data,
      });
    } catch (err) {
      return next(err);
    }
  }
);

classesRouter.post(
  "/:id/finalize-absences",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateParams(idParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await finalizeClassAbsences(
        req.user!,
        req.params.id,
        req.ip
      );
      return res.status(200).json({
        success: true,
        message: `Session closed. ${data.absentMarkedCount} unscanned student(s) marked ABSENT.`,
        data,
      });
    } catch (err) {
      return next(err);
    }
  }
);
