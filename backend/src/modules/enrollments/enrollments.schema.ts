import { EnrollmentStatus } from "@prisma/client";
import { z } from "zod";

export const listEnrollmentsQuerySchema = z.object({
  batchId: z.string().uuid().optional(),
  userId: z.string().uuid().optional(),
  status: z.nativeEnum(EnrollmentStatus).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const createEnrollmentSchema = z.object({
  batchId: z.string().uuid("Valid batchId is required"),
  userId: z.string().uuid("Valid userId is required").optional(),
});

export const updateEnrollmentStatusSchema = z.object({
  status: z.nativeEnum(EnrollmentStatus),
});

export type ListEnrollmentsQuery = z.infer<typeof listEnrollmentsQuerySchema>;
export type CreateEnrollmentInput = z.infer<typeof createEnrollmentSchema>;
export type UpdateEnrollmentStatusInput = z.infer<typeof updateEnrollmentStatusSchema>;
