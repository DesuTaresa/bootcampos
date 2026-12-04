"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Star, UserCheck } from "lucide-react";
import {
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
import { TrainerPerformanceReport } from "@/types/api";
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

export default function AdminTrainerPerformancePage() {
  const [reports, setReports] = useState<TrainerPerformanceReport[]>([]);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPerformance = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (startDate) params.set("startDate", new Date(startDate).toISOString());
      if (endDate) params.set("endDate", new Date(endDate).toISOString());
      const query = params.toString() ? `?${params.toString()}` : "";

      const res = await apiGet<{ trainers: TrainerPerformanceReport[] }>(
        `/api/trainers/performance${query}`
      );
      setReports(res.data.trainers);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load trainer performance metrics."
      );
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    void loadPerformance();
  }, [loadPerformance]);

  const chartData = useMemo(
    () =>
      reports.map((r) => ({
        name: r.trainer.name.split(" ")[0],
        adherencePct: r.metrics.scheduleAdherencePct,
        attendancePct: r.metrics.attendanceRecordingConsistencyPct,
        avgGradePct: r.metrics.avgStudentScorePct,
      })),
    [reports]
  );

  return (
    <DashboardShell allowedRoles={["ADMIN", "SUPER_ADMIN"]}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            Faculty Analytics
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Trainer Performance Comparison
          </h1>
        </div>
        <Link href="/admin">
          <Button variant="outline" size="sm">
            Back to Overview
          </Button>
        </Link>
      </div>

      {/* Period Filters */}
      <Card>
        <CardContent className="flex flex-wrap items-end gap-4 py-4">
          <div className="space-y-1">
            <label
              htmlFor="tr-start"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              From Date
            </label>
            <Input
              id="tr-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="tr-end"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              To Date
            </label>
            <Input
              id="tr-end"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>

          {(startDate || endDate) && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setStartDate("");
                setEndDate("");
              }}
            >
              Clear Filter
            </Button>
          )}
        </CardContent>
      </Card>

      {error && (
        <ErrorBanner message={error} onRetry={() => void loadPerformance()} />
      )}

      {loading ? (
        <LoadingCardSkeleton count={3} />
      ) : reports.length === 0 ? (
        <EmptyState
          title="No Active Trainers Found"
          description="Assign the TRAINER role to faculty accounts to measure adherence, grading turnaround, and student ratings."
        />
      ) : (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <UserCheck className="h-4 w-4 text-primary" />
                <span>Adherence, Recording Consistency & Student Outcomes</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Side-by-side comparison across active platform trainers
              </CardDescription>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar
                    dataKey="adherencePct"
                    name="Schedule Adherence %"
                    fill="#2563eb"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="attendancePct"
                    name="Attendance Logging %"
                    fill="#10b981"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="avgGradePct"
                    name="Avg Student Grade %"
                    fill="#f59e0b"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Detailed Trainer Scorecard ({reports.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Trainer</TableHead>
                    <TableHead>Batches / Students</TableHead>
                    <TableHead>Adherence</TableHead>
                    <TableHead>Att Logging</TableHead>
                    <TableHead>Graded / Pending</TableHead>
                    <TableHead>Turnaround</TableHead>
                    <TableHead>Avg Score</TableHead>
                    <TableHead>Rating</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reports.map((r) => (
                    <TableRow key={r.trainer.id}>
                      <TableCell>
                        <div>
                          <p className="font-semibold text-foreground">
                            {r.trainer.name}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {r.trainer.specialization || r.trainer.email}
                          </p>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">
                        {r.metrics.assignedBatchesCount} batches ·{" "}
                        {r.metrics.studentsTrainedCount} students
                      </TableCell>
                      <TableCell className="font-semibold">
                        {r.metrics.scheduleAdherencePct}%
                      </TableCell>
                      <TableCell className="text-xs">
                        {r.metrics.attendanceRecordingConsistencyPct}%
                      </TableCell>
                      <TableCell className="text-xs">
                        {r.metrics.gradedSubmissionsCount} graded ·{" "}
                        <span
                          className={
                            r.metrics.pendingGradingCount > 0
                              ? "font-semibold text-amber-600 dark:text-amber-400"
                              : ""
                          }
                        >
                          {r.metrics.pendingGradingCount} pending
                        </span>
                      </TableCell>
                      <TableCell className="text-xs">
                        {r.metrics.avgGradingTurnaroundHours}h
                      </TableCell>
                      <TableCell className="font-semibold">
                        {r.metrics.avgStudentScorePct}%
                      </TableCell>
                      <TableCell>
                        <Badge variant="warning" className="gap-1">
                          <Star className="h-3 w-3 fill-current" />
                          <span>
                            {r.metrics.ratingAverage.toFixed(1)} (
                            {r.metrics.ratingCount})
                          </span>
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      )}
    </DashboardShell>
  );
}
