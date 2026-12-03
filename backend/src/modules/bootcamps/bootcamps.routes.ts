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
  createBootcampSchema,
  listBootcampsQuerySchema,
  ListBootcampsQuery,
  updateBootcampSchema,
} from "./bootcamps.schema";
import {
  createBootcamp,
  deleteBootcamp,
  getBootcampById,
  listBootcamps,
  updateBootcamp,
} from "./bootcamps.service";

const idParamSchema = z.object({
  id: z.string().uuid("Invalid bootcamp ID format"),
});

export const bootcampsRouter = Router();

bootcampsRouter.use(requireAuth);

bootcampsRouter.get(
  "/",
  validateQuery(listBootcampsQuerySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await listBootcamps(
        req.user!,
        req.query as unknown as ListBootcampsQuery
      );
      return res.status(200).json({
        success: true,
        data: { bootcamps: result.items },
        meta: result.meta,
      });
    } catch (err) {
      return next(err);
    }
  }
);

bootcampsRouter.get(
  "/:id",
  validateParams(idParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const bootcamp = await getBootcampById(req.user!, req.params.id);
      return res.status(200).json({
        success: true,
        data: { bootcamp },
      });
    } catch (err) {
      return next(err);
    }
  }
);

bootcampsRouter.post(
  "/",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN),
  validateBody(createBootcampSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const bootcamp = await createBootcamp(req.user!, req.body, req.ip);
      return res.status(201).json({
        success: true,
        message: "Bootcamp created successfully.",
        data: { bootcamp },
      });
    } catch (err) {
      return next(err);
    }
  }
);

bootcampsRouter.patch(
  "/:id",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN),
  validateParams(idParamSchema),
  validateBody(updateBootcampSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const bootcamp = await updateBootcamp(
        req.user!,
        req.params.id,
        req.body,
        req.ip
      );
      return res.status(200).json({
        success: true,
        message: "Bootcamp updated successfully.",
        data: { bootcamp },
      });
    } catch (err) {
      return next(err);
    }
  }
);

bootcampsRouter.delete(
  "/:id",
  requireRole(RoleType.SUPER_ADMIN),
  validateParams(idParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await deleteBootcamp(req.user!, req.params.id, req.ip);
      return res.status(200).json({
        success: true,
        message: "Bootcamp deleted successfully.",
      });
    } catch (err) {
      return next(err);
    }
  }
);
