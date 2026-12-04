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
  createInvoiceSchema,
  listInvoicesQuerySchema,
  ListInvoicesQuery,
  recordPaymentSchema,
} from "./extras.schema";
import {
  createInvoice,
  generateReceiptPdfBuffer,
  getPaymentReceipt,
  listInvoices,
  recordInvoicePayment,
} from "./billing.service";

const idParamSchema = z.object({
  id: z.string().uuid("Invalid ID format"),
});

export const billingRouter = Router();
billingRouter.use(requireAuth);

billingRouter.get(
  "/invoices",
  validateQuery(listInvoicesQuerySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await listInvoices(
        req.user!,
        req.query as unknown as ListInvoicesQuery
      );
      return res.status(200).json({
        success: true,
        data: {
          invoices: result.items,
          summary: result.summary,
        },
        meta: result.meta,
      });
    } catch (err) {
      return next(err);
    }
  }
);

billingRouter.post(
  "/invoices",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN),
  validateBody(createInvoiceSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const invoice = await createInvoice(req.user!, req.body, req.ip);
      return res.status(201).json({
        success: true,
        message: "Tuition invoice issued.",
        data: { invoice },
      });
    } catch (err) {
      return next(err);
    }
  }
);

billingRouter.post(
  "/invoices/:id/pay",
  validateParams(idParamSchema),
  validateBody(recordPaymentSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await recordInvoicePayment(
        req.user!,
        req.params.id,
        req.body,
        req.ip
      );
      return res.status(200).json({
        success: true,
        message: "Payment recorded successfully.",
        data: result,
      });
    } catch (err) {
      return next(err);
    }
  }
);

billingRouter.get(
  "/payments/:id/receipt",
  validateParams(idParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const receipt = await getPaymentReceipt(req.user!, req.params.id);

      if (req.query.format === "pdf") {
        const pdf = await generateReceiptPdfBuffer(receipt);
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader(
          "Content-Disposition",
          `attachment; filename="${receipt.receiptNumber}.pdf"`
        );
        return res.status(200).send(pdf);
      }

      return res.status(200).json({
        success: true,
        data: { receipt },
      });
    } catch (err) {
      return next(err);
    }
  }
);
