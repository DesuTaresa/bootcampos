import { NextFunction, Request, Response, Router } from "express";
import { validateBody, validateQuery } from "../../middleware/validate.middleware";
import { authRateLimiter } from "../../middleware/rateLimit.middleware";
import { createGuestApplicationSchema } from "../users/users.schema";
import {
  createGuestApplication,
  listPublicTrainers,
} from "../users/users.service";
import {
  listBootcampsQuerySchema,
  ListBootcampsQuery,
} from "../bootcamps/bootcamps.schema";
import {
  getPublicBootcampBySlug,
  listPublicBootcamps,
} from "../bootcamps/bootcamps.service";
import { verifyPublicCertificateByCode } from "../extras/certificates.service";

export const publicRouter = Router();

// Public published bootcamp programs catalog
publicRouter.get(
  "/bootcamps",
  validateQuery(listBootcampsQuerySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await listPublicBootcamps(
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

// Public bootcamp program detail & syllabus overview (without gated lesson media)
publicRouter.get(
  "/bootcamps/:slug",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const bootcamp = await getPublicBootcampBySlug(req.params.slug);
      return res.status(200).json({
        success: true,
        data: { bootcamp },
      });
    } catch (err) {
      return next(err);
    }
  }
);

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

// Public digital certificate verification
publicRouter.get(
  "/verify/:code",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const certificate = await verifyPublicCertificateByCode(req.params.code);
      return res.status(200).json({
        success: true,
        data: { certificate },
      });
    } catch (err) {
      return next(err);
    }
  }
);
