import { InvoiceStatus, PaymentMethod } from "@prisma/client";
import { z } from "zod";

export const listInvoicesQuerySchema = z.object({
  enrollmentId: z.string().uuid().optional(),
  batchId: z.string().uuid().optional(),
  status: z.nativeEnum(InvoiceStatus).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const createInvoiceSchema = z.object({
  enrollmentId: z.string().uuid("Valid enrollmentId is required"),
  amount: z.coerce.number().positive("Amount must be greater than zero").max(1000000),
  dueDate: z.coerce.date(),
});

export const recordPaymentSchema = z.object({
  amount: z.coerce.number().positive("Payment amount must be positive").max(1000000),
  paymentMethod: z.nativeEnum(PaymentMethod).default(PaymentMethod.STRIPE),
  transactionRef: z.string().trim().max(120).optional(),
});

export const leaderboardQuerySchema = z.object({
  anonymous: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
});

export type ListInvoicesQuery = z.infer<typeof listInvoicesQuerySchema>;
export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;
export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>;
export type LeaderboardQuery = z.infer<typeof leaderboardQuerySchema>;
