"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Flame,
  Megaphone,
  Pin,
  Play,
  Sparkles,
  Trophy,
  Video,
} from "lucide-react";
import { apiGet, ApiClientError } from "@/lib/api";
import { useStudentEnrollment } from "@/lib/useStudentEnrollment";
import {
  formatDate,
  formatDateTime,
  getStatusBadgeVariant,
} from "@/lib/utils";
import {
  AnnouncementItem,
  ContinueLearningInfo,
  EnrollmentProgressReport,
  LiveClassSchedule,
  StudentEwsAlert,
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
  EmptyState,
  ErrorBanner,
  LoadingCardSkeleton,
} from "@/components/ui/states";

export default function StudentDashboardPage() {
  const {
    enrollments,
    activeEnrollment,
    setActiveEnrollmentId,
    loading: enrollmentLoading,
    error: enrollmentError,
    reload: reloadEnrollments,
  } = useStudentEnrollment();

  const [progress, setProgress] = useState<EnrollmentProgressReport | null>(
    null
  );
  const [resumeInfo, setResumeInfo] = useState<ContinueLearningInfo | null>(
    null
  );
  const [upcomingClasses, setUpcomingClasses] = useState<LiveClassSchedule[]>(
    []
  );
  const [ewsAlerts, setEwsAlerts] = useState<StudentEwsAlert[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const loadDashboardData = useCallback(async () => {
    if (!activeEnrollment) return;
    setDataLoading(true);
    setDataError(null);
    try {
      const [progRes, contRes, classRes, ewsRes, annRes] = await Promise.all([
        apiGet<{ progress: EnrollmentProgressReport }>(
          `/api/progress/enrollments/${activeEnrollment.id}`
        ),
        apiGet<ContinueLearningInfo>(
          `/api/progress/enrollments/${activeEnrollment.id}/continue`
        ),
        apiGet<{ classes: LiveClassSchedule[] }>(
          `/api/classes?upcoming=true&batchId=${activeEnrollment.batchId}&limit=4`
        ),
        apiGet<{ alerts: StudentEwsAlert[] }>("/api/ews/my-alerts"),
        apiGet<{ announcements: AnnouncementItem[] }>(
          `/api/announcements?batchId=${activeEnrollment.batchId}&limit=4`
        ),
      ]);

      setProgress(progRes.data.progress);
      setResumeInfo(contRes.data);
      setUpcomingClasses(classRes.data.classes);
      setEwsAlerts(ewsRes.data.alerts);
      setAnnouncements(annRes.data.announcements);
    } catch (err) {
      setDataError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load student learning telemetry."
      );
    } finally {
      setDataLoading(false);
    }
  }, [activeEnrollment]);

  useEffect(() => {
    if (activeEnrollment) {
      void loadDashboardData();
    }
  }, [activeEnrollment, loadDashboardData]);

  const resumeTarget = resumeInfo?.lastAccessedLesson || resumeInfo?.nextLesson;

  return (
    <DashboardShell allowedRoles={["STUDENT"]}>
      {/* Header & Cohort Switcher */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            Student Learning Hub
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            {activeEnrollment
              ? activeEnrollment.batch.bootcamp.title
              : "Your Learning Dashboard"}
          </h1>
          {activeEnrollment && (
            <p className="mt-1 text-sm text-muted-foreground">
              Cohort: {activeEnrollment.batch.name} ({activeEnrollment.batch.code})
              {" · "}
              {formatDate(activeEnrollment.batch.startDate)} –{" "}
              {formatDate(activeEnrollment.batch.endDate)}
            </p>
          )}
        </div>

        {enrollments.length > 1 && activeEnrollment && (
          <div className="w-full sm:w-72">
            <label
              htmlFor="cohort-switcher"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Active Cohort
            </label>
            <Select
              id="cohort-switcher"
              value={activeEnrollment.id}
              onChange={(e) => setActiveEnrollmentId(e.target.value)}
            >
              {enrollments.map((enr) => (
                <option key={enr.id} value={enr.id}>
                  {enr.batch.bootcamp.title} — {enr.batch.code}
                </option>
              ))}
            </Select>
          </div>
        )}
      </div>

      {enrollmentError && (
        <ErrorBanner message={enrollmentError} onRetry={() => void reloadEnrollments()} />
      )}

      {enrollmentLoading ? (
        <LoadingCardSkeleton count={3} />
      ) : !activeEnrollment ? (
        <EmptyState
          title="No Active Bootcamp Enrollment"
          description="Once an administrator enrolls your account into a cohort batch, your courses, live sessions, and progress metrics will appear here."
          action={
            <Link href="/#programs">
              <Button>Browse Published Programs</Button>
            </Link>
          }
        />
      ) : (
        <>
          {dataError && (
            <ErrorBanner
              message={dataError}
              onRetry={() => void loadDashboardData()}
            />
          )}

          {/* Early Warning Alerts Banner */}
          {ewsAlerts.length > 0 && (
            <div className="space-y-2">
              {ewsAlerts.map((alert) => (
                <Card
                  key={alert.id}
                  className={
                    alert.riskLevel === "CRITICAL"
                      ? "border-destructive/40 bg-destructive/5"
                      : "border-amber-500/40 bg-amber-500/5"
                  }
                >
                  <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-3">
                      <AlertTriangle
                        className={
                          alert.riskLevel === "CRITICAL"
                            ? "mt-0.5 h-5 w-5 shrink-0 text-destructive"
                            : "mt-0.5 h-5 w-5 shrink-0 text-amber-500"
                        }
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-foreground">
                            Early Warning Notice ({alert.batch.code})
                          </span>
                          <Badge variant={getStatusBadgeVariant(alert.riskLevel)}>
                            {alert.riskLevel} RISK · {alert.riskScore}/100
                          </Badge>
                        </div>
                        <ul className="mt-1.5 list-disc pl-4 text-xs text-muted-foreground">
                          {alert.triggers.map((trigger, idx) => (
                            <li key={idx}>{trigger}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                    <Link href="/student/classes" className="shrink-0">
                      <Button variant="outline" size="sm">
                        Review Attendance & Catch Up
                      </Button>
                    </Link>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* Top Stats & Continue Learning */}
          {dataLoading && !progress ? (
            <LoadingCardSkeleton count={3} />
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card>
                  <CardHeader className="pb-2">
                    <CardDescription className="text-xs font-semibold uppercase tracking-wide">
                      Overall Progress
                    </CardDescription>
                    <CardTitle className="text-3xl font-extrabold text-primary">
                      {progress?.metrics.compositeScore ?? 0}%
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <Progress value={progress?.metrics.compositeScore ?? 0} />
                    <p className="text-[11px] text-muted-foreground">
                      Weighted: 35% lessons, 35% tasks, 15% quizzes, 15% attendance
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardDescription className="text-xs font-semibold uppercase tracking-wide">
                      Lessons Completed
                    </CardDescription>
                    <CardTitle className="text-3xl font-extrabold">
                      {progress?.metrics.completedLessons ?? 0}
                      <span className="text-base font-medium text-muted-foreground">
                        /{progress?.metrics.totalLessons ?? 0}
                      </span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Progress
                      value={progress?.metrics.lessonProgress ?? 0}
                      className="mb-2"
                    />
                    <p className="text-[11px] text-muted-foreground">
                      {progress?.metrics.pendingLessons ?? 0} remaining lessons
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardDescription className="text-xs font-semibold uppercase tracking-wide">
                      Attendance Rate
                    </CardDescription>
                    <CardTitle className="text-3xl font-extrabold">
                      {progress?.metrics.attendanceRate ?? 100}%
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Progress
                      value={progress?.metrics.attendanceRate ?? 100}
                      className="mb-2"
                    />
                    <p className="text-[11px] text-muted-foreground">
                      {progress?.metrics.conductedClasses ?? 0} conducted live sessions
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardDescription className="text-xs font-semibold uppercase tracking-wide">
                      Experience & Streak
                    </CardDescription>
                    <CardTitle className="flex items-center gap-2 text-3xl font-extrabold">
                      <Trophy className="h-6 w-6 text-amber-500" />
                      <span>{activeEnrollment.gamification?.currentXP ?? 0} XP</span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1 font-medium text-foreground">
                      <Flame className="h-4 w-4 text-orange-500" />
                      {activeEnrollment.gamification?.currentStreakDays ?? 0} day streak
                    </span>
                    <Link
                      href="/student/courses"
                      className="font-semibold text-primary hover:underline"
                    >
                      Earn XP →
                    </Link>
                  </CardContent>
                </Card>
              </div>

              {/* Continue Learning + Completion Checklist */}
              <div className="grid gap-6 lg:grid-cols-12">
                <Card className="border-primary/25 bg-gradient-to-br from-primary/5 via-card to-card lg:col-span-7">
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="default" className="gap-1">
                        <Sparkles className="h-3 w-3" />
                        <span>Continue Learning</span>
                      </Badge>
                      {resumeInfo && (
                        <span className="text-xs text-muted-foreground">
                          {resumeInfo.completedLessons} of {resumeInfo.totalLessons}{" "}
                          lessons finished
                        </span>
                      )}
                    </div>
                    <CardTitle className="pt-2 text-xl">
                      {resumeTarget
                        ? resumeTarget.title
                        : "Explore Your Course Curriculum"}
                    </CardTitle>
                    <CardDescription>
                      {resumeTarget
                        ? `${resumeTarget.courseTitle} · ${resumeTarget.moduleTitle}`
                        : "Open your enrolled courses to begin your first lesson."}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-wrap items-center justify-between gap-4">
                    {resumeTarget ? (
                      <>
                        <div className="flex items-center gap-3 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-primary" />
                            {resumeTarget.durationMins} mins
                          </span>
                          <Badge
                            variant={
                              resumeTarget.isCompleted ? "success" : "secondary"
                            }
                          >
                            {resumeTarget.isCompleted
                              ? "Last Visited (Completed)"
                              : "Ready Next"}
                          </Badge>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <Link
                            href={`/student/courses/${resumeTarget.courseId}?lessonId=${resumeTarget.id}`}
                          >
                            <Button className="gap-2">
                              <Play className="h-4 w-4" />
                              <span>Resume Lesson</span>
                            </Button>
                          </Link>
                          {resumeInfo?.nextLesson &&
                            resumeInfo.nextLesson.id !== resumeTarget.id && (
                              <Link
                                href={`/student/courses/${resumeInfo.nextLesson.courseId}?lessonId=${resumeInfo.nextLesson.id}`}
                              >
                                <Button variant="outline">
                                  Next Unfinished Lesson
                                </Button>
                              </Link>
                            )}
                        </div>
                      </>
                    ) : (
                      <Link href="/student/courses">
                        <Button className="gap-2">
                          <BookOpen className="h-4 w-4" />
                          <span>Open Courses</span>
                        </Button>
                      </Link>
                    )}
                  </CardContent>
                </Card>

                {/* Graduation Readiness */}
                <Card className="lg:col-span-5">
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-base">
                        Completion Eligibility
                      </CardTitle>
                      <Badge
                        variant={
                          progress?.completion.isEligibleForCompletion
                            ? "success"
                            : "outline"
                        }
                      >
                        {progress?.completion.isEligibleForCompletion
                          ? "Eligible"
                          : "In Progress"}
                      </Badge>
                    </div>
                    <CardDescription className="text-xs">
                      Graduation thresholds for this bootcamp
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs">
                    {progress && (
                      <>
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-2">
                            <CheckCircle2
                              className={`h-4 w-4 ${
                                progress.completion.requirements.mandatoryLessons
                                  .satisfied
                                  ? "text-emerald-500"
                                  : "text-muted-foreground"
                              }`}
                            />
                            Mandatory Lessons
                          </span>
                          <span className="font-semibold">
                            {progress.completion.requirements.mandatoryLessons.current}/
                            {progress.completion.requirements.mandatoryLessons.required}
                          </span>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-2">
                            <CheckCircle2
                              className={`h-4 w-4 ${
                                progress.completion.requirements.attendance.satisfied
                                  ? "text-emerald-500"
                                  : "text-muted-foreground"
                              }`}
                            />
                            Live Attendance
                          </span>
                          <span className="font-semibold">
                            {progress.completion.requirements.attendance.currentPct}% /{" "}
                            {progress.completion.requirements.attendance.requiredPct}%
                          </span>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-2">
                            <CheckCircle2
                              className={`h-4 w-4 ${
                                progress.completion.requirements.assignments.satisfied
                                  ? "text-emerald-500"
                                  : "text-muted-foreground"
                              }`}
                            />
                            Assignment Average
                          </span>
                          <span className="font-semibold">
                            {progress.completion.requirements.assignments.currentPct}% /{" "}
                            {progress.completion.requirements.assignments.requiredPct}%
                          </span>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-2">
                            <CheckCircle2
                              className={`h-4 w-4 ${
                                progress.completion.requirements.capstone.satisfied
                                  ? "text-emerald-500"
                                  : "text-muted-foreground"
                              }`}
                            />
                            Capstone Milestones
                          </span>
                          <span className="font-semibold">
                            {progress.completion.requirements.capstone.approved}/
                            {progress.completion.requirements.capstone.required}
                          </span>
                        </div>
                      </>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Weighted Sub-Metrics + Course Progress */}
              {progress && progress.courseBreakdowns.length > 0 && (
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between">
                    <div>
                      <CardTitle className="text-base">
                        Course Progress Breakdown
                      </CardTitle>
                      <CardDescription className="text-xs">
                        Jump straight into any course module
                      </CardDescription>
                    </div>
                    <Link href="/student/courses">
                      <Button variant="ghost" size="sm" className="gap-1 text-xs">
                        <span>All Courses</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </CardHeader>
                  <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {progress.courseBreakdowns.map((course) => (
                      <Link
                        key={course.courseId}
                        href={`/student/courses/${course.courseId}`}
                        className="group rounded-xl border bg-muted/20 p-4 transition-colors hover:border-primary/40 hover:bg-muted/40"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-semibold text-sm text-foreground group-hover:text-primary line-clamp-1">
                            {course.title}
                          </p>
                          <span className="text-xs font-bold text-primary">
                            {course.percentage}%
                          </span>
                        </div>
                        <Progress value={course.percentage} className="mt-2.5" />
                        <p className="mt-2 text-[11px] text-muted-foreground">
                          {course.completedLessons} of {course.totalLessons}{" "}
                          lessons completed
                        </p>
                      </Link>
                    ))}
                  </CardContent>
                </Card>
              )}

              {/* Upcoming Live Classes + Announcements */}
              <div className="grid gap-6 lg:grid-cols-2">
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between">
                    <div>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <Video className="h-4 w-4 text-primary" />
                        <span>Upcoming Live Classes</span>
                      </CardTitle>
                      <CardDescription className="text-xs">
                        Join on time to automatically qualify your attendance
                      </CardDescription>
                    </div>
                    <Link href="/student/classes">
                      <Button variant="ghost" size="sm" className="gap-1 text-xs">
                        <span>View All</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </CardHeader>
                  <CardContent>
                    {upcomingClasses.length === 0 ? (
                      <p className="py-6 text-center text-xs text-muted-foreground">
                        No upcoming live sessions scheduled for this cohort.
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
                            <Link href="/student/classes" className="shrink-0">
                              <Button size="sm" variant="outline">
                                Open Room
                              </Button>
                            </Link>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Megaphone className="h-4 w-4 text-primary" />
                      <span>Cohort Announcements</span>
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Updates from your instructors and program administrators
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {announcements.length === 0 ? (
                      <p className="py-6 text-center text-xs text-muted-foreground">
                        No announcements posted yet.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {announcements.map((ann) => (
                          <div
                            key={ann.id}
                            className="rounded-lg border bg-muted/20 p-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                                {ann.isPinned && (
                                  <Pin className="h-3.5 w-3.5 text-primary" />
                                )}
                                <span>{ann.title}</span>
                              </p>
                              <span className="text-[11px] text-muted-foreground">
                                {formatDate(ann.createdAt)}
                              </span>
                            </div>
                            <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                              {ann.content}
                            </p>
                            <p className="mt-1.5 text-[11px] font-medium text-muted-foreground">
                              By {ann.author.name}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </>
          )}
        </>
      )}
    </DashboardShell>
  );
}
