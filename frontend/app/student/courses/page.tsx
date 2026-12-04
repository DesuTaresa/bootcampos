"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Clock,
  Layers,
  Play,
  PlayCircle,
  Sparkles,
} from "lucide-react";
import { apiGet, ApiClientError } from "@/lib/api";
import { useStudentEnrollment } from "@/lib/useStudentEnrollment";
import {
  ContinueLearningInfo,
  EnrollmentProgressReport,
  LmsCourseItem,
} from "@/types/api";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  EmptyState,
  ErrorBanner,
  LoadingCardSkeleton,
} from "@/components/ui/states";

export default function StudentCoursesPage() {
  const {
    activeEnrollment,
    loading: enrollmentLoading,
    error: enrollmentError,
    reload: reloadEnrollments,
  } = useStudentEnrollment();

  const [courses, setCourses] = useState<LmsCourseItem[]>([]);
  const [progress, setProgress] = useState<EnrollmentProgressReport | null>(
    null
  );
  const [resumeInfo, setResumeInfo] = useState<ContinueLearningInfo | null>(
    null
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCourses = useCallback(async () => {
    if (!activeEnrollment) return;
    setLoading(true);
    setError(null);
    try {
      const [coursesRes, progRes, contRes] = await Promise.all([
        apiGet<{ courses: LmsCourseItem[] }>(
          `/api/courses?bootcampId=${activeEnrollment.batch.bootcampId}`
        ),
        apiGet<{ progress: EnrollmentProgressReport }>(
          `/api/progress/enrollments/${activeEnrollment.id}`
        ),
        apiGet<ContinueLearningInfo>(
          `/api/progress/enrollments/${activeEnrollment.id}/continue`
        ),
      ]);
      setCourses(coursesRes.data.courses);
      setProgress(progRes.data.progress);
      setResumeInfo(contRes.data);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load bootcamp courses."
      );
    } finally {
      setLoading(false);
    }
  }, [activeEnrollment]);

  useEffect(() => {
    if (activeEnrollment) {
      void loadCourses();
    }
  }, [activeEnrollment, loadCourses]);

  const resumeTarget = resumeInfo?.lastAccessedLesson || resumeInfo?.nextLesson;

  return (
    <DashboardShell allowedRoles={["STUDENT"]}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            Curriculum & Lessons
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Courses & Modules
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

      {enrollmentLoading || (loading && courses.length === 0) ? (
        <LoadingCardSkeleton count={3} />
      ) : !activeEnrollment ? (
        <EmptyState
          title="No Enrolled Courses Found"
          description="Enroll in an active bootcamp cohort to unlock lessons, videos, and downloadable resources."
          action={
            <Link href="/#programs">
              <Button>Explore Bootcamps</Button>
            </Link>
          }
        />
      ) : error ? (
        <ErrorBanner message={error} onRetry={() => void loadCourses()} />
      ) : (
        <div className="space-y-6">
          {resumeTarget && (
            <Card className="border-primary/25 bg-gradient-to-r from-primary/5 via-card to-card">
              <CardContent className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Resume Where You Left Off</span>
                  </div>
                  <p className="text-base font-bold text-foreground">
                    {resumeTarget.title}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {resumeTarget.courseTitle} · {resumeTarget.moduleTitle} ·{" "}
                    {resumeTarget.durationMins} mins
                  </p>
                </div>
                <Link
                  href={`/student/courses/${resumeTarget.courseId}?lessonId=${resumeTarget.id}`}
                  className="shrink-0"
                >
                  <Button className="gap-2">
                    <Play className="h-4 w-4" />
                    <span>Open Lesson</span>
                  </Button>
                </Link>
              </CardContent>
            </Card>
          )}

          {courses.length === 0 ? (
            <EmptyState
              title="Curriculum Being Prepared"
              description="Instructors have not published courses for this bootcamp yet."
            />
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {courses.map((course, idx) => {
                const breakdown = progress?.courseBreakdowns.find(
                  (cb) => cb.courseId === course.id
                );
                const totalLessons = course.modules.reduce(
                  (acc, mod) => acc + mod.lessons.length,
                  0
                );
                const totalMins = course.modules.reduce(
                  (acc, mod) =>
                    acc + mod.lessons.reduce((mAcc, l) => mAcc + l.durationMins, 0),
                  0
                );

                return (
                  <Card
                    key={course.id}
                    className="flex flex-col justify-between transition-shadow hover:shadow-md"
                  >
                    <div>
                      <CardHeader>
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="outline">Course {idx + 1}</Badge>
                          <span className="text-xs font-bold text-primary">
                            {breakdown?.percentage ?? 0}% Complete
                          </span>
                        </div>
                        <CardTitle className="pt-2 text-lg">
                          {course.title}
                        </CardTitle>
                        {course.description && (
                          <CardDescription className="line-clamp-2 text-xs">
                            {course.description}
                          </CardDescription>
                        )}
                      </CardHeader>

                      <CardContent className="space-y-4">
                        <Progress value={breakdown?.percentage ?? 0} />

                        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <Layers className="h-3.5 w-3.5 text-primary" />
                            {course.modules.length}{" "}
                            {course.modules.length === 1 ? "Module" : "Modules"}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <PlayCircle className="h-3.5 w-3.5 text-primary" />
                            {breakdown?.completedLessons ?? 0}/{totalLessons} Lessons
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-primary" />
                            {totalMins}m
                          </span>
                        </div>

                        {course.modules.length > 0 && (
                          <div className="rounded-lg border bg-muted/25 p-3">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                              Modules Inside
                            </p>
                            <ul className="mt-1.5 space-y-1 text-xs text-foreground">
                              {course.modules.slice(0, 3).map((mod) => (
                                <li key={mod.id} className="truncate">
                                  • {mod.title}
                                </li>
                              ))}
                              {course.modules.length > 3 && (
                                <li className="text-[11px] text-muted-foreground">
                                  +{course.modules.length - 3} more module(s)
                                </li>
                              )}
                            </ul>
                          </div>
                        )}
                      </CardContent>
                    </div>

                    <CardFooter className="border-t pt-4">
                      <Link
                        href={`/student/courses/${course.id}`}
                        className="w-full"
                      >
                        <Button className="w-full gap-2" size="sm">
                          <BookOpen className="h-4 w-4" />
                          <span>Open Course Viewer</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    </CardFooter>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}
    </DashboardShell>
  );
}
