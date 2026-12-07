import { AttendanceStatus } from "@prisma/client";
import { z } from "zod";

const optionalUrl = z
  .string()
  .trim()
  .url("Must be a valid URL")
  .max(500)
  .nullable()
  .optional();

export const listClassesQuerySchema = z.object({
  batchId: z.string().uuid().optional(),
  upcoming: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const createClassSchema = z.object({
  batchId: z.string().uuid("Valid batchId is required"),
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(180),
  description: z.string().trim().max(2000).nullable().optional(),
  scheduledStart: z.coerce.date(),
  scheduledEnd: z.coerce.date(),
  meetingProvider: z
    .enum(["ZOOM", "GOOGLE_MEET", "TEAMS", "JITSI", "OTHER"])
    .optional()
    .default("GOOGLE_MEET"),
  meetingUrl: optionalUrl,
  lateAfterMinutes: z.coerce.number().int().min(1).max(60).optional().default(10),
});

export const updateClassSchema = z.object({
  title: z.string().trim().min(3).max(180).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  scheduledStart: z.coerce.date().optional(),
  scheduledEnd: z.coerce.date().optional(),
  meetingProvider: z
    .enum(["ZOOM", "GOOGLE_MEET", "TEAMS", "JITSI", "OTHER"])
    .optional(),
  meetingUrl: optionalUrl,
  recordingUrl: optionalUrl,
  isCompleted: z.boolean().optional(),
  lateAfterMinutes: z.coerce.number().int().min(1).max(60).optional(),
});

export const generateQrSchema = z.object({
  ttlMinutes: z.coerce.number().int().min(5).max(480).default(120),
  lateAfterMinutes: z.coerce.number().int().min(1).max(60).optional(),
});

export const qrCheckInSchema = z.object({
  qrToken: z.string().trim().min(6, "Valid QR token is required").max(120),
});

export const telemetryPulseSchema = z.object({
  durationDeltaMinutes: z.coerce.number().int().min(0).max(30).default(2),
  isLeaving: z.boolean().optional().default(false),
});

export const markAttendanceItemSchema = z.object({
  enrollmentId: z.string().uuid("Valid enrollmentId is required"),
  status: z.nativeEnum(AttendanceStatus),
  remarks: z.string().trim().max(500).nullable().optional(),
});

export const markAttendanceBulkSchema = z.object({
  records: z
    .array(markAttendanceItemSchema)
    .min(1, "At least one attendance record is required")
    .max(200),
});

export const poorAttendanceQuerySchema = z.object({
  batchId: z.string().uuid().optional(),
  threshold: z.coerce.number().int().min(1).max(100).default(80),
});

export type ListClassesQuery = z.infer<typeof listClassesQuerySchema>;
export type CreateClassInput = z.infer<typeof createClassSchema>;
export type UpdateClassInput = z.infer<typeof updateClassSchema>;
export type GenerateQrInput = z.infer<typeof generateQrSchema>;
export type QrCheckInInput = z.infer<typeof qrCheckInSchema>;
export type TelemetryPulseInput = z.infer<typeof telemetryPulseSchema>;
export type MarkAttendanceItem = z.infer<typeof markAttendanceItemSchema>;
export type PoorAttendanceQuery = z.infer<typeof poorAttendanceQuerySchema>;
