import { z } from "zod";

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const listBootcampsQuerySchema = z.object({
  isPublished: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const createBootcampSchema = z.object({
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(160),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(slugPattern, "Slug must contain lowercase letters, numbers, and hyphens")
    .max(180)
    .optional(),
  description: z.string().trim().min(10).max(5000),
  objectives: z.string().trim().max(5000).nullable().optional(),
  requirements: z.string().trim().max(3000).nullable().optional(),
  durationWeeks: z.coerce.number().int().min(1).max(104).default(12),
  price: z.coerce.number().min(0).max(100000).default(0),
  thumbnail: z.string().trim().url().max(500).nullable().optional(),
  isPublished: z.boolean().optional().default(true),
  minAttendancePct: z.coerce.number().int().min(0).max(100).default(80),
  minAssignmentAvgPct: z.coerce.number().int().min(0).max(100).default(70),
  requireCapstone: z.boolean().optional().default(true),
});

export const updateBootcampSchema = createBootcampSchema.partial();

export const listBatchesQuerySchema = z.object({
  bootcampId: z.string().uuid().optional(),
  isActive: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const createBatchSchema = z.object({
  bootcampId: z.string().uuid("Valid bootcampId is required"),
  name: z.string().trim().min(2).max(160),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2)
    .max(40)
    .regex(/^[A-Z0-9-]+$/, "Batch code may contain uppercase letters, numbers, and hyphens"),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  isActive: z.boolean().optional().default(true),
  maxStudents: z.coerce.number().int().min(1).max(1000).default(30),
});

export const updateBatchSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  isActive: z.boolean().optional(),
  maxStudents: z.coerce.number().int().min(1).max(1000).optional(),
});

export const assignTrainerSchema = z.object({
  userId: z.string().uuid("Valid trainer userId is required"),
  isLead: z.boolean().optional().default(false),
});

export type ListBootcampsQuery = z.infer<typeof listBootcampsQuerySchema>;
export type CreateBootcampInput = z.infer<typeof createBootcampSchema>;
export type UpdateBootcampInput = z.infer<typeof updateBootcampSchema>;
export type ListBatchesQuery = z.infer<typeof listBatchesQuerySchema>;
export type CreateBatchInput = z.infer<typeof createBatchSchema>;
export type UpdateBatchInput = z.infer<typeof updateBatchSchema>;
export type AssignTrainerInput = z.infer<typeof assignTrainerSchema>;
