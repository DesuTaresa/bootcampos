"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  GraduationCap,
  Search,
  ShieldCheck,
  Star,
  Users,
} from "lucide-react";
import { apiGet, ApiClientError } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import { PublicBootcampSummary, PublicTrainer } from "@/types/api";
import { useAuth } from "@/components/providers/AuthProvider";
import { TopNav } from "@/components/layout/TopNav";
import { PublicApplicationForm } from "@/components/public/PublicApplicationForm";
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
import { Input } from "@/components/ui/input";
import {
  EmptyState,
  ErrorBanner,
  LoadingCardSkeleton,
} from "@/components/ui/states";

export function PublicPortalClient() {
  const { user, getDefaultDashboardPath } = useAuth();

  const [bootcamps, setBootcamps] = useState<PublicBootcampSummary[]>([]);
  const [bootcampsLoading, setBootcampsLoading] = useState(true);
  const [bootcampsError, setBootcampsError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");

  const [trainers, setTrainers] = useState<PublicTrainer[]>([]);
  const [trainersLoading, setTrainersLoading] = useState(true);
  const [trainersError, setTrainersError] = useState<string | null>(null);

  const [selectedBootcampId, setSelectedBootcampId] = useState<string>("");

  const loadBootcamps = useCallback(async (query: string) => {
    setBootcampsLoading(true);
    setBootcampsError(null);
    try {
      const params = new URLSearchParams({ limit: "12" });
      if (query.trim()) params.set("search", query.trim());
      const res = await apiGet<{ bootcamps: PublicBootcampSummary[] }>(
        `/api/public/bootcamps?${params.toString()}`
      );
      setBootcamps(res.data.bootcamps);
    } catch (err) {
      setBootcampsError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load bootcamp programs."
      );
    } finally {
      setBootcampsLoading(false);
    }
  }, []);

  const loadTrainers = useCallback(async () => {
    setTrainersLoading(true);
    setTrainersError(null);
    try {
      const res = await apiGet<{ trainers: PublicTrainer[] }>(
        "/api/public/trainers"
      );
      setTrainers(res.data.trainers);
    } catch (err) {
      setTrainersError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load instructor showcase."
      );
    } finally {
      setTrainersLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBootcamps(appliedSearch);
  }, [appliedSearch, loadBootcamps]);

  useEffect(() => {
    void loadTrainers();
  }, [loadTrainers]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchInput);
  };

  const handleApplyForBootcamp = (bootcampId: string) => {
    setSelectedBootcampId(bootcampId);
    const el = document.getElementById("apply");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <TopNav />

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden border-b bg-gradient-to-b from-primary/5 via-background to-background">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
            <div className="grid items-center gap-10 lg:grid-cols-12">
              <div className="space-y-6 lg:col-span-7">
                <Badge variant="outline" className="gap-1.5 px-3 py-1 text-xs">
                  <GraduationCap className="h-3.5 w-3.5 text-primary" />
                  <span>Cohort-Driven Coding Bootcamp & LMS Platform</span>
                </Badge>

                <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-5xl">
                  Launch Your Engineering Career with Structured Live Cohorts.
                </h1>

                <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                  BootcampOS unifies hands-on curriculum, live instructor-led
                  sessions, GitHub capstone code reviews, proactive mentor
                  support, and verifiable graduation credentials in one platform.
                </p>

                <div className="flex flex-wrap gap-3 pt-1">
                  {user ? (
                    <Link href={getDefaultDashboardPath(user)}>
                      <Button size="lg" className="gap-2">
                        <span>Go to My Dashboard</span>
                        <ArrowRight className="h-4 w-4" />
                      </Button>
                    </Link>
                  ) : (
                    <a href="#apply">
                      <Button size="lg" className="gap-2">
                        <span>Apply for Next Cohort</span>
                        <ArrowRight className="h-4 w-4" />
                      </Button>
                    </a>
                  )}
                  <a href="#programs">
                    <Button variant="outline" size="lg">
                      Browse Programs
                    </Button>
                  </a>
                  <Link href="/verify">
                    <Button variant="ghost" size="lg" className="gap-2">
                      <Award className="h-4 w-4 text-primary" />
                      <span>Verify Certificate</span>
                    </Button>
                  </Link>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:col-span-5">
                <Card>
                  <CardHeader className="pb-2">
                    <BookOpen className="h-5 w-5 text-primary" />
                    <CardTitle className="pt-2 text-base">
                      {bootcampsLoading ? "—" : bootcamps.length} Programs
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <CardDescription className="text-xs">
                      Published tracks with structured modules, labs, and capstones.
                    </CardDescription>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <Users className="h-5 w-5 text-primary" />
                    <CardTitle className="pt-2 text-base">
                      {trainersLoading ? "—" : trainers.length} Mentors
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <CardDescription className="text-xs">
                      Practicing engineers leading live sessions and PR reviews.
                    </CardDescription>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <ShieldCheck className="h-5 w-5 text-primary" />
                    <CardTitle className="pt-2 text-base">
                      Early Warning Care
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <CardDescription className="text-xs">
                      Automated progress & attendance health checks keep you on track.
                    </CardDescription>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <Award className="h-5 w-5 text-primary" />
                    <CardTitle className="pt-2 text-base">
                      SHA-256 Credentials
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <CardDescription className="text-xs">
                      Tamper-evident digital certificates verifiable by employers.
                    </CardDescription>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        </section>

        {/* Bootcamp Catalog */}
        <section id="programs" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-primary">
                Program Catalog
              </p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                Published Bootcamps
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Inspect full syllabi, active batch schedules, and completion rules.
              </p>
            </div>

            <form
              onSubmit={handleSearchSubmit}
              className="flex w-full gap-2 sm:w-80"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search programs..."
                  className="pl-9"
                  aria-label="Search bootcamps"
                />
              </div>
              <Button type="submit" variant="secondary">
                Search
              </Button>
            </form>
          </div>

          <div className="mt-8">
            {bootcampsLoading ? (
              <LoadingCardSkeleton count={3} />
            ) : bootcampsError ? (
              <ErrorBanner
                message={bootcampsError}
                onRetry={() => void loadBootcamps(appliedSearch)}
              />
            ) : bootcamps.length === 0 ? (
              <EmptyState
                title="No matching bootcamps found"
                description={
                  appliedSearch
                    ? `No published programs matched "${appliedSearch}". Try clearing your search filter.`
                    : "No published bootcamp programs are currently listed. Check back soon or submit an inquiry below."
                }
                action={
                  appliedSearch ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSearchInput("");
                        setAppliedSearch("");
                      }}
                    >
                      Reset Search
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {bootcamps.map((bootcamp) => (
                  <Card
                    key={bootcamp.id}
                    className="flex flex-col justify-between transition-shadow hover:shadow-md"
                  >
                    <div>
                      <CardHeader>
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="secondary" className="gap-1">
                            <Clock className="h-3 w-3" />
                            <span>{bootcamp.durationWeeks} Weeks</span>
                          </Badge>
                          <span className="text-sm font-bold text-primary">
                            {formatCurrency(bootcamp.price)}
                          </span>
                        </div>
                        <CardTitle className="pt-3 text-lg">
                          {bootcamp.title}
                        </CardTitle>
                        <CardDescription className="line-clamp-3 text-xs leading-relaxed">
                          {bootcamp.description}
                        </CardDescription>
                      </CardHeader>

                      <CardContent className="space-y-3">
                        {bootcamp.objectives && (
                          <div className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
                            <span className="font-semibold text-foreground">
                              Outcomes:{" "}
                            </span>
                            <span className="line-clamp-2">
                              {bootcamp.objectives}
                            </span>
                          </div>
                        )}

                        <div className="flex items-center gap-4 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <BookOpen className="h-3.5 w-3.5 text-primary" />
                            {bootcamp._count.courses}{" "}
                            {bootcamp._count.courses === 1 ? "Course" : "Courses"}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5 text-primary" />
                            {bootcamp._count.batches}{" "}
                            {bootcamp._count.batches === 1
                              ? "Active Batch"
                              : "Active Batches"}
                          </span>
                        </div>
                      </CardContent>
                    </div>

                    <CardFooter className="gap-2 border-t pt-4">
                      <Link
                        href={`/bootcamps/${bootcamp.slug}`}
                        className="flex-1"
                      >
                        <Button variant="outline" size="sm" className="w-full">
                          View Curriculum
                        </Button>
                      </Link>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => handleApplyForBootcamp(bootcamp.id)}
                      >
                        Apply
                      </Button>
                    </CardFooter>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Trainer Showcase */}
        <section id="trainers" className="border-y bg-muted/30">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-primary">
                Faculty & Mentors
              </p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                Learn Directly from Industry Practitioners
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Dedicated cohort trainers oversee live classes, code reviews, and 1-on-1 counseling.
              </p>
            </div>

            <div className="mt-8">
              {trainersLoading ? (
                <LoadingCardSkeleton count={3} />
              ) : trainersError ? (
                <ErrorBanner
                  message={trainersError}
                  onRetry={() => void loadTrainers()}
                />
              ) : trainers.length === 0 ? (
                <EmptyState
                  title="Instructor profiles coming soon"
                  description="Faculty mentors will appear here once assigned to active cohorts."
                />
              ) : (
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {trainers.map((trainer) => {
                    const profile = trainer.trainerProfile;
                    const initials = trainer.name
                      .split(" ")
                      .map((part) => part[0])
                      .join("")
                      .slice(0, 2)
                      .toUpperCase();

                    return (
                      <Card key={trainer.id}>
                        <CardHeader className="flex flex-row items-center gap-3 space-y-0">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                            {initials || "TR"}
                          </div>
                          <div className="min-w-0">
                            <CardTitle className="truncate text-base">
                              {trainer.name}
                            </CardTitle>
                            <CardDescription className="truncate text-xs">
                              {profile?.specialization || "Bootcamp Instructor"}
                            </CardDescription>
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-3">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <Badge variant="outline">
                              {profile?.experienceYears ?? 0}+ yrs experience
                            </Badge>
                            {profile && profile.ratingCount > 0 && (
                              <Badge variant="warning" className="gap-1">
                                <Star className="h-3 w-3 fill-current" />
                                <span>
                                  {profile.ratingAverage.toFixed(1)} (
                                  {profile.ratingCount})
                                </span>
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs leading-relaxed text-muted-foreground line-clamp-3">
                            {profile?.bio ||
                              "Mentoring bootcamp learners through real-world software architecture, testing, and production deployment."}
                          </p>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Application / Contact Section */}
        <section id="apply" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="grid gap-8 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-5">
              <p className="text-xs font-bold uppercase tracking-wider text-primary">
                Admissions & Contact
              </p>
              <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                Ready to Join an Upcoming Cohort?
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Tell us which program fits your goals or ask our admissions team
                about prerequisites, batch schedules, and tuition installments.
              </p>

              <ul className="space-y-3 pt-2 text-sm text-foreground">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <span>
                    Structured LMS progression with lessons, live classes, quizzes, and milestones
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <span>
                    Transparent graduation requirements and cryptographic certificate verification
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <span>
                    Flexible student portal, invoice receipts, and cohort leaderboards
                  </span>
                </li>
              </ul>

              <div className="rounded-xl border bg-muted/40 p-4 text-xs text-muted-foreground">
                <p className="font-semibold text-foreground">
                  Employer or Verifier?
                </p>
                <p className="mt-1">
                  Validate any graduate credential code immediately on our public portal.
                </p>
                <Link href="/verify" className="mt-2 inline-flex font-semibold text-primary hover:underline">
                  Verify a Certificate →
                </Link>
              </div>
            </div>

            <div className="lg:col-span-7">
              <PublicApplicationForm
                bootcamps={bootcamps}
                defaultBootcampId={selectedBootcampId}
              />
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t bg-card py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-xs text-muted-foreground sm:flex-row sm:px-6">
          <div className="flex items-center gap-2 font-semibold text-foreground">
            <GraduationCap className="h-4 w-4 text-primary" />
            <span>BootcampOS</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <a href="#programs" className="hover:text-foreground">
              Programs
            </a>
            <a href="#trainers" className="hover:text-foreground">
              Mentors
            </a>
            <a href="#apply" className="hover:text-foreground">
              Admissions
            </a>
            <Link href="/verify" className="hover:text-foreground">
              Verify Certificate
            </Link>
            <Link href="/login" className="hover:text-foreground">
              Sign In
            </Link>
            <Link href="/register" className="hover:text-foreground">
              Register
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
