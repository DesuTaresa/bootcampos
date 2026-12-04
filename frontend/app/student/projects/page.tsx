"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ExternalLink,
  FolderKanban,
  GitBranch,
  GitPullRequest,
  Globe,
  Send,
  Sparkles,
} from "lucide-react";
import { apiGet, apiPost, ApiClientError } from "@/lib/api";
import { useStudentEnrollment } from "@/lib/useStudentEnrollment";
import { formatDateTime, getStatusBadgeVariant } from "@/lib/utils";
import { ProjectItem, ProjectMilestoneItem } from "@/types/api";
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
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Progress } from "@/components/ui/progress";
import {
  EmptyState,
  ErrorBanner,
  LoadingCardSkeleton,
} from "@/components/ui/states";

export default function StudentProjectsPage() {
  const {
    activeEnrollment,
    loading: enrollmentLoading,
    error: enrollmentError,
    reload: reloadEnrollments,
  } = useStudentEnrollment();

  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Submission modal
  const [selectedMilestone, setSelectedMilestone] =
    useState<ProjectMilestoneItem | null>(null);
  const [repoUrl, setRepoUrl] = useState("");
  const [prUrl, setPrUrl] = useState("");
  const [demoUrl, setDemoUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const loadProjects = useCallback(async () => {
    if (!activeEnrollment) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiGet<{ projects: ProjectItem[] }>(
        `/api/projects?bootcampId=${activeEnrollment.batch.bootcampId}`
      );
      setProjects(res.data.projects);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load capstone projects and milestones."
      );
    } finally {
      setLoading(false);
    }
  }, [activeEnrollment]);

  useEffect(() => {
    if (activeEnrollment) {
      void loadProjects();
    }
  }, [activeEnrollment, loadProjects]);

  const openMilestoneModal = (milestone: ProjectMilestoneItem) => {
    const latest =
      milestone.submissions.find(
        (s) => s.enrollmentId === activeEnrollment?.id
      ) || milestone.submissions[0];
    setSelectedMilestone(milestone);
    setRepoUrl(latest?.repoUrl || "");
    setPrUrl(latest?.prUrl || "");
    setDemoUrl(latest?.demoUrl || "");
    setSubmitError(null);
  };

  const handleSubmitMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMilestone) return;
    setSubmitError(null);

    if (!repoUrl.trim()) {
      setSubmitError("A valid GitHub repository URL is required.");
      return;
    }

    setSubmitting(true);
    try {
      await apiPost(`/api/milestones/${selectedMilestone.id}/submit`, {
        repoUrl: repoUrl.trim(),
        ...(prUrl.trim() ? { prUrl: prUrl.trim() } : {}),
        ...(demoUrl.trim() ? { demoUrl: demoUrl.trim() } : {}),
      });
      setSuccessMsg(
        `Deliverable submitted for "${selectedMilestone.title}". +100 XP will be awarded upon trainer approval.`
      );
      setSelectedMilestone(null);
      await loadProjects();
    } catch (err) {
      if (err instanceof ApiClientError) {
        const detail = err.details?.map((d) => d.message).join(" ");
        setSubmitError(detail || err.message);
      } else {
        setSubmitError("Failed to submit project milestone.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardShell allowedRoles={["STUDENT"]}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            Capstone & Portfolio
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Projects & Milestones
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

      {successMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {enrollmentLoading || (loading && projects.length === 0) ? (
        <LoadingCardSkeleton count={2} />
      ) : !activeEnrollment ? (
        <EmptyState
          title="No Active Enrollment"
          description="Enroll in a cohort batch to view capstone projects and submit GitHub milestones."
          action={
            <Link href="/#programs">
              <Button>Explore Bootcamps</Button>
            </Link>
          }
        />
      ) : error ? (
        <ErrorBanner message={error} onRetry={() => void loadProjects()} />
      ) : projects.length === 0 ? (
        <EmptyState
          title="No Projects Published Yet"
          description="Real-world capstone projects and milestones will appear here once configured by your instructors."
        />
      ) : (
        <div className="space-y-6">
          {projects.map((project) => {
            const approvedCount = project.milestones.filter((m) =>
              m.submissions.some(
                (s) =>
                  (!activeEnrollment ||
                    s.enrollmentId === activeEnrollment.id) &&
                  s.status === "APPROVED"
              )
            ).length;
            const totalCount = project.milestones.length;
            const pct =
              totalCount > 0 ? Math.round((approvedCount / totalCount) * 100) : 100;

            return (
              <Card key={project.id}>
                <CardHeader className="border-b">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <Badge variant="outline" className="gap-1">
                        <FolderKanban className="h-3 w-3 text-primary" />
                        <span>Capstone Project</span>
                      </Badge>
                      <CardTitle className="pt-1 text-xl">
                        {project.title}
                      </CardTitle>
                      <CardDescription className="text-xs leading-relaxed">
                        {project.description}
                      </CardDescription>
                    </div>

                    <div className="w-full space-y-1.5 sm:w-56">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">Milestones</span>
                        <span className="font-bold text-primary">
                          {approvedCount}/{totalCount} Approved ({pct}%)
                        </span>
                      </div>
                      <Progress value={pct} />
                    </div>
                  </div>

                  {project.rubric && (
                    <div className="mt-3 rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
                      <span className="font-semibold text-foreground">
                        Evaluation Rubric:{" "}
                      </span>
                      {project.rubric}
                    </div>
                  )}
                </CardHeader>

                <CardContent className="space-y-4 pt-6">
                  {project.milestones.map((milestone, mIdx) => {
                    const latestSub =
                      milestone.submissions.find(
                        (s) => s.enrollmentId === activeEnrollment.id
                      ) || milestone.submissions[0];

                    return (
                      <div
                        key={milestone.id}
                        className="rounded-xl border bg-muted/15 p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant="secondary">
                                Milestone {mIdx + 1} · Day {milestone.daysFromStart}
                              </Badge>
                              {latestSub ? (
                                <Badge variant={getStatusBadgeVariant(latestSub.status)}>
                                  {latestSub.status.replace(/_/g, " ")}
                                </Badge>
                              ) : (
                                <Badge variant="outline">NOT SUBMITTED</Badge>
                              )}
                            </div>
                            <h3 className="text-base font-bold text-foreground">
                              {milestone.title}
                            </h3>
                            <p className="text-xs leading-relaxed text-muted-foreground">
                              {milestone.description}
                            </p>
                          </div>

                          {latestSub?.status === "APPROVED" ? (
                            <Badge variant="success" className="gap-1 py-1 px-2.5">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Approved (+100 XP)</span>
                            </Badge>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant={latestSub ? "outline" : "default"}
                              onClick={() => openMilestoneModal(milestone)}
                              className="gap-1.5"
                            >
                              <Send className="h-3.5 w-3.5" />
                              <span>
                                {latestSub
                                  ? "Submit Revision"
                                  : "Submit GitHub Deliverable"}
                              </span>
                            </Button>
                          )}
                        </div>

                        {latestSub && (
                          <div className="rounded-lg border bg-background/70 p-3 space-y-2 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground">
                              <span>
                                Submitted {formatDateTime(latestSub.submittedAt)}
                              </span>
                              {latestSub.reviewedAt && (
                                <span>
                                  Reviewed {formatDateTime(latestSub.reviewedAt)}
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap gap-4 text-primary">
                              <a
                                href={latestSub.repoUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-medium hover:underline"
                              >
                                <GitBranch className="h-3.5 w-3.5" />
                                <span>Repository</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>

                              {latestSub.prUrl && (
                                <a
                                  href={latestSub.prUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 font-medium hover:underline"
                                >
                                  <GitPullRequest className="h-3.5 w-3.5" />
                                  <span>Pull Request</span>
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              )}

                              {latestSub.demoUrl && (
                                <a
                                  href={latestSub.demoUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 font-medium hover:underline"
                                >
                                  <Globe className="h-3.5 w-3.5" />
                                  <span>Live Deployment</span>
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              )}
                            </div>

                            {latestSub.reviewNotes && (
                              <p className="border-t pt-2 text-muted-foreground">
                                <span className="font-semibold text-foreground">
                                  Reviewer Notes:{" "}
                                </span>
                                {latestSub.reviewNotes}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Submit Milestone Modal */}
      <Modal
        open={Boolean(selectedMilestone)}
        onClose={() => setSelectedMilestone(null)}
        title={
          selectedMilestone
            ? `Submit: ${selectedMilestone.title}`
            : "Submit Milestone"
        }
        description="Link your GitHub repository and optional Pull Request or live deployment URL."
      >
        <form onSubmit={handleSubmitMilestone} className="space-y-4">
          {submitError && <ErrorBanner message={submitError} />}

          <div className="space-y-1.5">
            <label
              htmlFor="ms-repo"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              GitHub Repository URL *
            </label>
            <Input
              id="ms-repo"
              type="url"
              required
              placeholder="https://github.com/username/capstone-project"
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="ms-pr"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Pull Request URL (Optional)
            </label>
            <Input
              id="ms-pr"
              type="url"
              placeholder="https://github.com/username/capstone-project/pull/12"
              value={prUrl}
              onChange={(e) => setPrUrl(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="ms-demo"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Live Demo URL (Optional)
            </label>
            <Input
              id="ms-demo"
              type="url"
              placeholder="https://capstone.vercel.app"
              value={demoUrl}
              onChange={(e) => setDemoUrl(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setSelectedMilestone(null)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Submitting..." : "Submit Milestone"}
            </Button>
          </div>
        </form>
      </Modal>
    </DashboardShell>
  );
}
