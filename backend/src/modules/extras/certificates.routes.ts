import { NextFunction, Request, Response, Router } from "express";
import { z } from "zod";
import { requireAuth } from "../../middleware/auth.middleware";
import { validateParams } from "../../middleware/validate.middleware";
import {
  checkCertificateEligibility,
  downloadCertificatePdf,
  issueCertificateForEnrollment,
} from "./certificates.service";

const enrollmentParamSchema = z.object({
  enrollmentId: z.string().uuid("Invalid enrollmentId format"),
});

export const certificatesRouter = Router();
certificatesRouter.use(requireAuth);

certificatesRouter.get(
  "/enrollments/:enrollmentId/eligibility",
  validateParams(enrollmentParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const eligibility = await checkCertificateEligibility(
        req.user!,
        req.params.enrollmentId
      );
      return res.status(200).json({
        success: true,
        data: eligibility,
      });
    } catch (err) {
      return next(err);
    }
  }
);

certificatesRouter.post(
  "/enrollments/:enrollmentId/issue",
  validateParams(enrollmentParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const certificate = await issueCertificateForEnrollment(
        req.user!,
        req.params.enrollmentId,
        req.ip
      );
      return res.status(201).json({
        success: true,
        message: "Digital certificate issued successfully.",
        data: { certificate },
      });
    } catch (err) {
      return next(err);
    }
  }
);

certificatesRouter.get(
  "/enrollments/:enrollmentId/download",
  validateParams(enrollmentParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const pdf = await downloadCertificatePdf(
        req.user!,
        req.params.enrollmentId
      );
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${pdf.filename}"`
      );
      return res.status(200).send(pdf.buffer);
    } catch (err) {
      return next(err);
    }
  }
);
