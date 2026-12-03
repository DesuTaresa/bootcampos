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
  assignTrainerSchema,
  createBatchSchema,
  listBatchesQuerySchema,
  ListBatchesQuery,
  updateBatchSchema,
} from "./bootcamps.schema";
import {
  assignTrainerToBatch,
  createBatch,
  getBatchById,
  listBatches,
  removeTrainerFromBatch,
  updateBatch,
} from "./bootcamps.service";

const idParamSchema = z.object({
  id: z.string().uuid("Invalid batch ID format"),
});

const trainerParamSchema = z.object({
  id: z.string().uuid("Invalid batch ID format"),
  trainerId: z.string().uuid("Invalid trainer ID format"),
});

export const batchesRouter = Router();

batchesRouter.use(requireAuth);

batchesRouter.get(
  "/",
  validateQuery(listBatchesQuerySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await listBatches(
        req.user!,
        req.query as unknown as ListBatchesQuery
      );
      return res.status(200).json({
        success: true,
        data: { batches: result.items },
        meta: result.meta,
      });
    } catch (err) {
      return next(err);
    }
  }
);

batchesRouter.get(
  "/:id",
  validateParams(idParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const batch = await getBatchById(req.user!, req.params.id);
      return res.status(200).json({
        success: true,
        data: { batch },
      });
    } catch (err) {
      return next(err);
    }
  }
);

batchesRouter.post(
  "/",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN),
  validateBody(createBatchSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const batch = await createBatch(req.user!, req.body, req.ip);
      return res.status(201).json({
        success: true,
        message: "Batch created successfully.",
        data: { batch },
      });
    } catch (err) {
      return next(err);
    }
  }
);

batchesRouter.patch(
  "/:id",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN),
  validateParams(idParamSchema),
  validateBody(updateBatchSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const batch = await updateBatch(
        req.user!,
        req.params.id,
        req.body,
        req.ip
      );
      return res.status(200).json({
        success: true,
        message: "Batch updated successfully.",
        data: { batch },
      });
    } catch (err) {
      return next(err);
    }
  }
);

batchesRouter.post(
  "/:id/trainers",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN),
  validateParams(idParamSchema),
  validateBody(assignTrainerSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const assignment = await assignTrainerToBatch(
        req.user!,
        req.params.id,
        req.body,
        req.ip
      );
      return res.status(201).json({
        success: true,
        message: "Trainer assigned to batch.",
        data: { assignment },
      });
    } catch (err) {
      return next(err);
    }
  }
);

batchesRouter.delete(
  "/:id/trainers/:trainerId",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN),
  validateParams(trainerParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await removeTrainerFromBatch(
        req.user!,
        req.params.id,
        req.params.trainerId,
        req.ip
      );
      return res.status(200).json({
        success: true,
        message: "Trainer removed from batch.",
      });
    } catch (err) {
      return next(err);
    }
  }
);
