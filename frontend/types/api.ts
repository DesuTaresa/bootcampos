export type RoleType =
  | "SUPER_ADMIN"
  | "ADMIN"
  | "TRAINER"
  | "STUDENT"
  | "GUEST";

export interface ApiMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiSuccessResponse<T> {
  success: true;
  message?: string;
  data: T;
  meta?: ApiMeta;
}

export interface ApiErrorDetail {
  field?: string;
  message: string;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  };
}

export interface StudentProfile {
  id: string;
  userId: string;
  githubUrl: string | null;
  linkedinUrl: string | null;
  portfolioUrl: string | null;
  bio: string | null;
  educationLevel: string | null;
  emergencyContact: string | null;
}

export interface TrainerProfile {
  id: string;
  userId: string;
  specialization: string | null;
  experienceYears: number;
  bio: string | null;
  ratingAverage: number;
  ratingCount: number;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  phone: string | null;
  isActive: boolean;
  isVerified: boolean;
  roles: RoleType[];
  createdAt: string;
  studentProfile?: StudentProfile | null;
  trainerProfile?: TrainerProfile | null;
}

export interface NotificationItem {
  id: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  linkUrl: string | null;
  isRead: boolean;
  createdAt: string;
}
