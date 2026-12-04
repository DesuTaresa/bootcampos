"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Circle,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Layers,
  PlayCircle,
  Sparkles,
  Video,
} from "lucide-react";
import { apiGet, apiPost, ApiClientError } from "@/lib/api";
import { useStudentEnrollment } from "@/lib/useStudentEnrollment";
import {
  EnrollmentProgressReport,
  LmsCourseItem,
  LmsLessonDetail,
  LmsLessonSummary,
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
import { Progress } from "@/components/ui/progress";
import {
  EmptyState,
  ErrorBanner,
  LoadingSpinner,
} from "@/components/ui/states";

function getEmbedUrl(rawUrl: string): {
  type: "iframe" | "video" | "link";
  src: string;
} {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();

    if (host.includes("youtube.com")) {
      const vid = parsed.searchParams.get("v");
      if (vid) {
        return { type: "iframe", src: `https://www.youtube.com/embed/${vid}` };
      }
      if (parsed.pathname.startsWith("/embed/")) {
        return { type: "iframe", src: rawUrl };
      }
    }

    if (host === "youtu.be") {
      const vid = parsed.pathname.replace("/", "");
      if (vid) {
        return { type: "iframe", src: `https://www.youtube.com/embed/${vid}` };
      }
    }

    if (host.includes("vimeo.com")) {
      const match = parsed.pathname.match(/\/(\d+)/);
      if (match?.[1]) {
        return {
          type: "iframe",
          src: `https://player.vimeo.com/video/${match[1]}`,
        };
      }
    }

    if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(parsed.pathname)) {
      return { type: "video", src: rawUrl };
    }

    return { type: "link", src: rawUrl };
  } catch {
    return { type: "link", src: rawUrl };
  }
}

function CourseViewerContent() {
  const params = useParams<{ courseId: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const courseId = params?.courseId;
  const queryLessonId = searchParams.get("lessonId");

  const { activeEnrollment } = useStudentEnrollment();

  const [course, setCourse] = useState<LmsCourseItem | null>(null);
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set());
  const [selectedLessonId, setSelectedLessonId] = useState<string>("");
  const [lessonDetail, setLessonDetail] = useState<LmsLessonDetail | null>(null);

  const [courseLoading, setCourseLoading] = useState(true);
  const [lessonLoading, setLessonLoading] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [xpBanner, setXpBanner] = useState<string | null>(null);

  const orderedLessons = useMemo<
    Array<LmsLessonSummary & { moduleTitle: string }>
  >(() => {
    if (!course) return [];
    return course.modules.flatMap((m) =>
      m.lessons.map((l) => ({ ...l, moduleTitle: m.title }))
    );
  }, [course]);

  const loadCourseAndProgress = useCallback(async () => {
    if (!courseId) return;
    setCourseLoading(true);
    setError(null);
    try {
      const courseRes = await apiGet<{ course: LmsCourseItem }>(
        `/api/courses/${courseId}`
      );
      const loadedCourse = courseRes.data.course;
      setCourse(loadedCourse);

      let completed = new Set<string>();
      let lastAccessedId: string | null = null;

      if (activeEnrollment) {
        try {
          const progRes = await apiGet<{ progress: EnrollmentProgressReport }>(
            `/api/progress/enrollments/${activeEnrollment.id}`
          );
          completed = new Set(progRes.data.progress.completedLessonIds || []);
          lastAccessedId = progRes.data.progress.lastAccessedLessonId;
        } catch {
          // ignore if progress endpoint is unavailable for admin viewer
        }
      }

      setCompletedIds(completed);

      const allLessons = loadedCourse.modules.flatMap((m) => m.lessons);
      const initialId =
        (queryLessonId &&
          allLessons.some((l) => l.id === queryLessonId) &&
          queryLessonId) ||
        (lastAccessedId &&
          allLessons.some((l) => l.id === lastAccessedId) &&
          lastAccessedId) ||
        allLessons.find((l) => !completed.has(l.id))?.id ||
        allLessons[0]?.id ||
        "";

      setSelectedLessonId(initialId);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load course content."
      );
    } finally {
      setCourseLoading(false);
    }
  }, [courseId, activeEnrollment, queryLessonId]);

  useEffect(() => {
    void loadCourseAndProgress();
  }, [loadCourseAndProgress]);

  const loadLessonAndTrackVisit = useCallback(
    async (lessonId: string) => {
      if (!lessonId) {
        setLessonDetail(null);
        return;
      }
      setLessonLoading(true);
      setXpBanner(null);
      try {
        const res = await apiGet<{ lesson: LmsLessonDetail }>(
          `/api/lessons/${lessonId}`
        );
        setLessonDetail(res.data.lesson);

        if (activeEnrollment) {
          void apiPost(`/api/progress/lessons/${lessonId}/visit`).catch(
            () => undefined
          );
        }
      } catch (err) {
        setError(
          err instanceof ApiClientError
            ? err.message
            : "Unable to load selected lesson."
        );
      } finally {
        setLessonLoading(false);
      }
    },
    [activeEnrollment]
  );

  useEffect(() => {
    if (selectedLessonId) {
      void loadLessonAndTrackVisit(selectedLessonId);
    }
  }, [selectedLessonId, loadLessonAndTrackVisit]);

  const handleSelectLesson = (lessonId: string) => {
    setSelectedLessonId(lessonId);
    if (courseId) {
      router.replace(`/student/courses/${courseId}?lessonId=${lessonId}`);
    }
  };

  const handleCompleteLesson = async () => {
    if (!lessonDetail) return;
    setCompleting(true);
    setError(null);
    setXpBanner(null);

    try {
      const res = await apiPost<{
        xpAwarded: number;
        summary: EnrollmentProgressReport;
      }>(`/api/progress/lessons/${lessonDetail.id}/complete`);

      setCompletedIds(new Set(res.data.summary.completedLessonIds));
      if (res.data.xpAwarded > 0) {
        setXpBanner(
          `Lesson completed! +${res.data.xpAwarded} XP awarded toward your cohort progress.`
        );
      } else {
        setXpBanner("Lesson is marked complete.");
      }
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not mark lesson complete."
      );
    } finally {
      setCompleting(false);
    }
  };

  const activeIndex = orderedLessons.findIndex(
    (l) => l.id === selectedLessonId
  );
  const prevLesson = activeIndex > 0 ? orderedLessons[activeIndex - 1] : null;
  const nextLesson =
    activeIndex >= 0 && activeIndex < orderedLessons.length - 1
      ? orderedLessons[activeIndex + 1]
      : null;

  const completedInCourseCount = orderedLessons.filter((l) =>
    completedIds.has(l.id)
  ).length;
  const coursePct =
    orderedLessons.length > 0
      ? Math.round((completedInCourseCount / orderedLessons.length) * 100)
      : 100;

  const isSelectedComplete = Boolean(
    lessonDetail && completedIds.has(lessonDetail.id)
  );
  const videoMedia = lessonDetail?.videoUrl
    ? getEmbedUrl(lessonDetail.videoUrl)
    : null;

  return (
    <DashboardShell allowedRoles={["STUDENT"]}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <Link href="/student/courses">
            <Button variant="ghost" size="sm" className="gap-1.5 pl-0 text-xs">
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Courses</span>
            </Button>
          </Link>
          <h1 className="text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
            {course?.title || "Course Lesson Viewer"}
          </h1>
        </div>

        {course && (
          <div className="w-full space-y-1.5 sm:w-64">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Course Progress</span>
              <span className="font-bold text-primary">
                {completedInCourseCount}/{orderedLessons.length} ({coursePct}%)
              </span>
            </div>
            <Progress value={coursePct} />
          </div>
        )}
      </div>

      {error && (
        <ErrorBanner message={error} onRetry={() => void loadCourseAndProgress()} />
      )}

      {courseLoading ? (
        <LoadingSpinner label="Loading syllabus and lesson viewer..." />
      ) : !course ? (
        <EmptyState
          title="Course Not Found"
          description="You may not have access to this course or it was removed."
          action={
            <Link href="/student/courses">
              <Button>Return to Courses</Button>
            </Link>
          }
        />
      ) : orderedLessons.length === 0 ? (
        <EmptyState
          title="No Lessons Published Yet"
          description="Lessons will appear in this syllabus once your instructor adds them."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Syllabus Tree */}
          <Card className="h-fit lg:col-span-4">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Layers className="h-4 w-4 text-primary" />
                <span>Course Syllabus</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Select any lesson to watch and track completion
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {course.modules.map((mod) => (
                <div key={mod.id} className="space-y-1.5">
                  <p className="px-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    {mod.title}
                  </p>
                  <div className="space-y-1">
                    {mod.lessons.map((lesson) => {
                      const isDone = completedIds.has(lesson.id);
                      const isActive = lesson.id === selectedLessonId;
                      return (
                        <button
                          key={lesson.id}
                          type="button"
                          onClick={() => handleSelectLesson(lesson.id)}
                          className={`flex w-full items-start gap-2.5 rounded-lg border px-3 py-2.5 text-left text-xs transition-colors ${
                            isActive
                              ? "border-primary bg-primary/10 text-foreground"
                              : "border-transparent bg-muted/25 text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                          }`}
                        >
                          {isDone ? (
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                          ) : (
                            <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold leading-snug text-foreground">
                              {lesson.title}
                            </p>
                            <div className="mt-1 flex items-center gap-2 text-[11px] text-muted-foreground">
                              <span>{lesson.durationMins}m</span>
                              {lesson.isMandatory && (
                                <span className="font-medium text-primary">
                                  Mandatory
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Main Lesson Viewer */}
          <div className="space-y-4 lg:col-span-8">
            {xpBanner && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                <Sparkles className="h-4 w-4 shrink-0" />
                <span>{xpBanner}</span>
              </div>
            )}

            {lessonLoading || !lessonDetail ? (
              <Card>
                <CardContent className="py-16">
                  <LoadingSpinner label="Loading lesson materials..." />
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardHeader className="border-b">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline">
                        {lessonDetail.module.title}
                      </Badge>
                      <Badge variant="secondary" className="gap-1">
                        <Clock className="h-3 w-3" />
                        <span>{lessonDetail.durationMins} mins</span>
                      </Badge>
                      {lessonDetail.isMandatory && (
                        <Badge variant="default">Mandatory</Badge>
                      )}
                    </div>

                    {isSelectedComplete && (
                      <Badge variant="success" className="gap-1">
                        <CheckCircle2 className="h-3 w-3" />
                        <span>Completed</span>
                      </Badge>
                    )}
                  </div>
                  <CardTitle className="pt-2 text-2xl font-bold">
                    {lessonDetail.title}
                  </CardTitle>
                </CardHeader>

                <CardContent className="space-y-6 pt-6">
                  {/* Video Player */}
                  {videoMedia && (
                    <div className="space-y-2">
                      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        <Video className="h-3.5 w-3.5 text-primary" />
                        <span>Video Lecture</span>
                      </p>
                      {videoMedia.type === "iframe" ? (
                        <div className="aspect-video w-full overflow-hidden rounded-xl border bg-black">
                          <iframe
                            src={videoMedia.src}
                            title={lessonDetail.title}
                            className="h-full w-full"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                          />
                        </div>
                      ) : videoMedia.type === "video" ? (
                        <video
                          controls
                          src={videoMedia.src}
                          className="aspect-video w-full rounded-xl border bg-black"
                        />
                      ) : (
                        <div className="flex flex-col gap-3 rounded-xl border bg-muted/30 p-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex items-center gap-2.5 text-sm">
                            <PlayCircle className="h-5 w-5 text-primary" />
                            <span className="font-medium text-foreground">
                              External Video Session Resource
                            </span>
                          </div>
                          <a
                            href={videoMedia.src}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <Button size="sm" variant="outline" className="gap-1.5">
                              <span>Watch Video</span>
                              <ExternalLink className="h-3.5 w-3.5" />
                            </Button>
                          </a>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Attachment / PDF Download */}
                  {lessonDetail.attachmentUrl && (
                    <div className="flex flex-col gap-3 rounded-xl border bg-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-3">
                        <FileText className="h-5 w-5 shrink-0 text-primary" />
                        <div>
                          <p className="text-sm font-semibold text-foreground">
                            Downloadable Lesson Materials / Slides
                          </p>
                          <p className="text-xs text-muted-foreground break-all">
                            {lessonDetail.attachmentUrl}
                          </p>
                        </div>
                      </div>
                      <a
                        href={lessonDetail.attachmentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0"
                      >
                        <Button size="sm" variant="outline" className="gap-1.5">
                          <Download className="h-3.5 w-3.5" />
                          <span>Download Resource</span>
                        </Button>
                      </a>
                    </div>
                  )}

                  {/* Written Content */}
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Lesson Notes & Lab Instructions
                    </p>
                    {lessonDetail.content ? (
                      <div className="rounded-xl border bg-muted/20 p-5 text-sm leading-relaxed whitespace-pre-wrap text-foreground">
                        {lessonDetail.content}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground">
                        No written notes attached to this lesson. Review the
                        lecture video or downloadable materials above.
                      </div>
                    )}
                  </div>

                  {/* Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-5">
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={!prevLesson}
                        onClick={() =>
                          prevLesson && handleSelectLesson(prevLesson.id)
                        }
                        className="gap-1.5"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>Previous</span>
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={!nextLesson}
                        onClick={() =>
                          nextLesson && handleSelectLesson(nextLesson.id)
                        }
                        className="gap-1.5"
                      >
                        <span>Next</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>

                    <Button
                      type="button"
                      disabled={completing || isSelectedComplete}
                      onClick={() => void handleCompleteLesson()}
                      className="gap-2"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>
                        {completing
                          ? "Saving..."
                          : isSelectedComplete
                          ? "Lesson Completed"
                          : "Mark Complete (+10 XP)"}
                      </span>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}
    </DashboardShell>
  );
}

export default function CourseViewerPage() {
  return (
    <Suspense fallback={<LoadingSpinner label="Opening LMS course viewer..." />}>
      <CourseViewerContent />
    </Suspense>
  );
}
