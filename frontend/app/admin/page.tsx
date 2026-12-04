"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CalendarCheck,
  FileSpreadsheet,
  GraduationCap,
  Receipt,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiGet, ApiClientError } from "@/lib/api";
import { formatCurrency, getStatusBadgeVariant } from "@/lib/utils";
import {
  EwsAlertItem,
  GuestApplicationDetail,
  InvoiceSummary,
  PlatformAnalyticsReport,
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
  ErrorBanner,
  LoadingCardSkeleton,
} from "@/components/ui/states";

export default function AdminOverviewPage() {
  const [report, setReport] = useState<PlatformAnalyticsReport | null>(null);
  const [billingSummary, setBillingSummary] = useState<InvoiceSummary | null>(
    null
  );
  const [openAlerts, setOpenAlerts] = useState<EwsAlertItem[]>([]);
  const [pendingApps, setPendingApps] = useState<GuestApplicationDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [repRes, invRes, ewsRes, appRes] = await Promise.all([
        apiGet<PlatformAnalyticsReport>("/api/reports/overview"),
        apiGet<{ summary: InvoiceSummary }>("/api/billing/invoices?limit=50"),
        apiGet<{ alerts: EwsAlertItem[] }>(
          "/api/ews/alerts?isResolved=false&limit=5"
        ),
        apiGet<{ applications: GuestApplicationDetail[] }>(
          "/api/applications?status=PENDING&limit=5"
        ),
      ]);

      setReport(repRes.data);
      setBillingSummary(invRes.data.summary);
      setOpenAlerts(ewsRes.data.alerts);
      setPendingApps(appRes.data.applications);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load platform operations overview."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const batchComparisonData = useMemo(() => {
    if (!report || report.rows.length === 0) return [];
    const grouped = new Map<
      string,
      { batchCode: string; attSum: number; gradeSum: number; count: number }
    >();
    for (const row of report.rows) {
      const curr = grouped.get(row.batchCode) || {
        batchCode: row.batchCode,
        attSum: 0,
        gradeSum: 0,
        count: 0,
      };
      curr.attSum += row.attendanceRatePct;
      curr.gradeSum += row.averageGradePct;
      curr.count += 1;
      grouped.set(row.batchCode, curr);
    }
    return Array.from(grouped.values()).map((g) => ({
      batchCode: g.batchCode,
      attendancePct: Math.round(g.attSum / g.count),
      performancePct: Math.round(g.gradeSum / g.count),
    }));
  }, [report]);

  const kpis = report?.kpis;

  return (
    <DashboardShell allowedRoles={["ADMIN", "SUPER_ADMIN"]}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            Operations Center
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Executive Analytics & Control
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Real-time enrollment health, academic performance, EWS alerts, and tuition revenue
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link href="/admin/reports">
            <Button variant="outline" size="sm" className="gap-1.5">
              <FileSpreadsheet className="h-4 w-4 text-primary" />
              <span>Export Reports</span>
            </Button>
          </Link>
          <Link href="/admin/users">
            <Button size="sm" className="gap-1.5">
              <Users className="h-4 w-4" />
              <span>Manage Users</span>
            </Button>
          </Link>
        </div>
      </div>

      {error && (
        <ErrorBanner message={error} onRetry={() => void loadOverview()} />
      )}

      {loading && !report ? (
        <LoadingCardSkeleton count={4} />
      ) : (
        <div className="space-y-6">
          {/* Executive KPI Cards */}
          {kpis && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription className="text-xs font-semibold uppercase">
                    Active Learners
                  </CardDescription>
                  <CardTitle className="flex items-center gap-2 text-3xl font-extrabold text-primary">
                    <Users className="h-6 w-6" />
                    <span>{kpis.activeStudents}</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground">
                  {kpis.totalRegisteredStudents} registered total ·{" "}
                  {kpis.totalTrainers} active trainers
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardDescription className="text-xs font-semibold uppercase">
                    Programs & Cohorts
                  </CardDescription>
                  <CardTitle className="flex items-center gap-2 text-3xl font-extrabold">
                    <GraduationCap className="h-6 w-6 text-primary" />
                    <span>{kpis.totalBatches}</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground">
                  {kpis.activeBootcamps} published bootcamps · {kpis.totalCourses}{" "}
                  courses
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardDescription className="text-xs font-semibold uppercase">
                    Platform Avg Grade
                  </CardDescription>
                  <CardTitle className="text-3xl font-extrabold">
                    {kpis.averageStudentPerformancePct}%
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-1.5">
                  <Progress value={kpis.averageStudentPerformancePct} />
                  <p className="text-[11px] text-muted-foreground">
                    Attendance {kpis.averageAttendanceRatePct}% · Completion{" "}
                    {kpis.courseCompletionRatePct}%
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardDescription className="text-xs font-semibold uppercase">
                    Tuition Collected
                  </CardDescription>
                  <CardTitle className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                    {billingSummary
                      ? formatCurrency(billingSummary.totalCollected)
                      : "$0.00"}
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    Due:{" "}
                    {billingSummary
                      ? formatCurrency(billingSummary.totalOutstanding)
                      : "$0.00"}
                  </span>
                  <Link
                    href="/admin/finances"
                    className="font-semibold text-primary hover:underline"
                  >
                    Billing →
                  </Link>
                </CardContent>
              </Card>
            </div>
          )}

          {/* Recharts Analytics Grid */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <TrendingUp className="h-4 w-4 text-primary" />
                  <span>Enrollment Growth Trends</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  Monthly student cohort enrollments over time
                </CardDescription>
              </CardHeader>
              <CardContent className="h-72">
                {!report || report.enrollmentTrends.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                    No enrollment trend data available yet.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={report.enrollmentTrends}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Area
                        type="monotone"
                        dataKey="count"
                        name="Enrollments"
                        stroke="#2563eb"
                        fill="#3b82f6"
                        fillOpacity={0.2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <CalendarCheck className="h-4 w-4 text-primary" />
                  <span>Cohort Attendance vs Grade Performance</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  Average learner attendance and assessment score by batch
                </CardDescription>
              </CardHeader>
              <CardContent className="h-72">
                {batchComparisonData.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                    No cohort metrics available yet.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={batchComparisonData}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="batchCode" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar
                        dataKey="attendancePct"
                        name="Attendance %"
                        fill="#10b981"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="performancePct"
                        name="Avg Grade %"
                        fill="#2563eb"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Quick Operations Navigation */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Link href="/admin/bootcamps">
              <Button variant="outline" className="w-full justify-start gap-2">
                <GraduationCap className="h-4 w-4 text-primary" />
                <span>Bootcamps & Batches</span>
              </Button>
            </Link>
            <Link href="/admin/attendance">
              <Button variant="outline" className="w-full justify-start gap-2">
                <CalendarCheck className="h-4 w-4 text-primary" />
                <span>Attendance Matrix</span>
              </Button>
            </Link>
            <Link href="/admin/trainers">
              <Button variant="outline" className="w-full justify-start gap-2">
                <UserCheck className="h-4 w-4 text-primary" />
                <span>Trainer Comparison</span>
              </Button>
            </Link>
            <Link href="/admin/finances">
              <Button variant="outline" className="w-full justify-start gap-2">
                <Receipt className="h-4 w-4 text-primary" />
                <span>Tuition & Invoices</span>
              </Button>
            </Link>
          </div>

          {/* Open EWS Alerts & Pending Admissions Inquiries */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <AlertTriangle className="h-4 w-4 text-amber-500" />
                    <span>High-Priority EWS Alerts</span>
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Unresolved at-risk student interventions across cohorts
                  </CardDescription>
                </div>
                <Link href="/admin/ews">
                  <Button variant="ghost" size="sm" className="gap-1 text-xs">
                    <span>Manage EWS</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </CardHeader>
              <CardContent>
                {openAlerts.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    No open EWS alerts across the platform.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {openAlerts.map((a) => (
                      <div
                        key={a.id}
                        className="flex items-center justify-between gap-2 rounded-lg border bg-muted/20 p-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-foreground">
                            {a.student.name} ({a.batch.code})
                          </p>
                          <p className="mt-0.5 truncate text-muted-foreground">
                            {a.triggers.join(" · ")}
                          </p>
                        </div>
                        <Badge variant={getStatusBadgeVariant(a.riskLevel)}>
                          {a.riskLevel} · {a.riskScore}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-base">
                    Pending Guest Applications ({pendingApps.length})
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Prospective learners awaiting admissions review
                  </CardDescription>
                </div>
                <Link href="/admin/users">
                  <Button variant="ghost" size="sm" className="gap-1 text-xs">
                    <span>Review Queue</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </CardHeader>
              <CardContent>
                {pendingApps.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    No pending guest applications in the queue.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {pendingApps.map((app) => (
                      <div
                        key={app.id}
                        className="flex items-center justify-between gap-2 rounded-lg border bg-muted/20 p-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-foreground">
                            {app.fullName} ({app.email})
                          </p>
                          <p className="mt-0.5 truncate text-muted-foreground">
                            {app.bootcamp?.title || "General Inquiry"}
                          </p>
                        </div>
                        <Badge variant={getStatusBadgeVariant(app.status)}>
                          {app.status}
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
