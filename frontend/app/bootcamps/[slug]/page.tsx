"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Layers,
  PlayCircle,
  ShieldCheck,
  Users,
} from "lucide-react";
import { apiGet, ApiClientError } from "@/lib/api";
import { formatCurrency, formatDate } from "@/lib/utils";
import { PublicBootcampDetail } from "@/types/api";
import { TopNav } from "@/components/layout/TopNav";
import { PublicApplicationForm } from "@/components/public/PublicApplicationForm";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ErrorBanner, LoadingSpinner } from "@/components/ui/states";

export default function BootcampDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug;

  const [bootcamp, setBootcamp] = useState<PublicBootcampDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiGet<{ bootcamp: PublicBootcampDetail }>(
        `/api/public/bootcamps/${encodeURIComponent(slug)}`
      );
      setBootcamp(res.data.bootcamp);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load bootcamp program details."
      );
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <TopNav />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
        <div className="mb-6">
          <Link href="/#programs">
            <Button variant="ghost" size="sm" className="gap-1.5 pl-0">
              <ArrowLeft className="h-4 w-4" />
              <span>Back to All Programs</span>
            </Button>
          </Link>
        </div>

        {loading ? (
          <LoadingSpinner label="Loading bootcamp curriculum and cohorts..." />
        ) : error || !bootcamp ? (
          <ErrorBanner
            message={error || "Bootcamp program not found."}
            onRetry={() => void loadDetail()}
          />
        ) : (
          <div className="space-y-10">
            {/* Header Summary */}
            <Card className="border-primary/20 bg-gradient-to-br from-primary/5 via-card to-card">
              <CardHeader className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="default" className="gap-1">
                    <Clock className="h-3 w-3" />
                    <span>{bootcamp.durationWeeks} Weeks</span>
                  </Badge>
                  <Badge variant="secondary">
                    Tuition: {formatCurrency(bootcamp.price)}
                  </Badge>
                  <Badge variant="outline">
                    {bootcamp.batches.length}{" "}
                    {bootcamp.batches.length === 1
                      ? "Active Cohort"
                      : "Active Cohorts"}
                  </Badge>
                </div>

                <div>
                  <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-4xl">
                    {bootcamp.title}
                  </h1>
                  <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                    {bootcamp.description}
                  </p>
                </div>
              </CardHeader>

              <CardContent className="grid gap-4 border-t pt-6 sm:grid-cols-3">
                <div className="rounded-lg border bg-background/70 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Attendance Threshold
                  </p>
                  <p className="mt-1 text-xl font-bold text-foreground">
                    {bootcamp.minAttendancePct}%+
                  </p>
                </div>

                <div className="rounded-lg border bg-background/70 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Assignment Average
                  </p>
                  <p className="mt-1 text-xl font-bold text-foreground">
                    {bootcamp.minAssignmentAvgPct}%+
                  </p>
                </div>

                <div className="rounded-lg border bg-background/70 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Capstone Project
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-xl font-bold text-foreground">
                    <ShieldCheck className="h-5 w-5 text-primary" />
                    <span>
                      {bootcamp.requireCapstone ? "Required" : "Optional"}
                    </span>
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Objectives & Prerequisites */}
            {(bootcamp.objectives || bootcamp.requirements) && (
              <div className="grid gap-6 md:grid-cols-2">
                {bootcamp.objectives && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <CheckCircle2 className="h-4 w-4 text-primary" />
                        <span>Learning Objectives</span>
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                        {bootcamp.objectives}
                      </p>
                    </CardContent>
                  </Card>
                )}

                {bootcamp.requirements && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <BookOpen className="h-4 w-4 text-primary" />
                        <span>Prerequisites & Requirements</span>
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                        {bootcamp.requirements}
                      </p>
                    </CardContent>
                  </Card>
                )}
              </div>
            )}

            {/* Syllabus + Cohorts */}
            <div className="grid gap-8 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-7">
                <div>
                  <h2 className="text-xl font-bold text-foreground">
                    Curriculum Syllabus
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    Courses, modules, and lesson breakdown for this program.
                  </p>
                </div>

                {bootcamp.courses.length === 0 ? (
                  <Card>
                    <CardContent className="py-8 text-center text-sm text-muted-foreground">
                      Syllabus modules are being finalized for this bootcamp.
                    </CardContent>
                  </Card>
                ) : (
                  <div className="space-y-4">
                    {bootcamp.courses.map((course, cIdx) => (
                      <Card key={course.id}>
                        <CardHeader className="pb-3">
                          <div className="flex items-center justify-between gap-2">
                            <Badge variant="outline">Course {cIdx + 1}</Badge>
                            <span className="text-xs text-muted-foreground">
                              {course.modules.length}{" "}
                              {course.modules.length === 1
                                ? "Module"
                                : "Modules"}
                            </span>
                          </div>
                          <CardTitle className="pt-2 text-lg">
                            {course.title}
                          </CardTitle>
                          {course.description && (
                            <CardDescription className="text-xs">
                              {course.description}
                            </CardDescription>
                          )}
                        </CardHeader>
                        <CardContent className="space-y-3">
                          {course.modules.map((mod) => (
                            <div
                              key={mod.id}
                              className="rounded-lg border bg-muted/30 p-3"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                                  <Layers className="h-3.5 w-3.5 text-primary" />
                                  <span>{mod.title}</span>
                                </p>
                                <span className="text-xs text-muted-foreground">
                                  {mod.lessons.length}{" "}
                                  {mod.lessons.length === 1
                                    ? "lesson"
                                    : "lessons"}
                                </span>
                              </div>
                              {mod.lessons.length > 0 && (
                                <ul className="mt-2 space-y-1 border-t pt-2">
                                  {mod.lessons.map((lesson) => (
                                    <li
                                      key={lesson.id}
                                      className="flex items-center justify-between gap-2 text-xs text-muted-foreground"
                                    >
                                      <span className="flex items-center gap-1.5">
                                        <PlayCircle className="h-3 w-3 shrink-0 text-primary/70" />
                                        <span>{lesson.title}</span>
                                      </span>
                                      {lesson.durationMins > 0 && (
                                        <span className="shrink-0">
                                          {lesson.durationMins}m
                                        </span>
                                      )}
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          ))}
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-6 lg:col-span-5">
                <div className="space-y-4">
                  <div>
                    <h2 className="text-xl font-bold text-foreground">
                      Active Cohorts
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      Upcoming and active batch schedules.
                    </p>
                  </div>

                  {bootcamp.batches.length === 0 ? (
                    <Card>
                      <CardContent className="py-6 text-center text-sm text-muted-foreground">
                        New batch dates will be announced soon. Apply below to
                        join the waitlist.
                      </CardContent>
                    </Card>
                  ) : (
                    <div className="space-y-3">
                      {bootcamp.batches.map((batch) => (
                        <Card key={batch.id}>
                          <CardHeader className="pb-2">
                            <div className="flex items-center justify-between gap-2">
                              <CardTitle className="text-base">
                                {batch.name}
                              </CardTitle>
                              <Badge variant="outline" className="font-mono text-[11px]">
                                {batch.code}
                              </Badge>
                            </div>
                          </CardHeader>
                          <CardContent className="space-y-2 text-xs text-muted-foreground">
                            <div className="flex items-center gap-2">
                              <Calendar className="h-3.5 w-3.5 text-primary" />
                              <span>
                                {formatDate(batch.startDate)} –{" "}
                                {formatDate(batch.endDate)}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Users className="h-3.5 w-3.5 text-primary" />
                              <span>Cohort capacity: {batch.maxStudents} seats</span>
                            </div>
                            {batch.trainerAssignments.length > 0 && (
                              <div className="pt-1">
                                <span className="font-semibold text-foreground">
                                  Trainers:{" "}
                                </span>
                                {batch.trainerAssignments
                                  .map(
                                    (ta) =>
                                      `${ta.user.name}${ta.isLead ? " (Lead)" : ""}`
                                  )
                                  .join(", ")}
                              </div>
                            )}
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  )}
                </div>

                <PublicApplicationForm
                  defaultBootcampId={bootcamp.id}
                  lockBootcampSelection
                  title={`Apply for ${bootcamp.title}`}
                  description="Submit your details and motivation to be considered for the next cohort."
                />
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
