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

export type EnrollmentStatus =
  | "ACTIVE"
  | "COMPLETED"
  | "DROPPED"
  | "SUSPENDED";

export interface StudentEnrollment {
  id: string;
  userId: string;
  batchId: string;
  status: EnrollmentStatus;
  enrolledAt: string;
  completedAt: string | null;
  lastAccessedLessonId: string | null;
  batch: {
    id: string;
    name: string;
    code: string;
    bootcampId: string;
    startDate: string;
    endDate: string;
    bootcamp: {
      id: string;
      title: string;
      slug: string;
      durationWeeks: number;
    };
  };
  gamification?: {
    currentXP: number;
    currentStreakDays: number;
  } | null;
}

export interface ProgressMetrics {
  compositeScore: number;
  lessonProgress: number;
  assignmentProgress: number;
  quizProgress: number;
  attendanceRate: number;
  projectProgress: number;
  completedLessons: number;
  pendingLessons: number;
  totalLessons: number;
  completedMandatoryLessons: number;
  totalMandatoryLessons: number;
  submittedAssignments: number;
  totalAssignments: number;
  averageAssignmentGrade: number;
  passedQuizzes: number;
  totalQuizzes: number;
  conductedClasses: number;
  approvedMilestones: number;
  totalMilestones: number;
}

export interface EnrollmentCompletionStatus {
  isEligibleForCompletion: boolean;
  requirements: {
    mandatoryLessons: { satisfied: boolean; current: number; required: number };
    attendance: { satisfied: boolean; currentPct: number; requiredPct: number };
    assignments: { satisfied: boolean; currentPct: number; requiredPct: number };
    capstone: { satisfied: boolean; approved: number; required: number };
  };
}

export interface CourseProgressBreakdown {
  courseId: string;
  title: string;
  completedLessons: number;
  totalLessons: number;
  percentage: number;
}

export interface EnrollmentProgressReport {
  enrollmentId: string;
  batchId: string;
  bootcampTitle: string;
  metrics: ProgressMetrics;
  completion: EnrollmentCompletionStatus;
  courseBreakdowns: CourseProgressBreakdown[];
  completedLessonIds: string[];
  lastAccessedLessonId: string | null;
}

export interface ResumeLessonItem {
  id: string;
  moduleId: string;
  title: string;
  durationMins: number;
  sortOrder: number;
  courseId: string;
  courseTitle: string;
  moduleTitle: string;
  isCompleted: boolean;
}

export interface ContinueLearningInfo {
  enrollmentId: string;
  lastAccessedLesson: ResumeLessonItem | null;
  nextLesson: ResumeLessonItem | null;
  totalLessons: number;
  completedLessons: number;
}

export interface LmsLessonSummary {
  id: string;
  title: string;
  durationMins: number;
  sortOrder: number;
  isMandatory: boolean;
  content?: string | null;
  videoUrl?: string | null;
  attachmentUrl?: string | null;
}

export interface LmsLessonDetail {
  id: string;
  moduleId: string;
  title: string;
  content: string | null;
  videoUrl: string | null;
  attachmentUrl: string | null;
  durationMins: number;
  sortOrder: number;
  isMandatory: boolean;
  module: {
    id: string;
    title: string;
    course: {
      id: string;
      bootcampId: string;
      title: string;
    };
  };
}

export interface LmsModuleItem {
  id: string;
  title: string;
  description: string | null;
  sortOrder: number;
  lessons: LmsLessonSummary[];
}

export interface LmsCourseItem {
  id: string;
  bootcampId: string;
  title: string;
  description: string | null;
  sortOrder: number;
  modules: LmsModuleItem[];
}

export interface LiveClassSchedule {
  id: string;
  batchId: string;
  trainerId: string;
  title: string;
  description: string | null;
  scheduledStart: string;
  scheduledEnd: string;
  meetingProvider: string;
  meetingUrl: string | null;
  recordingUrl: string | null;
  isCompleted: boolean;
  batch?: { id: string; name: string; code: string };
  trainer?: { id: string; name: string; avatarUrl: string | null };
}

export type AttendanceStatus = "PRESENT" | "LATE" | "ABSENT" | "EXCUSED";

export interface StudentAttendanceHistoryItem {
  classScheduleId: string;
  title: string;
  scheduledStart: string;
  scheduledEnd: string;
  isConducted: boolean;
  status: AttendanceStatus | null;
  joinTime: string | null;
  leaveTime: string | null;
  durationMinutes: number;
  remarks: string | null;
}

export interface StudentAttendanceReport {
  enrollmentId: string;
  student: { id: string; name: string; email: string };
  batch: {
    id: string;
    name: string;
    code: string;
    minAttendancePct: number;
  };
  attendanceRate: number;
  conductedClasses: number;
  isAtRisk: boolean;
  history: StudentAttendanceHistoryItem[];
}

export interface StudentEwsAlert {
  id: string;
  batch: { id: string; name: string; code: string };
  riskScore: number;
  riskLevel: "LOW" | "MODERATE" | "CRITICAL";
  triggers: string[];
  createdAt: string;
}

export interface AnnouncementItem {
  id: string;
  batchId: string | null;
  title: string;
  body: string;
  isPinned: boolean;
  createdAt: string;
  author: { id: string; name: string; avatarUrl: string | null };
  batch: { id: string; name: string; code: string } | null;
}
