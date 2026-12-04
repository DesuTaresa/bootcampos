"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Calendar,
  CalendarCheck,
  Clock,
  FileCode,
  Star,
  Users,
  Video,
} from "lucide-react";
import { apiGet, ApiClientError } from "@/lib/api";
import { useTrainerBatch } from "@/lib/useTrainerBatch";
import {
  formatDate,
  formatDateTime,
  getStatusBadgeVariant,
} from "@/lib/utils";
import {
  BatchStudentProgressItem,
  EwsAlertItem,
  LiveClassSchedule,
  TrainerPerformanceReport,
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
import { Select } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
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
} from "@/components/ui/states";

export default function TrainerStudioPage() {
  const {
    batches,
    activeBatch,
    setActiveBatchId,
    loading: batchesLoading,
    error: batchesError,
    reload: reloadBatches,
  } = useTrainerBatch();

  const [performance, setPerformance] =
    useState<TrainerPerformanceReport | null>(null);
  const [upcomingClasses, setUpcomingClasses] = useState<LiveClassSchedule[]>(
    []
  );
  const [studentsProgress, setStudentsProgress] = useState<
    BatchStudentProgressItem[]
  >([]);
  const [openAlerts, setOpenAlerts] = useState<EwsAlertItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTrainerData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const perfPromise = apiGet<TrainerPerformanceReport>(
        "/api/trainers/performance/me"
      );

      if (!activeBatch) {
        const perfRes = await perfPromise;
        setPerformance(perfRes.data);
        setUpcomingClasses([]);
        setStudentsProgress([]);
        setOpenAlerts([]);
        return;
      }

      const [perfRes, classRes, progRes, ewsRes] = await Promise.all([
        perfPromise,
        apiGet<{ classes: LiveClassSchedule[] }>(
          `/api/classes?upcoming=true&batchId=${activeBatch.id}&limit=5`
        ),
        apiGet<{ students: BatchStudentProgressItem[] }>(
          `/api/progress/batches/${activeBatch.id}/students`
        ),
        apiGet<{ alerts: EwsAlertItem[] }>(
          `/api/ews/alerts?batchId=${activeBatch.id}&isResolved=false&limit=5`
        ),
      ]);

      setPerformance(perfRes.data);
      setUpcomingClasses(classRes.data.classes);
      setStudentsProgress(progRes.data.students);
      setOpenAlerts(ewsRes.data.alerts);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load trainer performance metrics."
      );
    } finally {
      setLoading(false);
    }
  }, [activeBatch]);

  useEffect(() => {
    if (!batchesLoading) {
      void loadTrainerData();
    }
  }, [batchesLoading, loadTrainerData]);

  const metrics = performance?.metrics;

  return (
    <DashboardShell allowedRoles={["TRAINER"]}>
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            Instructor Teaching Studio
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            {activeBatch
              ? `${activeBatch.bootcamp.title} — ${activeBatch.code}`
              : "Trainer Overview"}
          </h1>
          {activeBatch && (
            <p className="mt-1 text-sm text-muted-foreground">
              {activeBatch.name} · {formatDate(activeBatch.startDate)} –{" "}
              {formatDate(activeBatch.endDate)} · {activeBatch._count.enrollments}{" "}
              enrolled learners
            </p>
          )}
        </div>

        {batches.length > 0 && activeBatch && (
          <div className="w-full sm:w-72">
            <label
              htmlFor="trainer-batch-select"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Active Assigned Batch
            </label>
            <Select
              id="trainer-batch-select"
              value={activeBatch.id}
              onChange={(e) => setActiveBatchId(e.target.value)}
            >
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.bootcamp.title} ({b.code})
                </option>
              ))}
            </Select>
          </div>
        )}
      </div>

      {batchesError && (
        <ErrorBanner message={batchesError} onRetry={() => void reloadBatches()} />
      )}
      {error && (
        <ErrorBanner message={error} onRetry={() => void loadTrainerData()} />
      )}

      {batchesLoading || (loading && !metrics) ? (
        <LoadingCardSkeleton count={4} />
      ) : (
        <div className="space-y-6">
          {/* Teaching KPIs */}
          {metrics && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription className="text-xs font-semibold uppercase">
                    Assigned Reach
                  </CardDescription>
                  <CardTitle className="flex items-center gap-2 text-3xl font-extrabold">
                    <Users className="h-6 w-6 text-primary" />
                    <span>{metrics.studentsTrainedCount}</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground">
                  Across {metrics.assignedBatchesCount} batches ·{" "}
                  {metrics.assignedCoursesCount} courses
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardDescription className="text-xs font-semibold uppercase">
                    Pending Grading
                  </CardDescription>
                  <CardTitle className="text-3xl font-extrabold text-amber-600 dark:text-amber-400">
                    {metrics.pendingGradingCount}
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Avg turnaround {metrics.avgGradingTurnaroundHours}h</span>
                  <Link
                    href="/trainer/submissions"
                    className="font-semibold text-primary hover:underline"
                  >
                    Grade now →
                  </Link>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardDescription className="text-xs font-semibold uppercase">
                    Schedule Adherence
                  </CardDescription>
                  <CardTitle className="text-3xl font-extrabold text-primary">
                    {metrics.scheduleAdherencePct}%
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-1.5">
                  <Progress value={metrics.scheduleAdherencePct} />
                  <p className="text-[11px] text-muted-foreground">
                    Attendance consistency: {metrics.attendanceRecordingConsistencyPct}%
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardDescription className="text-xs font-semibold uppercase">
                    Learner Feedback
                  </CardDescription>
                  <CardTitle className="flex items-center gap-2 text-3xl font-extrabold">
                    <Star className="h-6 w-6 fill-amber-500 text-amber-500" />
                    <span>{metrics.ratingAverage.toFixed(1)}</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground">
                  {metrics.ratingCount} ratings · Avg grade{" "}
                  {metrics.avgStudentScorePct}%
                </CardContent>
              </Card>
            </div>
          )}

          {/* Quick Studio Actions */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Link href="/trainer/curriculum">
              <Button variant="outline" className="w-full justify-start gap-2">
                <BookOpen className="h-4 w-4 text-primary" />
                <span>Manage Modules & Lessons</span>
              </Button>
            </Link>
            <Link href="/trainer/classes">
              <Button variant="outline" className="w-full justify-start gap-2">
                <Video className="h-4 w-4 text-primary" />
                <span>Schedule Live Session</span>
              </Button>
            </Link>
            <Link href="/trainer/attendance">
              <Button variant="outline" className="w-full justify-start gap-2">
                <CalendarCheck className="h-4 w-4 text-primary" />
                <span>Open Attendance Studio</span>
              </Button>
            </Link>
            <Link href="/trainer/submissions">
              <Button variant="outline" className="w-full justify-start gap-2">
                <FileCode className="h-4 w-4 text-primary" />
                <span>Grade Assignments & PRs</span>
              </Button>
            </Link>
          </div>

          {!activeBatch ? (
            <EmptyState
              title="No Assigned Batches Found"
              description="Once an administrator assigns you to a cohort batch, its classes, students, and EWS alerts will appear here."
            />
          ) : (
            <>
              {/* Upcoming Live Sessions & EWS Alerts */}
              <div className="grid gap-6 lg:grid-cols-2">
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between">
                    <div>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <Video className="h-4 w-4 text-primary" />
                        <span>Upcoming Live Classes</span>
                      </CardTitle>
                      <CardDescription className="text-xs">
                        Next scheduled sessions for {activeBatch.code}
                      </CardDescription>
                    </div>
                    <Link href="/trainer/classes">
                      <Button variant="ghost" size="sm" className="gap-1 text-xs">
                        <span>Manage</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </CardHeader>
                  <CardContent>
                    {upcomingClasses.length === 0 ? (
                      <p className="py-6 text-center text-xs text-muted-foreground">
                        No upcoming sessions scheduled for this batch.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {upcomingClasses.map((cls) => (
                          <div
                            key={cls.id}
                            className="flex flex-col gap-2 rounded-lg border bg-muted/20 p-3 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="truncate text-sm font-semibold text-foreground">
                                  {cls.title}
                                </p>
                                <Badge variant="outline" className="text-[10px]">
                                  {cls.meetingProvider}
                                </Badge>
                              </div>
                              <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                                <Calendar className="h-3.5 w-3.5 text-primary" />
                                <span>{formatDateTime(cls.scheduledStart)}</span>
                              </p>
                            </div>
                            <Link
                              href={`/trainer/attendance?classId=${cls.id}`}
                              className="shrink-0"
                            >
                              <Button size="sm" variant="outline">
                                Take Attendance
                              </Button>
                            </Link>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex flex-row items-center justify-between">
                    <div>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <AlertTriangle className="h-4 w-4 text-amber-500" />
                        <span>Open Student Risk Alerts (EWS)</span>
                      </CardTitle>
                      <CardDescription className="text-xs">
                        Learners needing proactive mentoring or follow-up
                      </CardDescription>
                    </div>
                    <Link href="/trainer/ews">
                      <Button variant="ghost" size="sm" className="gap-1 text-xs">
                        <span>Counseling</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </CardHeader>
                  <CardContent>
                    {openAlerts.length === 0 ? (
                      <p className="py-6 text-center text-xs text-muted-foreground">
                        No unresolved EWS alerts in this batch right now.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {openAlerts.map((alert) => (
                          <div
                            key={alert.id}
                            className="rounded-lg border bg-muted/20 p-3 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-sm font-semibold text-foreground">
                                {alert.student.name}
                              </p>
                              <Badge variant={getStatusBadgeVariant(alert.riskLevel)}>
                                {alert.riskLevel} · {alert.riskScore}/100
                              </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground line-clamp-2">
                              {alert.triggers.join(" · ")}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Cohort Student Progress Roster */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    Cohort Progress Roster ({studentsProgress.length})
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Live completion breakdown across lessons, assignments, quizzes, and attendance
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {studentsProgress.length === 0 ? (
                    <p className="py-6 text-center text-xs text-muted-foreground">
                      No active student enrollments found in {activeBatch.code}.
                    </p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Student</TableHead>
                          <TableHead>Overall</TableHead>
                          <TableHead>Lessons</TableHead>
                          <TableHead>Assign Avg</TableHead>
                          <TableHead>Attendance</TableHead>
                          <TableHead>Graduation</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {studentsProgress.map((sp) => (
                          <TableRow key={sp.enrollmentId}>
                            <TableCell>
                              <div>
                                <p className="font-medium text-foreground">
                                  {sp.student.name}
                                </p>
                                <p className="text-[11px] text-muted-foreground">
                                  {sp.student.email}
                                </p>
                              </div>
                            </TableCell>
                            <TableCell className="w-36">
                              <div className="space-y-1">
                                <span className="text-xs font-bold text-primary">
                                  {sp.metrics.compositeScore}%
                                </span>
                                <Progress value={sp.metrics.compositeScore} />
                              </div>
                            </TableCell>
                            <TableCell className="text-xs">
                              {sp.metrics.completedLessons}/{sp.metrics.totalLessons} (
                              {sp.metrics.lessonProgress}%)
                            </TableCell>
                            <TableCell className="text-xs">
                              {sp.metrics.averageAssignmentGrade}%
                            </TableCell>
                            <TableCell className="text-xs">
                              {sp.metrics.attendanceRate}%
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant={
                                  sp.isEligibleForCompletion
                                    ? "success"
                                    : "secondary"
                                }
                              >
                                {sp.isEligibleForCompletion
                                  ? "Eligible"
                                  : "In Progress"}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </div>
      )}
    </DashboardShell>
  );
}
