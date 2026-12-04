"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  FileCode,
  FolderKanban,
  GitBranch,
  GitPullRequest,
  Globe,
  Plus,
  Sparkles,
} from "lucide-react";
import { apiGet, apiPost, ApiClientError } from "@/lib/api";
import { useTrainerBatch } from "@/lib/useTrainerBatch";
import { formatDateTime, getStatusBadgeVariant } from "@/lib/utils";
import {
  AssignmentItem,
  LmsCourseItem,
  ProjectItem,
  ProjectMilestoneSubmission,
  TrainerAssignmentSubmission,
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
import { Input, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import {
  EmptyState,
  ErrorBanner,
  LoadingCardSkeleton,
} from "@/components/ui/states";

type ActiveTab = "assignments" | "projects";

export default function TrainerSubmissionsPage() {
  const {
    batches,
    activeBatch,
    setActiveBatchId,
    loading: batchesLoading,
    error: batchesError,
    reload: reloadBatches,
  } = useTrainerBatch();

  const [activeTab, setActiveTab] = useState<ActiveTab>("assignments");
  const [courses, setCourses] = useState<LmsCourseItem[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [assignments, setAssignments] = useState<AssignmentItem[]>([]);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState("");
  const [submissions, setSubmissions] = useState<TrainerAssignmentSubmission[]>(
    []
  );
  const [projects, setProjects] = useState<ProjectItem[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create Assignment Modal
  const [createAssignOpen, setCreateAssignOpen] = useState(false);
  const [newAssignTitle, setNewAssignTitle] = useState("");
  const [newAssignInstructions, setNewAssignInstructions] = useState("");
  const [newAssignDueDate, setNewAssignDueDate] = useState("");
  const [newAssignMaxScore, setNewAssignMaxScore] = useState("100");
  const [creatingAssign, setCreatingAssign] = useState(false);

  // Grade Assignment Submission Modal
  const [gradingSub, setGradingSub] =
    useState<TrainerAssignmentSubmission | null>(null);
  const [gradeScore, setGradeScore] = useState("");
  const [gradeStatus, setGradeStatus] = useState<
    "GRADED" | "RESUBMISSION_REQUESTED"
  >("GRADED");
  const [gradeFeedback, setGradeFeedback] = useState("");
  const [gradingSaving, setGradingSaving] = useState(false);

  // Review Milestone Modal
  const [reviewingMsSub, setReviewingMsSub] =
    useState<ProjectMilestoneSubmission | null>(null);
  const [msStatus, setMsStatus] = useState<"APPROVED" | "CHANGES_REQUESTED">(
    "APPROVED"
  );
  const [msReviewNotes, setMsReviewNotes] = useState("");
  const [msSaving, setMsSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const loadCoursesAndProjects = useCallback(async () => {
    if (!activeBatch) return;
    setLoading(true);
    setError(null);
    try {
      const [coursesRes, projRes] = await Promise.all([
        apiGet<{ courses: LmsCourseItem[] }>(
          `/api/courses?bootcampId=${activeBatch.bootcampId}`
        ),
        apiGet<{ projects: ProjectItem[] }>(
          `/api/projects?bootcampId=${activeBatch.bootcampId}`
        ),
      ]);
      setCourses(coursesRes.data.courses);
      setProjects(projRes.data.projects);
      setSelectedCourseId((prev) =>
        prev && coursesRes.data.courses.some((c) => c.id === prev)
          ? prev
          : coursesRes.data.courses[0]?.id || ""
      );
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load courses and projects."
      );
    } finally {
      setLoading(false);
    }
  }, [activeBatch]);

  const loadAssignmentsForCourse = useCallback(async (courseId: string) => {
    if (!courseId) {
      setAssignments([]);
      setSelectedAssignmentId("");
      return;
    }
    try {
      const res = await apiGet<{ assignments: AssignmentItem[] }>(
        `/api/assignments?courseId=${courseId}`
      );
      setAssignments(res.data.assignments);
      setSelectedAssignmentId((prev) =>
        prev && res.data.assignments.some((a) => a.id === prev)
          ? prev
          : res.data.assignments[0]?.id || ""
      );
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load assignments."
      );
    }
  }, []);

  const loadAssignmentSubmissions = useCallback(async (assignmentId: string) => {
    if (!assignmentId) {
      setSubmissions([]);
      return;
    }
    try {
      const res = await apiGet<{ submissions: TrainerAssignmentSubmission[] }>(
        `/api/assignments/${assignmentId}/submissions`
      );
      setSubmissions(res.data.submissions);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load student submissions."
      );
    }
  }, []);

  useEffect(() => {
    if (activeBatch) {
      void loadCoursesAndProjects();
    }
  }, [activeBatch, loadCoursesAndProjects]);

  useEffect(() => {
    if (selectedCourseId) {
      void loadAssignmentsForCourse(selectedCourseId);
    } else {
      setAssignments([]);
    }
  }, [selectedCourseId, loadAssignmentsForCourse]);

  useEffect(() => {
    if (selectedAssignmentId) {
      void loadAssignmentSubmissions(selectedAssignmentId);
    } else {
      setSubmissions([]);
    }
  }, [selectedAssignmentId, loadAssignmentSubmissions]);

  const selectedAssignment =
    assignments.find((a) => a.id === selectedAssignmentId) || null;

  const openCreateAssignment = () => {
    const due = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    setNewAssignTitle("");
    setNewAssignInstructions("");
    setNewAssignMaxScore("100");
    setNewAssignDueDate(due.toISOString().slice(0, 16));
    setModalError(null);
    setCreateAssignOpen(true);
  };

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId) return;
    setCreatingAssign(true);
    setModalError(null);
    try {
      const res = await apiPost<{ assignment: AssignmentItem }>(
        "/api/assignments",
        {
          courseId: selectedCourseId,
          title: newAssignTitle.trim(),
          instructions: newAssignInstructions.trim(),
          maxScore: Number(newAssignMaxScore) || 100,
          dueDate: new Date(newAssignDueDate).toISOString(),
          allowResubmission: true,
        }
      );
      setCreateAssignOpen(false);
      setNotice(`Assignment "${res.data.assignment.title}" created.`);
      await loadAssignmentsForCourse(selectedCourseId);
      setSelectedAssignmentId(res.data.assignment.id);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setModalError(err.details?.map((d) => d.message).join(" ") || err.message);
      } else {
        setModalError("Failed to create assignment.");
      }
    } finally {
      setCreatingAssign(false);
    }
  };

  const openGradeModal = (sub: TrainerAssignmentSubmission) => {
    setGradingSub(sub);
    setGradeScore(sub.score !== null ? String(sub.score) : "");
    setGradeStatus(
      sub.status === "RESUBMISSION_REQUESTED"
        ? "RESUBMISSION_REQUESTED"
        : "GRADED"
    );
    setGradeFeedback(sub.feedback || "");
    setModalError(null);
  };

  const handleGradeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gradingSub) return;
    setGradingSaving(true);
    setModalError(null);
    try {
      const res = await apiPost<{ xpAwarded: number }>(
        `/api/submissions/${gradingSub.id}/grade`,
        {
          score: Number(gradeScore),
          status: gradeStatus,
          feedback: gradeFeedback.trim(),
        }
      );
      setGradingSub(null);
      setNotice(
        `Graded submission for ${gradingSub.enrollment.user.name}${
          res.data.xpAwarded > 0
            ? ` (Student earned +${res.data.xpAwarded} high-score XP!)`
            : "."
        }`
      );
      if (selectedAssignmentId) {
        await loadAssignmentSubmissions(selectedAssignmentId);
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setModalError(err.details?.map((d) => d.message).join(" ") || err.message);
      } else {
        setModalError("Failed to record grade.");
      }
    } finally {
      setGradingSaving(false);
    }
  };

  const openMilestoneReview = (sub: ProjectMilestoneSubmission) => {
    setReviewingMsSub(sub);
    setMsStatus(
      sub.status === "CHANGES_REQUESTED" ? "CHANGES_REQUESTED" : "APPROVED"
    );
    setMsReviewNotes(sub.reviewNotes || "");
    setModalError(null);
  };

  const handleReviewMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingMsSub) return;
    setMsSaving(true);
    setModalError(null);
    try {
      const res = await apiPost<{ xpAwarded: number }>(
        `/api/milestones/submissions/${reviewingMsSub.id}/review`,
        {
          status: msStatus,
          reviewNotes: msReviewNotes.trim(),
        }
      );
      setReviewingMsSub(null);
      setNotice(
        `Milestone review recorded (${msStatus})${
          res.data.xpAwarded > 0 ? ` · +${res.data.xpAwarded} XP awarded!` : "."
        }`
      );
      await loadCoursesAndProjects();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setModalError(err.details?.map((d) => d.message).join(" ") || err.message);
      } else {
        setModalError("Failed to submit milestone review.");
      }
    } finally {
      setMsSaving(false);
    }
  };

  return (
    <DashboardShell allowedRoles={["TRAINER"]}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            Assessment & Capstone Reviews
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Grading & Project Reviews
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {batches.length > 1 && activeBatch && (
            <Select
              aria-label="Select assigned batch"
              className="w-56"
              value={activeBatch.id}
              onChange={(e) => setActiveBatchId(e.target.value)}
            >
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.bootcamp.title} ({b.code})
                </option>
              ))}
            </Select>
          )}
          <Link href="/trainer">
            <Button variant="outline" size="sm">
              Back to Studio
            </Button>
          </Link>
        </div>
      </div>

      {batchesError && (
        <ErrorBanner message={batchesError} onRetry={() => void reloadBatches()} />
      )}
      {error && (
        <ErrorBanner
          message={error}
          onRetry={() => void loadCoursesAndProjects()}
        />
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {batchesLoading || loading ? (
        <LoadingCardSkeleton count={3} />
      ) : !activeBatch ? (
        <EmptyState
          title="No Assigned Batches"
          description="Assign a batch first to grade assignments and review capstone PRs."
        />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-2 border-b pb-3">
            <Button
              type="button"
              size="sm"
              variant={activeTab === "assignments" ? "default" : "outline"}
              onClick={() => setActiveTab("assignments")}
              className="gap-1.5"
            >
              <FileCode className="h-4 w-4" />
              <span>Assignment Grading</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant={activeTab === "projects" ? "default" : "outline"}
              onClick={() => setActiveTab("projects")}
              className="gap-1.5"
            >
              <FolderKanban className="h-4 w-4" />
              <span>Project Milestone Reviews ({projects.length})</span>
            </Button>
          </div>

          {activeTab === "assignments" && (
            <div className="space-y-5">
              <Card>
                <CardContent className="grid gap-4 py-5 sm:grid-cols-12 sm:items-end">
                  <div className="space-y-1.5 sm:col-span-4">
                    <label
                      htmlFor="grade-course"
                      className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                    >
                      Course
                    </label>
                    <Select
                      id="grade-course"
                      value={selectedCourseId}
                      onChange={(e) => setSelectedCourseId(e.target.value)}
                    >
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="space-y-1.5 sm:col-span-5">
                    <label
                      htmlFor="grade-assign"
                      className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                    >
                      Assignment
                    </label>
                    <Select
                      id="grade-assign"
                      value={selectedAssignmentId}
                      onChange={(e) => setSelectedAssignmentId(e.target.value)}
                      disabled={assignments.length === 0}
                    >
                      {assignments.length === 0 ? (
                        <option value="">No assignments in course</option>
                      ) : (
                        assignments.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.title} ({a.maxScore} pts)
                          </option>
                        ))
                      )}
                    </Select>
                  </div>

                  <div className="sm:col-span-3">
                    {selectedCourseId && (
                      <Button
                        type="button"
                        onClick={openCreateAssignment}
                        className="w-full gap-1.5"
                      >
                        <Plus className="h-4 w-4" />
                        <span>New Assignment</span>
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>

              {!selectedAssignment ? (
                <EmptyState
                  title="No Assignment Selected"
                  description="Create an assignment for this course or select an existing one to review student submissions."
                />
              ) : submissions.length === 0 ? (
                <EmptyState
                  title="No Student Submissions Yet"
                  description={`Learners in your assigned batches have not submitted "${selectedAssignment.title}" yet.`}
                />
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {submissions.map((sub) => (
                    <Card key={sub.id}>
                      <CardHeader>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <CardTitle className="text-base">
                              {sub.enrollment.user.name}
                            </CardTitle>
                            <CardDescription className="text-xs">
                              {sub.enrollment.batch.code} · Submitted{" "}
                              {formatDateTime(sub.submittedAt)}
                            </CardDescription>
                          </div>
                          <Badge variant={getStatusBadgeVariant(sub.status)}>
                            {sub.status.replace(/_/g, " ")}
                          </Badge>
                        </div>
                      </CardHeader>

                      <CardContent className="space-y-3 text-xs">
                        <div className="flex flex-wrap gap-3 text-primary">
                          {sub.githubRepo && (
                            <a
                              href={sub.githubRepo}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 hover:underline"
                            >
                              GitHub <ExternalLink className="h-3 w-3" />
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
                              File <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>

                        {sub.studentNotes && (
                          <p className="rounded-lg border bg-muted/20 p-2.5 text-muted-foreground">
                            {sub.studentNotes}
                          </p>
                        )}

                        {sub.score !== null && (
                          <p className="font-semibold text-foreground">
                            Score: {sub.score} / {selectedAssignment.maxScore}
                          </p>
                        )}

                        {sub.feedback && (
                          <p className="text-muted-foreground">
                            <span className="font-semibold text-foreground">
                              Feedback:{" "}
                            </span>
                            {sub.feedback}
                          </p>
                        )}

                        <div className="pt-1">
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => openGradeModal(sub)}
                            className="gap-1.5"
                          >
                            <ClipboardCheck className="h-3.5 w-3.5" />
                            <span>
                              {sub.status === "PENDING"
                                ? "Grade Submission"
                                : "Update Grade"}
                            </span>
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === "projects" && (
            <>
              {projects.length === 0 ? (
                <EmptyState
                  title="No Capstone Projects Configured"
                  description="Once projects and milestones are configured for this bootcamp, student repo submissions appear here for PR review."
                />
              ) : (
                <div className="space-y-5">
                  {projects.map((project) => (
                    <Card key={project.id}>
                      <CardHeader className="border-b">
                        <CardTitle className="text-lg">{project.title}</CardTitle>
                        <CardDescription className="text-xs">
                          {project.description}
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-4 pt-5">
                        {project.milestones.map((ms) => (
                          <div
                            key={ms.id}
                            className="rounded-xl border bg-muted/15 p-4 space-y-3"
                          >
                            <div>
                              <h3 className="text-sm font-bold text-foreground">
                                {ms.title}
                              </h3>
                              <p className="text-xs text-muted-foreground">
                                {ms.description}
                              </p>
                            </div>

                            {ms.submissions.length === 0 ? (
                              <p className="text-xs text-muted-foreground">
                                No student deliverables submitted for this milestone yet.
                              </p>
                            ) : (
                              <div className="space-y-2.5">
                                {ms.submissions.map((sub) => (
                                  <div
                                    key={sub.id}
                                    className="flex flex-col gap-3 rounded-lg border bg-background/80 p-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                                  >
                                    <div className="space-y-1">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-semibold text-foreground">
                                          {sub.enrollment?.user.name || "Learner"}
                                        </span>
                                        {sub.enrollment?.batch && (
                                          <Badge variant="outline" className="text-[10px]">
                                            {sub.enrollment.batch.code}
                                          </Badge>
                                        )}
                                        <Badge variant={getStatusBadgeVariant(sub.status)}>
                                          {sub.status.replace(/_/g, " ")}
                                        </Badge>
                                      </div>

                                      <div className="flex flex-wrap gap-3 text-primary">
                                        <a
                                          href={sub.repoUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 hover:underline"
                                        >
                                          <GitBranch className="h-3 w-3" /> Repo
                                        </a>
                                        {sub.prUrl && (
                                          <a
                                            href={sub.prUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1 hover:underline"
                                          >
                                            <GitPullRequest className="h-3 w-3" /> PR
                                          </a>
                                        )}
                                        {sub.demoUrl && (
                                          <a
                                            href={sub.demoUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1 hover:underline"
                                          >
                                            <Globe className="h-3 w-3" /> Demo
                                          </a>
                                        )}
                                      </div>

                                      {sub.reviewNotes && (
                                        <p className="text-muted-foreground">
                                          Notes: {sub.reviewNotes}
                                        </p>
                                      )}
                                    </div>

                                    <Button
                                      type="button"
                                      size="sm"
                                      variant={
                                        sub.status === "APPROVED"
                                          ? "outline"
                                          : "default"
                                      }
                                      onClick={() => openMilestoneReview(sub)}
                                      className="shrink-0 gap-1.5"
                                    >
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                      <span>Review PR</span>
                                    </Button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Create Assignment Modal */}
      <Modal
        open={createAssignOpen}
        onClose={() => setCreateAssignOpen(false)}
        title="Create Course Assignment"
      >
        <form onSubmit={handleCreateAssignment} className="space-y-4">
          {modalError && <ErrorBanner message={modalError} />}

          <div className="space-y-1.5">
            <label
              htmlFor="new-assign-title"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Assignment Title *
            </label>
            <Input
              id="new-assign-title"
              required
              value={newAssignTitle}
              onChange={(e) => setNewAssignTitle(e.target.value)}
              placeholder="Build Express + Prisma API Service"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="new-assign-score"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Max Score
              </label>
              <Input
                id="new-assign-score"
                type="number"
                min="1"
                required
                value={newAssignMaxScore}
                onChange={(e) => setNewAssignMaxScore(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="new-assign-due"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Due Date *
              </label>
              <Input
                id="new-assign-due"
                type="datetime-local"
                required
                value={newAssignDueDate}
                onChange={(e) => setNewAssignDueDate(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="new-assign-inst"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Instructions * (min 10 chars)
            </label>
            <Textarea
              id="new-assign-inst"
              required
              rows={4}
              value={newAssignInstructions}
              onChange={(e) => setNewAssignInstructions(e.target.value)}
              placeholder="Describe deliverables, test expectations, and rubric criteria..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateAssignOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={creatingAssign}>
              {creatingAssign ? "Creating..." : "Publish Assignment"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Grade Assignment Modal */}
      <Modal
        open={Boolean(gradingSub)}
        onClose={() => setGradingSub(null)}
        title={
          gradingSub
            ? `Grade: ${gradingSub.enrollment.user.name}`
            : "Grade Submission"
        }
        description={
          selectedAssignment
            ? `Max score: ${selectedAssignment.maxScore} pts (≥ 90% awards +75 bonus XP)`
            : undefined
        }
      >
        <form onSubmit={handleGradeSubmit} className="space-y-4">
          {modalError && <ErrorBanner message={modalError} />}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="grade-score-input"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Score *
              </label>
              <Input
                id="grade-score-input"
                type="number"
                min="0"
                max={selectedAssignment?.maxScore ?? 1000}
                required
                value={gradeScore}
                onChange={(e) => setGradeScore(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="grade-status-select"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Outcome Status
              </label>
              <Select
                id="grade-status-select"
                value={gradeStatus}
                onChange={(e) =>
                  setGradeStatus(
                    e.target.value as "GRADED" | "RESUBMISSION_REQUESTED"
                  )
                }
              >
                <option value="GRADED">Graded</option>
                <option value="RESUBMISSION_REQUESTED">
                  Request Resubmission
                </option>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="grade-feedback-input"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Constructive Feedback *
            </label>
            <Textarea
              id="grade-feedback-input"
              required
              rows={4}
              value={gradeFeedback}
              onChange={(e) => setGradeFeedback(e.target.value)}
              placeholder="Code quality highlights, edge cases, and next steps..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setGradingSub(null)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={gradingSaving}>
              {gradingSaving ? "Saving..." : "Submit Grade"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Review Project Milestone Modal */}
      <Modal
        open={Boolean(reviewingMsSub)}
        onClose={() => setReviewingMsSub(null)}
        title="Review Project Milestone Deliverable"
        description="Approve to unlock milestone completion (+100 XP) or request changes."
      >
        <form onSubmit={handleReviewMilestone} className="space-y-4">
          {modalError && <ErrorBanner message={modalError} />}

          <div className="space-y-1.5">
            <label
              htmlFor="ms-review-status"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Review Decision
            </label>
            <Select
              id="ms-review-status"
              value={msStatus}
              onChange={(e) =>
                setMsStatus(
                  e.target.value as "APPROVED" | "CHANGES_REQUESTED"
                )
              }
            >
              <option value="APPROVED">Approved (+100 XP)</option>
              <option value="CHANGES_REQUESTED">Changes Requested</option>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="ms-review-notes"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              PR / Code Review Notes *
            </label>
            <Textarea
              id="ms-review-notes"
              required
              rows={4}
              value={msReviewNotes}
              onChange={(e) => setMsReviewNotes(e.target.value)}
              placeholder="Summary of architecture, tests, and PR feedback..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setReviewingMsSub(null)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={msSaving}>
              {msSaving ? "Submitting..." : "Save Review"}
            </Button>
          </div>
        </form>
      </Modal>
    </DashboardShell>
  );
}
