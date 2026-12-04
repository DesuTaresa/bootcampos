import { NextFunction, Request, Response, Router } from "express";
import { RoleType } from "@prisma/client";
import { requireAuth, requireRole } from "../../middleware/auth.middleware";
import { validateQuery } from "../../middleware/validate.middleware";
import {
  exportReportQuerySchema,
  ExportReportQuery,
  reportFilterQuerySchema,
  ReportFilterQuery,
} from "./communication.schema";
import {
  exportPlatformReport,
  getPlatformAnalyticsOverview,
} from "./reports.service";

export const reportsRouter = Router();
reportsRouter.use(requireAuth, requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN));

reportsRouter.get(
  "/overview",
  validateQuery(reportFilterQuerySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const report = await getPlatformAnalyticsOverview(
        req.query as unknown as ReportFilterQuery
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

reportsRouter.get(
  "/export",
  validateQuery(exportReportQuerySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { format, ...filters } = req.query as unknown as ExportReportQuery;
      const exported = await exportPlatformReport(
        req.user!,
        format,
        filters,
        req.ip
      );

      res.setHeader("Content-Type", exported.contentType);
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${exported.filename}"`
      );
      return res.status(200).send(exported.body);
    } catch (err) {
      return next(err);
    }
  }
);
