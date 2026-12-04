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
  evaluateEwsSchema,
  listEwsAlertsQuerySchema,
  ListEwsAlertsQuery,
  resolveEwsAlertSchema,
} from "./analytics.schema";
import {
  evaluateEwsAlerts,
  listEwsAlerts,
  listMyEwsAlerts,
  resolveEwsAlert,
} from "./ews.service";

const idParamSchema = z.object({
  id: z.string().uuid("Invalid alert ID format"),
});

export const ewsRouter = Router();
ewsRouter.use(requireAuth);

ewsRouter.get("/my-alerts", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const alerts = await listMyEwsAlerts(req.user!);
    return res.status(200).json({
      success: true,
      data: { alerts },
    });
  } catch (err) {
    return next(err);
  }
});

ewsRouter.get(
  "/alerts",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateQuery(listEwsAlertsQuerySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await listEwsAlerts(
        req.user!,
        req.query as unknown as ListEwsAlertsQuery
      );
      return res.status(200).json({
        success: true,
        data: { alerts: result.items },
        meta: result.meta,
      });
    } catch (err) {
      return next(err);
    }
  }
);

ewsRouter.post(
  "/evaluate",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateBody(evaluateEwsSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const evaluated = await evaluateEwsAlerts(req.user!, req.body, req.ip);
      return res.status(200).json({
        success: true,
        message: `Evaluated ${evaluated.length} enrollment(s).`,
        data: { evaluated },
      });
    } catch (err) {
      return next(err);
    }
  }
);

ewsRouter.post(
  "/alerts/:id/resolve",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateParams(idParamSchema),
  validateBody(resolveEwsAlertSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const alert = await resolveEwsAlert(
        req.user!,
        req.params.id,
        req.body.actionTaken,
        req.ip
      );
      return res.status(200).json({
        success: true,
        message: "Early warning alert resolved.",
        data: { alert },
      });
    } catch (err) {
      return next(err);
    }
  }
);
