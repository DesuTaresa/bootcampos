import { RiskLevel } from "@prisma/client";
import { z } from "zod";

export const listEwsAlertsQuerySchema = z.object({
  batchId: z.string().uuid().optional(),
  riskLevel: z.nativeEnum(RiskLevel).optional(),
  isResolved: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const evaluateEwsSchema = z.object({
  enrollmentId: z.string().uuid().optional(),
  batchId: z.string().uuid().optional(),
});

export const resolveEwsAlertSchema = z.object({
  actionTaken: z
    .string()
    .trim()
    .min(5, "Please record meaningful intervention notes")
    .max(2000),
});

export const trainerPerformanceQuerySchema = z.object({
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  compareStartDate: z.coerce.date().optional(),
  compareEndDate: z.coerce.date().optional(),
});

export const submitTrainerFeedbackSchema = z.object({
  batchId: z.string().uuid("Valid batchId is required"),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(1500).nullable().optional(),
});

export type ListEwsAlertsQuery = z.infer<typeof listEwsAlertsQuerySchema>;
export type EvaluateEwsInput = z.infer<typeof evaluateEwsSchema>;
export type ResolveEwsAlertInput = z.infer<typeof resolveEwsAlertSchema>;
export type TrainerPerformanceQuery = z.infer<typeof trainerPerformanceQuerySchema>;
export type SubmitTrainerFeedbackInput = z.infer<typeof submitTrainerFeedbackSchema>;
