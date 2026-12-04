"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Award,
  CheckCircle2,
  Eye,
  EyeOff,
  Flame,
  Lock,
  Medal,
  Sparkles,
  Trophy,
  Zap,
} from "lucide-react";
import { apiGet, apiPost, ApiClientError } from "@/lib/api";
import { useStudentEnrollment } from "@/lib/useStudentEnrollment";
import { formatDate, formatDateTime } from "@/lib/utils";
import {
  LeaderboardEntry,
  StudentGamificationProfile,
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

export default function StudentLeaderboardPage() {
  const {
    activeEnrollment,
    loading: enrollmentLoading,
    error: enrollmentError,
    reload: reloadEnrollments,
  } = useStudentEnrollment();

  const [profile, setProfile] = useState<StudentGamificationProfile | null>(
    null
  );
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [anonymousMode, setAnonymousMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [badgeBanner, setBadgeBanner] = useState<string | null>(null);

  const loadGamification = useCallback(async () => {
    if (!activeEnrollment) return;
    setLoading(true);
    setError(null);
    try {
      const [profRes, lbRes] = await Promise.all([
        apiGet<{ gamification: StudentGamificationProfile }>(
          `/api/gamification/enrollments/${activeEnrollment.id}/profile`
        ),
        apiGet<{ leaderboard: LeaderboardEntry[] }>(
          `/api/gamification/batches/${activeEnrollment.batchId}/leaderboard?anonymous=${anonymousMode}`
        ),
      ]);

      setProfile(profRes.data.gamification);
      setLeaderboard(lbRes.data.leaderboard);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load gamification profile and leaderboard."
      );
    } finally {
      setLoading(false);
    }
  }, [activeEnrollment, anonymousMode]);

  useEffect(() => {
    if (activeEnrollment) {
      void loadGamification();
    }
  }, [activeEnrollment, loadGamification]);

  const handleEvaluateBadges = async () => {
    if (!activeEnrollment) return;
    setEvaluating(true);
    setBadgeBanner(null);
    setError(null);
    try {
      const res = await apiPost<{
        newlyAwarded: { name: string; xpBonus: number }[];
      }>(`/api/gamification/enrollments/${activeEnrollment.id}/evaluate-badges`);

      if (res.data.newlyAwarded.length > 0) {
        const names = res.data.newlyAwarded
          .map((b) => `${b.name} (+${b.xpBonus} XP)`)
          .join(", ");
        setBadgeBanner(`New badge(s) unlocked: ${names}!`);
      } else {
        setBadgeBanner("You are up to date — no new badges unlocked yet.");
      }
      await loadGamification();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to evaluate badge eligibility."
      );
    } finally {
      setEvaluating(false);
    }
  };

  const myRank = leaderboard.find((e) => e.isCurrentUser)?.rank ?? null;

  return (
    <DashboardShell allowedRoles={["STUDENT"]}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            Gamification & Recognition
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Leaderboard, XP & Badges
          </h1>
          {activeEnrollment && (
            <p className="mt-1 text-sm text-muted-foreground">
              Cohort: {activeEnrollment.batch.name} ({activeEnrollment.batch.code})
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {activeEnrollment && (
            <Button
              type="button"
              size="sm"
              disabled={evaluating}
              onClick={() => void handleEvaluateBadges()}
              className="gap-1.5"
            >
              <Sparkles className="h-4 w-4" />
              <span>
                {evaluating ? "Checking..." : "Check & Claim Badges"}
              </span>
            </Button>
          )}
          <Link href="/student">
            <Button variant="outline" size="sm">
              Back to Hub
            </Button>
          </Link>
        </div>
      </div>

      {enrollmentError && (
        <ErrorBanner message={enrollmentError} onRetry={() => void reloadEnrollments()} />
      )}

      {badgeBanner && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <Award className="h-4 w-4 shrink-0" />
          <span>{badgeBanner}</span>
        </div>
      )}

      {enrollmentLoading || (loading && !profile) ? (
        <LoadingCardSkeleton count={3} />
      ) : !activeEnrollment ? (
        <EmptyState
          title="No Enrolled Cohort"
          description="Join a bootcamp batch to earn XP, unlock achievement badges, and climb the cohort leaderboard."
          action={
            <Link href="/#programs">
              <Button>Explore Programs</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          {error && (
            <ErrorBanner message={error} onRetry={() => void loadGamification()} />
          )}

          {/* KPI Cards */}
          {profile && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription className="text-xs font-semibold uppercase">
                    Total Experience
                  </CardDescription>
                  <CardTitle className="flex items-center gap-2 text-3xl font-extrabold text-primary">
                    <Zap className="h-6 w-6" />
                    <span>{profile.currentXP} XP</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground">
                  Earned across lessons, classes, quizzes, and milestones
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardDescription className="text-xs font-semibold uppercase">
                    Study Streak
                  </CardDescription>
                  <CardTitle className="flex items-center gap-2 text-3xl font-extrabold">
                    <Flame className="h-6 w-6 text-orange-500" />
                    <span>{profile.currentStreakDays} days</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground">
                  {profile.lastActiveDate
                    ? `Last active ${formatDate(profile.lastActiveDate)}`
                    : "Complete a lesson today to build your streak"}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardDescription className="text-xs font-semibold uppercase">
                    Cohort Rank
                  </CardDescription>
                  <CardTitle className="flex items-center gap-2 text-3xl font-extrabold">
                    <Trophy className="h-6 w-6 text-amber-500" />
                    <span>{myRank ? `#${myRank}` : "—"}</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground">
                  Out of {leaderboard.length} active cohort trainees
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardDescription className="text-xs font-semibold uppercase">
                    Badges Unlocked
                  </CardDescription>
                  <CardTitle className="flex items-center gap-2 text-3xl font-extrabold">
                    <Award className="h-6 w-6 text-emerald-500" />
                    <span>
                      {profile.earnedBadges.length}
                      <span className="text-base font-medium text-muted-foreground">
                        /{profile.badgesCatalog.length}
                      </span>
                    </span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground">
                  Bonus XP granted on each unlock
                </CardContent>
              </Card>
            </div>
          )}

          {/* Badges Catalog */}
          {profile && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Achievement Badges Showcase
                </CardTitle>
                <CardDescription className="text-xs">
                  Unlock milestones through consistent attendance, assessments, and XP
                </CardDescription>
              </CardHeader>
              <CardContent>
                {profile.badgesCatalog.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    No achievement badges have been seeded yet.
                  </p>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {profile.badgesCatalog.map((badge) => (
                      <div
                        key={badge.id}
                        className={`rounded-xl border p-4 transition-colors ${
                          badge.unlocked
                            ? "border-emerald-500/40 bg-emerald-500/5"
                            : "border-dashed bg-muted/20 opacity-75"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          {badge.unlocked ? (
                            <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                          ) : (
                            <Lock className="h-4 w-4 text-muted-foreground" />
                          )}
                          <Badge
                            variant={badge.unlocked ? "success" : "outline"}
                            className="text-[10px]"
                          >
                            +{badge.xpBonus} XP
                          </Badge>
                        </div>

                        <p className="mt-3 text-sm font-bold text-foreground">
                          {badge.name}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                          {badge.description}
                        </p>
                        {badge.awardedAt && (
                          <p className="mt-2 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                            Unlocked {formatDate(badge.awardedAt)}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Cohort Leaderboard + XP Ledger */}
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Medal className="h-4 w-4 text-amber-500" />
                    <span>Cohort Leaderboard</span>
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Live XP standings within your batch
                  </CardDescription>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setAnonymousMode((prev) => !prev)}
                  className="gap-1.5 text-xs"
                >
                  {anonymousMode ? (
                    <>
                      <Eye className="h-3.5 w-3.5" />
                      <span>Show Names</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="h-3.5 w-3.5" />
                      <span>Anonymous Mode</span>
                    </>
                  )}
                </Button>
              </CardHeader>

              <CardContent>
                {leaderboard.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    No active students ranked in this cohort yet.
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Rank</TableHead>
                        <TableHead>Learner</TableHead>
                        <TableHead>Streak</TableHead>
                        <TableHead>Badges</TableHead>
                        <TableHead className="text-right">XP</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {leaderboard.map((entry) => (
                        <TableRow
                          key={entry.enrollmentId}
                          className={
                            entry.isCurrentUser ? "bg-primary/5 font-semibold" : ""
                          }
                        >
                          <TableCell className="font-bold">
                            {entry.rank <= 3 ? `#${entry.rank}` : entry.rank}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <span className="text-foreground">{entry.name}</span>
                              {entry.isCurrentUser && (
                                <Badge variant="default" className="text-[10px]">
                                  You
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {entry.currentStreakDays}d
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {entry.badges.length}
                          </TableCell>
                          <TableCell className="text-right font-bold text-primary">
                            {entry.currentXP} XP
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle className="text-base">Recent XP Ledger</CardTitle>
                <CardDescription className="text-xs">
                  Latest XP awards and activity history
                </CardDescription>
              </CardHeader>
              <CardContent>
                {!profile || profile.xpTransactions.length === 0 ? (
                  <p className="py-8 text-center text-xs text-muted-foreground">
                    No XP transactions recorded yet. Start by completing a lesson!
                  </p>
                ) : (
                  <div className="max-h-96 space-y-2.5 overflow-y-auto pr-1">
                    {profile.xpTransactions.map((tx) => (
                      <div
                        key={tx.id}
                        className="flex items-center justify-between gap-3 rounded-lg border bg-muted/20 p-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-foreground">
                            {tx.reason}
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {formatDateTime(tx.createdAt)}
                          </p>
                        </div>
                        <Badge variant="success" className="shrink-0">
                          +{tx.amount} XP
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
