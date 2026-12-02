import { ApplicationStatus, RoleType } from "@prisma/client";
import { z } from "zod";

const strongPassword = z
  .string()
  .min(8, "Password must be at least 8 characters long")
  .max(100, "Password is too long")
  .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
  .regex(/[a-z]/, "Password must contain at least one lowercase letter")
  .regex(/[0-9]/, "Password must contain at least one number");

const optionalUrl = z
  .string()
  .trim()
  .url("Must be a valid URL")
  .max(500)
  .nullable()
  .optional();

export const listUsersQuerySchema = z.object({
  role: z.nativeEnum(RoleType).optional(),
  isActive: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const createUserByAdminSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().toLowerCase(),
  password: strongPassword,
  phone: z.string().trim().min(6).max(30).optional(),
  roles: z.array(z.nativeEnum(RoleType)).min(1, "At least one role is required"),
  isActive: z.boolean().optional().default(true),
  isVerified: z.boolean().optional().default(true),
  specialization: z.string().trim().max(200).optional(),
  experienceYears: z.number().int().min(0).max(60).optional(),
});

export const updateUserStatusSchema = z.object({
  isActive: z.boolean(),
});

export const assignRolesSchema = z.object({
  roles: z.array(z.nativeEnum(RoleType)).min(1, "At least one role is required"),
});

export const updateStudentProfileSchema = z.object({
  githubUrl: optionalUrl,
  linkedinUrl: optionalUrl,
  portfolioUrl: optionalUrl,
  bio: z.string().trim().max(1000).nullable().optional(),
  educationLevel: z.string().trim().max(120).nullable().optional(),
  emergencyContact: z.string().trim().max(150).nullable().optional(),
});

export const updateTrainerProfileSchema = z.object({
  specialization: z.string().trim().max(200).nullable().optional(),
  experienceYears: z.number().int().min(0).max(60).optional(),
  bio: z.string().trim().max(1500).nullable().optional(),
});

export const updateMyProfileSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().min(6).max(30).nullable().optional(),
  avatarUrl: optionalUrl,
  studentProfile: updateStudentProfileSchema.optional(),
  trainerProfile: updateTrainerProfileSchema.optional(),
});

export const createGuestApplicationSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(120),
  email: z.string().trim().email("Valid email is required").toLowerCase(),
  phone: z.string().trim().min(6).max(30).optional(),
  bootcampId: z.string().uuid("Invalid bootcamp ID").optional(),
  motivation: z.string().trim().min(10, "Please share a brief message or motivation").max(2000),
});

export const listApplicationsQuerySchema = z.object({
  status: z.nativeEnum(ApplicationStatus).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const updateApplicationStatusSchema = z.object({
  status: z.nativeEnum(ApplicationStatus),
});

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type CreateUserByAdminInput = z.infer<typeof createUserByAdminSchema>;
export type AssignRolesInput = z.infer<typeof assignRolesSchema>;
export type UpdateStudentProfileInput = z.infer<typeof updateStudentProfileSchema>;
export type UpdateTrainerProfileInput = z.infer<typeof updateTrainerProfileSchema>;
export type UpdateMyProfileInput = z.infer<typeof updateMyProfileSchema>;
export type CreateGuestApplicationInput = z.infer<typeof createGuestApplicationSchema>;
export type ListApplicationsQuery = z.infer<typeof listApplicationsQuerySchema>;
export type UpdateApplicationStatusInput = z.infer<typeof updateApplicationStatusSchema>;
