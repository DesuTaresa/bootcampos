import { MilestoneStatus, SubmissionStatus } from "@prisma/client";
import { z } from "zod";

const optionalUrl = z
  .string()
  .trim()
  .url("Must be a valid URL")
  .max(500)
  .nullable()
  .optional();

// ============================================================================
// ASSIGNMENTS & SUBMISSIONS
// ============================================================================

export const listByCourseQuerySchema = z.object({
  courseId: z.string().uuid("Valid courseId is required"),
});

export const createAssignmentSchema = z.object({
  courseId: z.string().uuid("Valid courseId is required"),
  title: z.string().trim().min(3).max(180),
  instructions: z.string().trim().min(10).max(10000),
  attachmentUrl: optionalUrl,
  maxScore: z.coerce.number().int().min(1).max(1000).default(100),
  dueDate: z.coerce.date(),
  allowResubmission: z.boolean().optional().default(true),
});

export const updateAssignmentSchema = createAssignmentSchema
  .omit({ courseId: true })
  .partial();

export const submitAssignmentSchema = z
  .object({
    githubRepo: optionalUrl,
    liveDemoUrl: optionalUrl,
    fileUrl: optionalUrl,
    studentNotes: z.string().trim().max(5000).nullable().optional(),
  })
  .refine(
    (d) =>
      Boolean(d.githubRepo || d.liveDemoUrl || d.fileUrl || d.studentNotes),
    {
      message:
        "Provide at least a GitHub repository URL, live demo URL, file URL, or notes.",
    }
  );

export const gradeSubmissionSchema = z.object({
  score: z.coerce.number().min(0, "Score cannot be negative"),
  feedback: z.string().trim().min(2).max(5000),
  status: z
    .enum([SubmissionStatus.GRADED, SubmissionStatus.RESUBMISSION_REQUESTED])
    .optional()
    .default(SubmissionStatus.GRADED),
});

// ============================================================================
// QUIZZES
// ============================================================================

const quizOptionInputSchema = z.object({
  text: z.string().trim().min(1).max(500),
  isCorrect: z.boolean().default(false),
});

const quizQuestionInputSchema = z
  .object({
    prompt: z.string().trim().min(3).max(2000),
    explanation: z.string().trim().max(2000).nullable().optional(),
    points: z.coerce.number().int().min(1).max(100).default(10),
    sortOrder: z.coerce.number().int().min(0).default(0),
    options: z.array(quizOptionInputSchema).min(2).max(8),
  })
  .refine((q) => q.options.some((o) => o.isCorrect), {
    message: "Each question must have at least one correct option.",
  });

export const createQuizSchema = z.object({
  courseId: z.string().uuid("Valid courseId is required"),
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().max(2000).nullable().optional(),
  timeLimitMins: z.coerce.number().int().min(1).max(240).default(30),
  passScore: z.coerce.number().int().min(1).max(100).default(70),
  isPublished: z.boolean().optional().default(true),
  questions: z.array(quizQuestionInputSchema).min(1).max(100),
});

export const submitQuizAttemptSchema = z.object({
  startedAt: z.coerce.date().optional(),
  answers: z
    .array(
      z.object({
        questionId: z.string().uuid(),
        selectedOptionId: z.string().uuid(),
      })
    )
    .min(1, "At least one answer is required"),
});

// ============================================================================
// PROJECTS & MILESTONES
// ============================================================================

export const listByBootcampQuerySchema = z.object({
  bootcampId: z.string().uuid("Valid bootcampId is required"),
});

export const createProjectSchema = z.object({
  bootcampId: z.string().uuid("Valid bootcampId is required"),
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().min(10).max(5000),
  rubric: z.string().trim().max(5000).nullable().optional(),
  milestones: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(180),
        description: z.string().trim().min(5).max(3000),
        sortOrder: z.coerce.number().int().min(0).default(0),
        daysFromStart: z.coerce.number().int().min(1).max(365).default(14),
      })
    )
    .min(1, "At least one project milestone is required")
    .max(20),
});

export const submitMilestoneSchema = z.object({
  repoUrl: z.string().trim().url("Valid GitHub repository URL is required").max(500),
  prUrl: optionalUrl,
  demoUrl: optionalUrl,
});

export const reviewMilestoneSchema = z.object({
  status: z.enum([
    MilestoneStatus.APPROVED,
    MilestoneStatus.CHANGES_REQUESTED,
  ]),
  reviewNotes: z.string().trim().min(2).max(5000),
});

export type CreateAssignmentInput = z.infer<typeof createAssignmentSchema>;
export type UpdateAssignmentInput = z.infer<typeof updateAssignmentSchema>;
export type SubmitAssignmentInput = z.infer<typeof submitAssignmentSchema>;
export type GradeSubmissionInput = z.infer<typeof gradeSubmissionSchema>;
export type CreateQuizInput = z.infer<typeof createQuizSchema>;
export type SubmitQuizAttemptInput = z.infer<typeof submitQuizAttemptSchema>;
export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type SubmitMilestoneInput = z.infer<typeof submitMilestoneSchema>;
export type ReviewMilestoneInput = z.infer<typeof reviewMilestoneSchema>;
