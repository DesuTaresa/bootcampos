"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Award,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  FileCode,
  FileText,
  GraduationCap,
  HelpCircle,
  Send,
  Sparkles,
  XCircle,
} from "lucide-react";
import { apiGet, apiPost, ApiClientError } from "@/lib/api";
import { useStudentEnrollment } from "@/lib/useStudentEnrollment";
import {
  formatDate,
  formatDateTime,
  getStatusBadgeVariant,
} from "@/lib/utils";
import {
  AssignmentItem,
  LmsCourseItem,
  QuizAttemptResult,
  QuizAttemptSummary,
  QuizDetail,
  QuizSummary,
  StudentSubmission,
} from "@/types/api";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  EmptyState,
  ErrorBanner,
  LoadingCardSkeleton,
  LoadingSpinner,
} from "@/components/ui/states";

type ActiveTab = "assignments" | "quizzes" | "transcript";

interface AssignmentWithCourse extends AssignmentItem {
  courseTitle: string;
}

interface QuizWithCourse extends QuizSummary {
  courseTitle: string;
  attempts: QuizAttemptSummary[];
}

export default function StudentAssessmentsPage() {
  const {
    activeEnrollment,
    loading: enrollmentLoading,
    error: enrollmentError,
    reload: reloadEnrollments,
  } = useStudentEnrollment();

  const [activeTab, setActiveTab] = useState<ActiveTab>("assignments");
  const [assignments, setAssignments] = useState<AssignmentWithCourse[]>([]);
  const [submissions, setSubmissions] = useState<StudentSubmission[]>([]);
  const [quizzes, setQuizzes] = useState<QuizWithCourse[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [xpBanner, setXpBanner] = useState<string | null>(null);

  // Assignment submission modal state
  const [submitModalAssignment, setSubmitModalAssignment] =
    useState<AssignmentWithCourse | null>(null);
  const [githubRepo, setGithubRepo] = useState("");
  const [liveDemoUrl, setLiveDemoUrl] = useState("");
  const [fileUrl, setFileUrl] = useState("");
  const [studentNotes, setStudentNotes] = useState("");
  const [submittingAssignment, setSubmittingAssignment] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Quiz runner modal state
  const [quizRunnerOpen, setQuizRunnerOpen] = useState(false);
  const [quizLoading, setQuizLoading] = useState(false);
  const [activeQuiz, setActiveQuiz] = useState<QuizDetail | null>(null);
  const [quizStartedAt, setQuizStartedAt] = useState<string>("");
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const [selectedAnswers, setSelectedAnswers] = useState<
    Record<string, string>
  >({});
  const [submittingQuiz, setSubmittingQuiz] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);
  const [quizResult, setQuizResult] = useState<QuizAttemptResult | null>(null);

  const loadAssessmentsData = useCallback(async () => {
    if (!activeEnrollment) return;
    setLoading(true);
    setError(null);
    try {
      const [coursesRes, subsRes] = await Promise.all([
        apiGet<{ courses: LmsCourseItem[] }>(
          `/api/courses?bootcampId=${activeEnrollment.batch.bootcampId}`
        ),
        apiGet<{ submissions: StudentSubmission[] }>("/api/submissions/mine"),
      ]);

      const courses = coursesRes.data.courses;
      setSubmissions(subsRes.data.submissions);

      const perCourseResults = await Promise.all(
        courses.map(async (course) => {
          const [assignRes, quizRes] = await Promise.all([
            apiGet<{ assignments: AssignmentItem[] }>(
              `/api/assignments?courseId=${course.id}`
            ),
            apiGet<{ quizzes: QuizSummary[] }>(
              `/api/quizzes?courseId=${course.id}`
            ),
          ]);

          const courseAssignments: AssignmentWithCourse[] =
            assignRes.data.assignments.map((a) => ({
              ...a,
              courseTitle: course.title,
            }));

          const courseQuizzes: QuizWithCourse[] = await Promise.all(
            quizRes.data.quizzes.map(async (q) => {
              try {
                const attRes = await apiGet<{ attempts: QuizAttemptSummary[] }>(
                  `/api/quizzes/${q.id}/attempts`
                );
                return {
                  ...q,
                  courseTitle: course.title,
                  attempts: attRes.data.attempts,
                };
              } catch {
                return {
                  ...q,
                  courseTitle: course.title,
                  attempts: [],
                };
              }
            })
          );

          return { courseAssignments, courseQuizzes };
        })
      );

      setAssignments(perCourseResults.flatMap((r) => r.courseAssignments));
      setQuizzes(perCourseResults.flatMap((r) => r.courseQuizzes));
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load assignments and quizzes."
      );
    } finally {
      setLoading(false);
    }
  }, [activeEnrollment]);

  useEffect(() => {
    if (activeEnrollment) {
      void loadAssessmentsData();
    }
  }, [activeEnrollment, loadAssessmentsData]);

  // Countdown timer inside Quiz Runner
  useEffect(() => {
    if (!quizRunnerOpen || !activeQuiz || quizResult || remainingSeconds <= 0) {
      return;
    }
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [quizRunnerOpen, activeQuiz, quizResult, remainingSeconds]);

  const submissionByAssignmentId = useMemo(() => {
    const map = new Map<string, StudentSubmission>();
    if (!activeEnrollment) return map;
    for (const sub of submissions) {
      if (sub.enrollmentId === activeEnrollment.id && !map.has(sub.assignmentId)) {
        map.set(sub.assignmentId, sub);
      }
    }
    return map;
  }, [submissions, activeEnrollment]);

  const openSubmitModal = (assignment: AssignmentWithCourse) => {
    const existing = submissionByAssignmentId.get(assignment.id);
    setSubmitModalAssignment(assignment);
    setGithubRepo(existing?.githubRepo || "");
    setLiveDemoUrl(existing?.liveDemoUrl || "");
    setFileUrl(existing?.fileUrl || "");
    setStudentNotes(existing?.studentNotes || "");
    setSubmitError(null);
  };

  const handleAssignmentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submitModalAssignment) return;
    setSubmitError(null);

    if (
      !githubRepo.trim() &&
      !liveDemoUrl.trim() &&
      !fileUrl.trim() &&
      !studentNotes.trim()
    ) {
      setSubmitError(
        "Provide at least a GitHub repository URL, live demo URL, file URL, or notes."
      );
      return;
    }

    setSubmittingAssignment(true);
    try {
      const res = await apiPost<{
        submission: StudentSubmission;
        xpAwarded: number;
      }>(`/api/assignments/${submitModalAssignment.id}/submit`, {
        ...(githubRepo.trim() ? { githubRepo: githubRepo.trim() } : {}),
        ...(liveDemoUrl.trim() ? { liveDemoUrl: liveDemoUrl.trim() } : {}),
        ...(fileUrl.trim() ? { fileUrl: fileUrl.trim() } : {}),
        ...(studentNotes.trim() ? { studentNotes: studentNotes.trim() } : {}),
      });

      setSubmitModalAssignment(null);
      if (res.data.xpAwarded > 0) {
        setXpBanner(
          `Assignment submitted! +${res.data.xpAwarded} XP awarded to your profile.`
        );
      } else {
        setXpBanner("Assignment updated and submitted for trainer review.");
      }
      await loadAssessmentsData();
    } catch (err) {
      if (err instanceof ApiClientError) {
        const detail = err.details?.map((d) => d.message).join(" ");
        setSubmitError(detail || err.message);
      } else {
        setSubmitError("Failed to submit assignment.");
      }
    } finally {
      setSubmittingAssignment(false);
    }
  };

  const openQuizRunner = async (quizSummary: QuizWithCourse) => {
    setQuizRunnerOpen(true);
    setQuizLoading(true);
    setQuizError(null);
    setQuizResult(null);
    setSelectedAnswers({});
    setActiveQuiz(null);
    try {
      const res = await apiGet<{ quiz: QuizDetail }>(
        `/api/quizzes/${quizSummary.id}`
      );
      setActiveQuiz(res.data.quiz);
      setQuizStartedAt(new Date().toISOString());
      setRemainingSeconds(res.data.quiz.timeLimitMins * 60);
    } catch (err) {
      setQuizError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load quiz questions."
      );
    } finally {
      setQuizLoading(false);
    }
  };

  const handleSubmitQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeQuiz) return;
    setQuizError(null);

    const answers = Object.entries(selectedAnswers).map(
      ([questionId, selectedOptionId]) => ({
        questionId,
        selectedOptionId,
      })
    );

    if (answers.length === 0) {
      setQuizError("Please answer at least one question before submitting.");
      return;
    }

    setSubmittingQuiz(true);
    try {
      const res = await apiPost<QuizAttemptResult>(
        `/api/quizzes/${activeQuiz.id}/attempt`,
        {
          startedAt: quizStartedAt,
          answers,
        }
      );
      setQuizResult(res.data);
      if (res.data.xpAwarded > 0) {
        setXpBanner(
          `Passed "${activeQuiz.title}"! +${res.data.xpAwarded} XP awarded.`
        );
      }
      await loadAssessmentsData();
    } catch (err) {
      if (err instanceof ApiClientError) {
        const detail = err.details?.map((d) => d.message).join(" ");
        setQuizError(detail || err.message);
      } else {
        setQuizError("Unable to grade quiz attempt.");
      }
    } finally {
      setSubmittingQuiz(false);
    }
  };

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const enrollmentSubmissions = useMemo(() => {
    if (!activeEnrollment) return [];
    return submissions.filter((s) => s.enrollmentId === activeEnrollment.id);
  }, [submissions, activeEnrollment]);

  const gradedAssignments = enrollmentSubmissions.filter(
    (s) => s.score !== null
  );
  const avgAssignmentPct =
    gradedAssignments.length > 0
      ? Math.round(
          gradedAssignments.reduce(
            (sum, s) =>
              sum +
              (s.assignment.maxScore > 0
                ? ((s.score ?? 0) / s.assignment.maxScore) * 100
                : 0),
            0
          ) / gradedAssignments.length
        )
      : null;

  const allQuizAttempts = useMemo(
    () =>
      quizzes.flatMap((q) =>
        q.attempts.map((att) => ({
          ...att,
          quizTitle: q.title,
          courseTitle: q.courseTitle,
          passScore: q.passScore,
        }))
      ),
    [quizzes]
  );

  return (
    <DashboardShell allowedRoles={["STUDENT"]}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            Assessments & Grades
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Assignments, Quizzes & Transcript
          </h1>
          {activeEnrollment && (
            <p className="mt-1 text-sm text-muted-foreground">
              {activeEnrollment.batch.bootcamp.title} ({activeEnrollment.batch.code})
            </p>
          )}
        </div>
        <Link href="/student">
          <Button variant="outline" size="sm">
            Back to Learning Hub
          </Button>
        </Link>
      </div>

      {enrollmentError && (
        <ErrorBanner message={enrollmentError} onRetry={() => void reloadEnrollments()} />
      )}

      {xpBanner && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>{xpBanner}</span>
        </div>
      )}

      {enrollmentLoading || (loading && assignments.length === 0 && quizzes.length === 0) ? (
        <LoadingCardSkeleton count={3} />
      ) : !activeEnrollment ? (
        <EmptyState
          title="No Enrolled Cohort"
          description="Assignments and quizzes unlock once you are enrolled in an active cohort batch."
          action={
            <Link href="/#programs">
              <Button>Browse Bootcamps</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          {error && (
            <ErrorBanner message={error} onRetry={() => void loadAssessmentsData()} />
          )}

          {/* Tab Bar */}
          <div className="flex flex-wrap gap-2 border-b pb-3">
            <Button
              type="button"
              size="sm"
              variant={activeTab === "assignments" ? "default" : "outline"}
              onClick={() => setActiveTab("assignments")}
              className="gap-1.5"
            >
              <FileCode className="h-4 w-4" />
              <span>Assignments ({assignments.length})</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant={activeTab === "quizzes" ? "default" : "outline"}
              onClick={() => setActiveTab("quizzes")}
              className="gap-1.5"
            >
              <HelpCircle className="h-4 w-4" />
              <span>Quizzes ({quizzes.length})</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant={activeTab === "transcript" ? "default" : "outline"}
              onClick={() => setActiveTab("transcript")}
              className="gap-1.5"
            >
              <GraduationCap className="h-4 w-4" />
              <span>Grades & Transcript</span>
            </Button>
          </div>

          {/* ASSIGNMENTS TAB */}
          {activeTab === "assignments" && (
            <>
              {assignments.length === 0 ? (
                <EmptyState
                  title="No Assignments Published"
                  description="Your course instructors have not posted assignments yet."
                />
              ) : (
                <div className="grid gap-5 lg:grid-cols-2">
                  {assignments.map((assignment) => {
                    const sub = submissionByAssignmentId.get(assignment.id);
                    const isOverdue =
                      !sub && new Date(assignment.dueDate) < new Date();
                    const canSubmit =
                      !sub ||
                      assignment.allowResubmission ||
                      sub.status === "RESUBMISSION_REQUESTED";

                    return (
                      <Card key={assignment.id} className="flex flex-col justify-between">
                        <div>
                          <CardHeader>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <Badge variant="outline">
                                {assignment.courseTitle}
                              </Badge>
                              {sub ? (
                                <Badge variant={getStatusBadgeVariant(sub.status)}>
                                  {sub.status.replace(/_/g, " ")}
                                </Badge>
                              ) : isOverdue ? (
                                <Badge variant="destructive">OVERDUE</Badge>
                              ) : (
                                <Badge variant="secondary">NOT SUBMITTED</Badge>
                              )}
                            </div>

                            <CardTitle className="pt-2 text-lg">
                              {assignment.title}
                            </CardTitle>
                            <CardDescription className="flex flex-wrap items-center gap-3 text-xs">
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="h-3.5 w-3.5 text-primary" />
                                Due {formatDateTime(assignment.dueDate)}
                              </span>
                              <span className="font-semibold text-foreground">
                                Max {assignment.maxScore} pts
                              </span>
                            </CardDescription>
                          </CardHeader>

                          <CardContent className="space-y-4">
                            <p className="whitespace-pre-wrap rounded-lg border bg-muted/20 p-3 text-xs leading-relaxed text-foreground">
                              {assignment.instructions}
                            </p>

                            {assignment.attachmentUrl && (
                              <a
                                href={assignment.attachmentUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                              >
                                <FileText className="h-3.5 w-3.5" />
                                <span>Starter Files / Spec Attachment</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}

                            {sub && (
                              <div className="rounded-lg border bg-muted/30 p-3 space-y-2 text-xs">
                                <div className="flex items-center justify-between">
                                  <span className="font-semibold text-foreground">
                                    Submitted {formatDateTime(sub.submittedAt)}
                                  </span>
                                  {sub.score !== null && (
                                    <span className="font-bold text-primary">
                                      Score: {sub.score} / {assignment.maxScore}
                                    </span>
                                  )}
                                </div>

                                <div className="flex flex-wrap gap-3 text-primary">
                                  {sub.githubRepo && (
                                    <a
                                      href={sub.githubRepo}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 hover:underline"
                                    >
                                      GitHub Repo <ExternalLink className="h-3 w-3" />
                                    </a>
                                  )}
                                  {sub.liveDemoUrl && (
                                    <a
                                      href={sub.liveDemoUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 hover:underline"
                                    >
                                      Live Demo <ExternalLink className="h-3 w-3" />
                                    </a>
                                  )}
                                  {sub.fileUrl && (
                                    <a
                                      href={sub.fileUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 hover:underline"
                                    >
                                      File Link <ExternalLink className="h-3 w-3" />
                                    </a>
                                  )}
                                </div>

                                {sub.feedback && (
                                  <p className="border-t pt-2 text-muted-foreground">
                                    <span className="font-semibold text-foreground">
                                      Trainer Feedback:{" "}
                                    </span>
                                    {sub.feedback}
                                  </p>
                                )}
                              </div>
                            )}
                          </CardContent>
                        </div>

                        <div className="border-t px-6 py-4 flex items-center justify-between gap-3">
                          <span className="text-[11px] text-muted-foreground">
                            {assignment.allowResubmission
                              ? "Resubmissions allowed (+50 XP)"
                              : "Single submission (+50 XP)"}
                          </span>

                          {canSubmit ? (
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => openSubmitModal(assignment)}
                              className="gap-1.5"
                            >
                              <Send className="h-3.5 w-3.5" />
                              <span>
                                {sub ? "Resubmit Work" : "Submit Work"}
                              </span>
                            </Button>
                          ) : (
                            <Badge variant="outline">Locked</Badge>
                          )}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* QUIZZES TAB */}
          {activeTab === "quizzes" && (
            <>
              {quizzes.length === 0 ? (
                <EmptyState
                  title="No Published Quizzes"
                  description="Course quizzes will appear here once published by your trainer."
                />
              ) : (
                <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {quizzes.map((quiz) => {
                    const bestScore =
                      quiz.attempts.length > 0
                        ? Math.max(...quiz.attempts.map((a) => a.score))
                        : null;
                    const hasPassed = quiz.attempts.some((a) => a.passed);

                    return (
                      <Card key={quiz.id} className="flex flex-col justify-between">
                        <div>
                          <CardHeader>
                            <div className="flex items-center justify-between gap-2">
                              <Badge variant="outline">{quiz.courseTitle}</Badge>
                              {hasPassed ? (
                                <Badge variant="success">PASSED</Badge>
                              ) : quiz.attempts.length > 0 ? (
                                <Badge variant="warning">ATTEMPTED</Badge>
                              ) : (
                                <Badge variant="secondary">NEW</Badge>
                              )}
                            </div>
                            <CardTitle className="pt-2 text-lg">
                              {quiz.title}
                            </CardTitle>
                            {quiz.description && (
                              <CardDescription className="text-xs">
                                {quiz.description}
                              </CardDescription>
                            )}
                          </CardHeader>

                          <CardContent className="space-y-2 text-xs text-muted-foreground">
                            <div className="flex items-center justify-between">
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-3.5 w-3.5 text-primary" />
                                Time limit:
                              </span>
                              <span className="font-semibold text-foreground">
                                {quiz.timeLimitMins} mins
                              </span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="inline-flex items-center gap-1">
                                <ClipboardCheck className="h-3.5 w-3.5 text-primary" />
                                Questions:
                              </span>
                              <span className="font-semibold text-foreground">
                                {quiz._count?.questions ?? "—"}
                              </span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span>Pass threshold:</span>
                              <span className="font-semibold text-foreground">
                                {quiz.passScore}%
                              </span>
                            </div>
                            {bestScore !== null && (
                              <div className="flex items-center justify-between border-t pt-2">
                                <span>Best score ({quiz.attempts.length} attempts):</span>
                                <span className="font-bold text-primary">
                                  {bestScore}%
                                </span>
                              </div>
                            )}
                          </CardContent>
                        </div>

                        <div className="border-t px-6 py-4">
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => void openQuizRunner(quiz)}
                            className="w-full gap-1.5"
                          >
                            <Award className="h-4 w-4" />
                            <span>
                              {quiz.attempts.length > 0
                                ? "Retake Quiz (+50 XP on 1st Pass)"
                                : "Start Quiz"}
                            </span>
                          </Button>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* TRANSCRIPT TAB */}
          {activeTab === "transcript" && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-3">
                <Card>
                  <CardHeader className="pb-2">
                    <CardDescription className="text-xs uppercase font-semibold">
                      Graded Assignments
                    </CardDescription>
                    <CardTitle className="text-2xl font-extrabold">
                      {gradedAssignments.length}
                    </CardTitle>
                  </CardHeader>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardDescription className="text-xs uppercase font-semibold">
                      Assignment Average
                    </CardDescription>
                    <CardTitle className="text-2xl font-extrabold text-primary">
                      {avgAssignmentPct !== null ? `${avgAssignmentPct}%` : "N/A"}
                    </CardTitle>
                  </CardHeader>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardDescription className="text-xs uppercase font-semibold">
                      Quiz Attempts Passed
                    </CardDescription>
                    <CardTitle className="text-2xl font-extrabold">
                      {allQuizAttempts.filter((a) => a.passed).length} /{" "}
                      {allQuizAttempts.length}
                    </CardTitle>
                  </CardHeader>
                </Card>
              </div>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    Assignment Grades & Feedback
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {enrollmentSubmissions.length === 0 ? (
                    <p className="py-6 text-center text-xs text-muted-foreground">
                      No assignment submissions recorded yet.
                    </p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Assignment</TableHead>
                          <TableHead>Submitted</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Score</TableHead>
                          <TableHead>Trainer Feedback</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {enrollmentSubmissions.map((sub) => (
                          <TableRow key={sub.id}>
                            <TableCell className="font-medium text-foreground">
                              {sub.assignment.title}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {formatDate(sub.submittedAt)}
                            </TableCell>
                            <TableCell>
                              <Badge variant={getStatusBadgeVariant(sub.status)}>
                                {sub.status.replace(/_/g, " ")}
                              </Badge>
                            </TableCell>
                            <TableCell className="font-semibold">
                              {sub.score !== null
                                ? `${sub.score} / ${sub.assignment.maxScore}`
                                : "Pending"}
                            </TableCell>
                            <TableCell className="max-w-xs text-xs text-muted-foreground">
                              {sub.feedback || "—"}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    Quiz Attempt History
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {allQuizAttempts.length === 0 ? (
                    <p className="py-6 text-center text-xs text-muted-foreground">
                      No quiz attempts completed yet.
                    </p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Quiz</TableHead>
                          <TableHead>Course</TableHead>
                          <TableHead>Completed</TableHead>
                          <TableHead>Score</TableHead>
                          <TableHead>Outcome</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {allQuizAttempts.map((att) => (
                          <TableRow key={att.id}>
                            <TableCell className="font-medium text-foreground">
                              {att.quizTitle}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {att.courseTitle}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {formatDateTime(att.completedAt)}
                            </TableCell>
                            <TableCell className="font-bold">
                              {att.score}%{" "}
                              <span className="font-normal text-xs text-muted-foreground">
                                (pass {att.passScore}%)
                              </span>
                            </TableCell>
                            <TableCell>
                              <Badge variant={att.passed ? "success" : "destructive"}>
                                {att.passed ? "PASSED" : "TRY AGAIN"}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      )}

      {/* Assignment Submission Modal */}
      <Modal
        open={Boolean(submitModalAssignment)}
        onClose={() => setSubmitModalAssignment(null)}
        title={
          submitModalAssignment
            ? `Submit: ${submitModalAssignment.title}`
            : "Submit Assignment"
        }
        description="Provide at least one repository URL, demo link, file URL, or solution notes."
      >
        <form onSubmit={handleAssignmentSubmit} className="space-y-4">
          {submitError && <ErrorBanner message={submitError} />}

          <div className="space-y-1.5">
            <label
              htmlFor="assign-github"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              GitHub Repository URL
            </label>
            <Input
              id="assign-github"
              type="url"
              placeholder="https://github.com/username/project-repo"
              value={githubRepo}
              onChange={(e) => setGithubRepo(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="assign-demo"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Live Demo URL
            </label>
            <Input
              id="assign-demo"
              type="url"
              placeholder="https://my-app.vercel.app"
              value={liveDemoUrl}
              onChange={(e) => setLiveDemoUrl(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="assign-file"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Document / Archive URL
            </label>
            <Input
              id="assign-file"
              type="url"
              placeholder="https://drive.google.com/..."
              value={fileUrl}
              onChange={(e) => setFileUrl(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="assign-notes"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Submission Notes
            </label>
            <Textarea
              id="assign-notes"
              rows={3}
              placeholder="Share implementation highlights or setup instructions..."
              value={studentNotes}
              onChange={(e) => setStudentNotes(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setSubmitModalAssignment(null)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submittingAssignment}>
              {submittingAssignment ? "Submitting..." : "Submit Deliverable"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Interactive Quiz Runner Modal */}
      <Modal
        open={quizRunnerOpen}
        onClose={() => setQuizRunnerOpen(false)}
        title={activeQuiz ? activeQuiz.title : "Quiz Runner"}
        description={
          activeQuiz && !quizResult
            ? `Pass score: ${activeQuiz.passScore}% · Time remaining: ${formatTimer(remainingSeconds)}`
            : quizResult
            ? "Auto-graded results & explanations"
            : undefined
        }
      >
        {quizLoading ? (
          <LoadingSpinner label="Loading quiz questions..." />
        ) : quizError && !activeQuiz ? (
          <ErrorBanner message={quizError} />
        ) : quizResult && activeQuiz ? (
          <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1">
            <div
              className={`rounded-xl border p-4 text-center ${
                quizResult.attempt.passed
                  ? "border-emerald-500/40 bg-emerald-500/10"
                  : "border-amber-500/40 bg-amber-500/10"
              }`}
            >
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                Your Score
              </p>
              <p className="mt-1 text-3xl font-extrabold text-foreground">
                {quizResult.attempt.score}%
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {quizResult.earnedPoints} / {quizResult.totalPoints} points ·{" "}
                {quizResult.attempt.passed ? "PASSED" : "BELOW PASS SCORE"}
                {quizResult.xpAwarded > 0 && ` · +${quizResult.xpAwarded} XP!`}
              </p>
            </div>

            <div className="space-y-3">
              {activeQuiz.questions.map((q, idx) => {
                const item = quizResult.breakdown.find(
                  (b) => b.questionId === q.id
                );
                const selectedOpt = q.options.find(
                  (o) => o.id === item?.selectedOptionId
                );
                const correctOpt = q.options.find(
                  (o) => o.id === item?.correctOptionId
                );

                return (
                  <div key={q.id} className="rounded-lg border p-3 text-xs space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-foreground">
                        {idx + 1}. {q.prompt}
                      </p>
                      {item?.isCorrect ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                      ) : (
                        <XCircle className="h-4 w-4 shrink-0 text-destructive" />
                      )}
                    </div>
                    <p className="text-muted-foreground">
                      Your answer:{" "}
                      <span className="font-medium text-foreground">
                        {selectedOpt?.text || "Not answered"}
                      </span>
                    </p>
                    {!item?.isCorrect && correctOpt && (
                      <p className="text-emerald-600 dark:text-emerald-400">
                        Correct answer: {correctOpt.text}
                      </p>
                    )}
                    {item?.explanation && (
                      <p className="border-t pt-1.5 text-muted-foreground">
                        {item.explanation}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end pt-2">
              <Button type="button" onClick={() => setQuizRunnerOpen(false)}>
                Close Results
              </Button>
            </div>
          </div>
        ) : activeQuiz ? (
          <form
            onSubmit={handleSubmitQuiz}
            className="max-h-[70vh] space-y-4 overflow-y-auto pr-1"
          >
            {quizError && <ErrorBanner message={quizError} />}

            {activeQuiz.questions.map((q, idx) => (
              <div key={q.id} className="rounded-xl border bg-muted/20 p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-foreground">
                    {idx + 1}. {q.prompt}
                  </p>
                  <Badge variant="outline" className="shrink-0 text-[10px]">
                    {q.points} pts
                  </Badge>
                </div>

                <div className="space-y-1.5">
                  {q.options.map((opt) => {
                    const checked = selectedAnswers[q.id] === opt.id;
                    return (
                      <label
                        key={opt.id}
                        className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-xs transition-colors ${
                          checked
                            ? "border-primary bg-primary/10 text-foreground"
                            : "border-border bg-background hover:bg-muted/40"
                        }`}
                      >
                        <input
                          type="radio"
                          name={`question-${q.id}`}
                          value={opt.id}
                          checked={checked}
                          onChange={() =>
                            setSelectedAnswers((prev) => ({
                              ...prev,
                              [q.id]: opt.id,
                            }))
                          }
                          className="accent-primary"
                        />
                        <span>{opt.text}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}

            <div className="flex items-center justify-between border-t pt-3">
              <span className="text-xs text-muted-foreground">
                Answered {Object.keys(selectedAnswers).length} of{" "}
                {activeQuiz.questions.length}
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setQuizRunnerOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={submittingQuiz}>
                  {submittingQuiz ? "Grading..." : "Submit Attempt"}
                </Button>
              </div>
            </div>
          </form>
        ) : null}
      </Modal>
    </DashboardShell>
  );
}
