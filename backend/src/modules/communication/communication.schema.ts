import { z } from "zod";

export const listNotificationsQuerySchema = z.object({
  unreadOnly: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const dispatchNotificationSchema = z
  .object({
    batchId: z.string().uuid().optional(),
    userIds: z.array(z.string().uuid()).min(1).max(500).optional(),
    type: z.string().trim().min(2).max(50).default("ANNOUNCEMENT"),
    title: z.string().trim().min(2).max(160),
    message: z.string().trim().min(2).max(2000),
    linkUrl: z.string().trim().max(300).nullable().optional(),
  })
  .refine((d) => Boolean(d.batchId || (d.userIds && d.userIds.length > 0)), {
    message: "Provide either a batchId or a non-empty userIds array.",
  });

export const listAnnouncementsQuerySchema = z.object({
  batchId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const createAnnouncementSchema = z.object({
  batchId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(3).max(180),
  content: z.string().trim().min(5).max(5000),
  isPinned: z.boolean().optional().default(false),
});

export const updateAnnouncementSchema = z.object({
  title: z.string().trim().min(3).max(180).optional(),
  content: z.string().trim().min(5).max(5000).optional(),
  isPinned: z.boolean().optional(),
});

export const reportFilterQuerySchema = z.object({
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  bootcampId: z.string().uuid().optional(),
  batchId: z.string().uuid().optional(),
  trainerId: z.string().uuid().optional(),
  studentId: z.string().uuid().optional(),
});

export const exportReportQuerySchema = reportFilterQuerySchema.extend({
  format: z.enum(["csv", "xlsx", "pdf"]).default("csv"),
});

export type ListNotificationsQuery = z.infer<typeof listNotificationsQuerySchema>;
export type DispatchNotificationInput = z.infer<typeof dispatchNotificationSchema>;
export type ListAnnouncementsQuery = z.infer<typeof listAnnouncementsQuerySchema>;
export type CreateAnnouncementInput = z.infer<typeof createAnnouncementSchema>;
export type UpdateAnnouncementInput = z.infer<typeof updateAnnouncementSchema>;
export type ReportFilterQuery = z.infer<typeof reportFilterQuerySchema>;
export type ExportReportQuery = z.infer<typeof exportReportQuerySchema>;
