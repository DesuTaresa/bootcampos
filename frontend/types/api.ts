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
  qrToken?: string | null;
  qrGeneratedAt?: string | null;
  qrExpiresAt?: string | null;
  lateAfterMinutes?: number;
  hasActiveQr?: boolean;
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
  content: string;
  isPinned: boolean;
  createdAt: string;
  author: { id: string; name: string; avatarUrl: string | null };
  batch: { id: string; name: string; code: string } | null;
}

export type SubmissionStatus =
  | "PENDING"
  | "GRADED"
  | "RESUBMISSION_REQUESTED";

export interface AssignmentItem {
  id: string;
  courseId: string;
  title: string;
  instructions: string;
  attachmentUrl: string | null;
  maxScore: number;
  dueDate: string;
  allowResubmission: boolean;
  createdAt: string;
  _count?: { submissions: number };
}

export interface StudentSubmission {
  id: string;
  assignmentId: string;
  enrollmentId: string;
  githubRepo: string | null;
  liveDemoUrl: string | null;
  fileUrl: string | null;
  studentNotes: string | null;
  status: SubmissionStatus;
  score: number | null;
  feedback: string | null;
  gradedAt: string | null;
  submittedAt: string;
  assignment: {
    id: string;
    title: string;
    maxScore: number;
    dueDate: string;
    courseId: string;
  };
  gradedBy: { id: string; name: string } | null;
}

export interface QuizSummary {
  id: string;
  courseId: string;
  title: string;
  description: string | null;
  timeLimitMins: number;
  passScore: number;
  isPublished: boolean;
  _count?: { questions: number; attempts: number };
}

export interface QuizQuestionDetail {
  id: string;
  prompt: string;
  points: number;
  sortOrder: number;
  explanation?: string | null;
  options: {
    id: string;
    text: string;
    isCorrect?: boolean;
  }[];
}

export interface QuizDetail {
  id: string;
  courseId: string;
  title: string;
  description: string | null;
  timeLimitMins: number;
  passScore: number;
  isPublished: boolean;
  questions: QuizQuestionDetail[];
}

export interface QuizAttemptSummary {
  id: string;
  quizId: string;
  enrollmentId: string;
  score: number;
  passed: boolean;
  startedAt: string;
  completedAt: string;
}

export interface QuizAttemptResult {
  attempt: QuizAttemptSummary;
  xpAwarded: number;
  earnedPoints: number;
  totalPoints: number;
  breakdown: {
    questionId: string;
    selectedOptionId: string | null;
    correctOptionId: string | null;
    isCorrect: boolean;
    pointsEarned: number;
    explanation: string | null;
  }[];
}

export type MilestoneStatus = "SUBMITTED" | "APPROVED" | "CHANGES_REQUESTED";

export interface ProjectMilestoneSubmission {
  id: string;
  milestoneId: string;
  enrollmentId: string;
  repoUrl: string;
  prUrl: string | null;
  demoUrl: string | null;
  status: MilestoneStatus;
  reviewNotes: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  enrollment?: {
    id: string;
    batch: { id: string; name: string; code: string };
    user: { id: string; name: string; email: string; avatarUrl: string | null };
  };
}

export interface ProjectMilestoneItem {
  id: string;
  projectId: string;
  title: string;
  description: string;
  sortOrder: number;
  daysFromStart: number;
  submissions: ProjectMilestoneSubmission[];
}

export interface ProjectItem {
  id: string;
  bootcampId: string;
  title: string;
  description: string;
  rubric: string | null;
  milestones: ProjectMilestoneItem[];
}

export interface BadgeCatalogItem {
  id: string;
  code: string;
  name: string;
  description: string;
  iconUrl: string | null;
  xpBonus: number;
  unlocked: boolean;
  awardedAt: string | null;
}

export interface XpTransactionItem {
  id: string;
  amount: number;
  reason: string;
  createdAt: string;
}

export interface StudentGamificationProfile {
  enrollmentId: string;
  currentXP: number;
  currentStreakDays: number;
  lastActiveDate: string | null;
  earnedBadges: {
    id: string;
    code: string;
    name: string;
    description: string;
    iconUrl: string | null;
    xpBonus: number;
    awardedAt: string;
  }[];
  badgesCatalog: BadgeCatalogItem[];
  xpTransactions: XpTransactionItem[];
}

export interface LeaderboardEntry {
  rank: number;
  enrollmentId: string;
  userId: string;
  name: string;
  avatarUrl: string | null;
  isCurrentUser: boolean;
  currentXP: number;
  currentStreakDays: number;
  badges: {
    id: string;
    code: string;
    name: string;
    description: string;
    iconUrl: string | null;
  }[];
}

export interface IssuedCertificateRecord {
  id: string;
  enrollmentId: string;
  certificateCode: string;
  verificationHash: string;
  issuedAt: string;
}

export interface CertificateEligibilityReport {
  enrollmentId: string;
  isEligible: boolean;
  outstandingBalance: number;
  tuitionSettled: boolean;
  requirements: {
    mandatoryLessons: { satisfied: boolean; current: number; required: number };
    attendance: { satisfied: boolean; currentPct: number; requiredPct: number };
    assignments: { satisfied: boolean; currentPct: number; requiredPct: number };
    capstone: { satisfied: boolean; approved: number; required: number };
  };
  existingCertificate: IssuedCertificateRecord | null;
}

export type InvoiceStatus =
  | "UNPAID"
  | "PARTIALLY_PAID"
  | "PAID"
  | "CANCELLED";

export type PaymentMethod =
  | "STRIPE"
  | "BANK_TRANSFER"
  | "CASH"
  | "MOBILE_MONEY"
  | "OTHER";

export interface PaymentRecord {
  id: string;
  invoiceId: string;
  amount: number | string;
  paymentMethod: PaymentMethod;
  transactionRef: string | null;
  receiptNumber: string;
  paidAt: string;
}

export interface TuitionInvoice {
  id: string;
  enrollmentId: string;
  invoiceNumber: string;
  amount: number | string;
  paidAmount: number | string;
  dueDate: string;
  status: InvoiceStatus;
  createdAt: string;
  enrollment?: {
    id: string;
    user: { id: string; name: string; email: string };
    batch: {
      id: string;
      name: string;
      code: string;
      bootcamp: { id: string; title: string };
    };
  };
  payments: PaymentRecord[];
}

export interface InvoiceSummary {
  totalInvoiced: number;
  totalCollected: number;
  totalOutstanding: number;
}

export interface BatchSummary {
  id: string;
  bootcampId: string;
  name: string;
  code: string;
  startDate: string;
  endDate: string;
  maxStudents: number;
  isActive: boolean;
  bootcamp: {
    id: string;
    title: string;
    slug: string;
  };
  trainerAssignments: {
    id: string;
    userId: string;
    isLead: boolean;
    user: { id: string; name: string; email: string; avatarUrl: string | null };
  }[];
  _count: {
    enrollments: number;
    classSchedules: number;
  };
}

export interface TrainerPerformanceMetrics {
  assignedCoursesCount: number;
  assignedBatchesCount: number;
  studentsTrainedCount: number;
  scheduledClassesCount: number;
  completedClassesCount: number;
  scheduleAdherencePct: number;
  attendanceRecordingConsistencyPct: number;
  courseCompletionRatePct: number;
  gradedSubmissionsCount: number;
  pendingGradingCount: number;
  avgGradingTurnaroundHours: number;
  avgStudentScorePct: number;
  learningMaterialCount: number;
  ratingAverage: number;
  ratingCount: number;
}

export interface TrainerPerformanceReport {
  trainer: {
    id: string;
    name: string;
    email: string;
    avatarUrl: string | null;
    specialization: string | null;
  };
  metrics: TrainerPerformanceMetrics;
  period?: {
    startDate: string | null;
    endDate: string | null;
  };
}

export interface BatchStudentProgressItem {
  enrollmentId: string;
  student: { id: string; name: string; email: string; avatarUrl: string | null };
  status: EnrollmentStatus;
  metrics: ProgressMetrics;
  isEligibleForCompletion: boolean;
}

export interface ClassAttendanceRosterItem {
  enrollmentId: string;
  student: { id: string; name: string; email: string; avatarUrl: string | null };
  status: AttendanceStatus;
  joinTime: string | null;
  leaveTime: string | null;
  durationMinutes: number;
  remarks: string | null;
  markedAt: string | null;
  isRecorded: boolean;
}

export interface ClassAttendanceRosterResponse {
  classSchedule: {
    id: string;
    title: string;
    scheduledStart: string;
    scheduledEnd: string;
    batchId: string;
    batchCode: string;
  };
  roster: ClassAttendanceRosterItem[];
}

export interface BatchAttendanceSummaryResponse {
  batchId: string;
  batchName: string;
  batchCode: string;
  minAttendancePct: number;
  conductedClasses: number;
  averageAttendanceRate: number;
  students: {
    enrollmentId: string;
    student: { id: string; name: string; email: string; avatarUrl: string | null };
    present: number;
    late: number;
    absent: number;
    excused: number;
    attendanceRate: number;
    isAtRisk: boolean;
  }[];
}

export interface TrainerAssignmentSubmission {
  id: string;
  assignmentId: string;
  enrollmentId: string;
  githubRepo: string | null;
  liveDemoUrl: string | null;
  fileUrl: string | null;
  studentNotes: string | null;
  status: SubmissionStatus;
  score: number | null;
  feedback: string | null;
  gradedAt: string | null;
  submittedAt: string;
  enrollment: {
    id: string;
    user: { id: string; name: string; email: string; avatarUrl: string | null };
    batch: { id: string; name: string; code: string };
  };
  gradedBy: { id: string; name: string } | null;
}

export interface EwsAlertItem {
  id: string;
  enrollmentId: string;
  student: { id: string; name: string; email: string; avatarUrl: string | null };
  batch: {
    id: string;
    name: string;
    code: string;
    bootcampTitle: string;
  };
  riskScore: number;
  riskLevel: "LOW" | "MODERATE" | "CRITICAL";
  triggers: string[];
  isResolved: boolean;
  actionTaken: string | null;
  resolvedBy: { id: string; name: string } | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminBootcampItem {
  id: string;
  title: string;
  slug: string;
  description: string;
  objectives: string | null;
  requirements: string | null;
  durationWeeks: number;
  price: number | string;
  thumbnail: string | null;
  isPublished: boolean;
  minAttendancePct: number;
  minAssignmentAvgPct: number;
  requireCapstone: boolean;
  createdAt: string;
  _count: {
    courses: number;
    batches: number;
  };
}

export type ApplicationStatus =
  | "PENDING"
  | "REVIEWED"
  | "ACCEPTED"
  | "REJECTED";

export interface GuestApplicationDetail {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  bootcampId: string | null;
  motivation: string;
  status: ApplicationStatus;
  createdAt: string;
  bootcamp: { id: string; title: string; slug: string } | null;
}

export interface ReportStudentRow {
  enrollmentId: string;
  studentName: string;
  studentEmail: string;
  bootcampTitle: string;
  batchName: string;
  batchCode: string;
  status: string;
  attendanceRatePct: number;
  averageGradePct: number;
  lessonsCompleted: number;
  enrolledAt: string;
}

export interface PlatformAnalyticsReport {
  generatedAt: string;
  kpis: {
    totalRegisteredStudents: number;
    activeStudents: number;
    totalTrainers: number;
    activeBootcamps: number;
    totalCourses: number;
    totalBatches: number;
    averageAttendanceRatePct: number;
    averageStudentPerformancePct: number;
    courseCompletionRatePct: number;
  };
  enrollmentTrends: Array<{ month: string; count: number }>;
  rows: ReportStudentRow[];
}
