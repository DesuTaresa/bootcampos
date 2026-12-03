import { z } from "zod";

const optionalUrl = z
  .string()
  .trim()
  .url("Must be a valid URL")
  .max(500)
  .nullable()
  .optional();

export const listCoursesQuerySchema = z.object({
  bootcampId: z.string().uuid("Invalid bootcampId"),
});

export const createCourseSchema = z.object({
  bootcampId: z.string().uuid("Valid bootcampId is required"),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().min(5).max(3000),
  sortOrder: z.coerce.number().int().min(0).default(0),
});

export const updateCourseSchema = createCourseSchema.omit({ bootcampId: true }).partial();

export const createModuleSchema = z.object({
  courseId: z.string().uuid("Valid courseId is required"),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(2000).nullable().optional(),
  sortOrder: z.coerce.number().int().min(0).default(0),
});

export const updateModuleSchema = createModuleSchema.omit({ courseId: true }).partial();

export const createLessonSchema = z.object({
  moduleId: z.string().uuid("Valid moduleId is required"),
  title: z.string().trim().min(2).max(180),
  content: z.string().trim().max(50000).nullable().optional(),
  videoUrl: optionalUrl,
  attachmentUrl: optionalUrl,
  durationMins: z.coerce.number().int().min(1).max(600).default(30),
  sortOrder: z.coerce.number().int().min(0).default(0),
  isMandatory: z.boolean().optional().default(true),
});

export const updateLessonSchema = createLessonSchema.omit({ moduleId: true }).partial();

export type CreateCourseInput = z.infer<typeof createCourseSchema>;
export type UpdateCourseInput = z.infer<typeof updateCourseSchema>;
export type CreateModuleInput = z.infer<typeof createModuleSchema>;
export type UpdateModuleInput = z.infer<typeof updateModuleSchema>;
export type CreateLessonInput = z.infer<typeof createLessonSchema>;
export type UpdateLessonInput = z.infer<typeof updateLessonSchema>;
