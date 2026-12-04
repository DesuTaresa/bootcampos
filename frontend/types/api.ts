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

export interface PublicBootcampSummary {
  id: string;
  title: string;
  slug: string;
  description: string;
  objectives: string | null;
  requirements: string | null;
  durationWeeks: number;
  price: number | string;
  thumbnail: string | null;
  _count: {
    courses: number;
    batches: number;
  };
}

export interface PublicLessonOverview {
  id: string;
  title: string;
  durationMins: number;
  sortOrder: number;
}

export interface PublicModuleOverview {
  id: string;
  title: string;
  description: string | null;
  sortOrder: number;
  lessons: PublicLessonOverview[];
}

export interface PublicCourseOverview {
  id: string;
  title: string;
  description: string | null;
  sortOrder: number;
  modules: PublicModuleOverview[];
}

export interface PublicBatchOverview {
  id: string;
  name: string;
  code: string;
  startDate: string;
  endDate: string;
  maxStudents: number;
  trainerAssignments: {
    isLead: boolean;
    user: {
      id: string;
      name: string;
      avatarUrl: string | null;
    };
  }[];
}

export interface PublicBootcampDetail {
  id: string;
  title: string;
  slug: string;
  description: string;
  objectives: string | null;
  requirements: string | null;
  durationWeeks: number;
  price: number | string;
  thumbnail: string | null;
  minAttendancePct: number;
  minAssignmentAvgPct: number;
  requireCapstone: boolean;
  courses: PublicCourseOverview[];
  batches: PublicBatchOverview[];
}

export interface PublicTrainer {
  id: string;
  name: string;
  avatarUrl: string | null;
  trainerProfile: {
    specialization: string | null;
    experienceYears: number;
    bio: string | null;
    ratingAverage: number;
    ratingCount: number;
  } | null;
}

export interface GuestApplication {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  bootcampId: string | null;
  motivation: string;
  status: string;
  createdAt: string;
}

export interface EarnedBadgeSummary {
  code: string;
  name: string;
  description: string;
  iconUrl: string | null;
}

export interface CertificateVerificationResult {
  isValid: boolean;
  certificateCode: string;
  verificationHash: string;
  issuedAt: string;
  studentName: string;
  bootcampTitle: string;
  durationWeeks: number;
  batchName: string;
  batchCode: string;
  earnedBadges: EarnedBadgeSummary[];
}
