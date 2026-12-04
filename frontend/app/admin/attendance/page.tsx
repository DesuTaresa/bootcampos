"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CalendarCheck, UserCheck } from "lucide-react";
import { apiGet, ApiClientError } from "@/lib/api";
import {
  BatchAttendanceSummaryResponse,
  BatchSummary,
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

interface PoorAttendanceEntry {
  enrollmentId: string;
  student: { id: string; name: string; email: string };
  batch: { id: string; name: string; code: string };
  attendanceRate: number;
  conductedClasses: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
}

export default function AdminAttendanceMatrixPage() {
  const [batches, setBatches] = useState<BatchSummary[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [threshold, setThreshold] = useState("80");
  const [summary, setSummary] = useState<BatchAttendanceSummaryResponse | null>(
    null
  );
  const [flagged, setFlagged] = useState<PoorAttendanceEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadBatches = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiGet<{ batches: BatchSummary[] }>(
        "/api/batches?limit=50"
      );
      setBatches(res.data.batches);
      setSelectedBatchId((prev) => prev || res.data.batches[0]?.id || "");
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Unable to load batches."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAttendanceData = useCallback(async () => {
    if (!selectedBatchId) return;
    setError(null);
    try {
      const [sumRes, poorRes] = await Promise.all([
        apiGet<BatchAttendanceSummaryResponse>(
          `/api/attendance/batches/${selectedBatchId}/summary`
        ),
        apiGet<{ students: PoorAttendanceEntry[] }>(
          `/api/attendance/poor-attendance?batchId=${selectedBatchId}&threshold=${threshold}`
        ),
      ]);
      setSummary(sumRes.data);
      setFlagged(poorRes.data.students);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load attendance matrix."
      );
    }
  }, [selectedBatchId, threshold]);

  useEffect(() => {
    void loadBatches();
  }, [loadBatches]);

  useEffect(() => {
    if (selectedBatchId) {
      void loadAttendanceData();
    }
  }, [selectedBatchId, loadAttendanceData]);

  return (
    <DashboardShell allowedRoles={["ADMIN", "SUPER_ADMIN"]}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            Cohort Attendance Monitoring
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Attendance Matrix & Risk Thresholds
          </h1>
        </div>
        <Link href="/admin">
          <Button variant="outline" size="sm">
            Back to Overview
          </Button>
        </Link>
      </div>

      {error && (
        <ErrorBanner
          message={error}
          onRetry={() => void loadAttendanceData()}
        />
      )}

      {loading && batches.length === 0 ? (
        <LoadingCardSkeleton count={3} />
      ) : batches.length === 0 ? (
        <EmptyState
          title="No Batches Available"
          description="Create a cohort batch and schedule classes to view attendance telemetry."
        />
      ) : (
        <div className="space-y-6">
          <Card>
            <CardContent className="flex flex-wrap items-end gap-4 py-4">
              <div className="space-y-1 flex-1 min-w-[220px]">
                <label
                  htmlFor="adm-att-batch"
                  className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  Cohort Batch
                </label>
                <Select
                  id="adm-att-batch"
                  value={selectedBatchId}
                  onChange={(e) => setSelectedBatchId(e.target.value)}
                >
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.bootcamp.title} — {b.code}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1 w-48">
                <label
                  htmlFor="adm-att-thresh"
                  className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  Flag Below (%)
                </label>
                <Select
                  id="adm-att-thresh"
                  value={threshold}
                  onChange={(e) => setThreshold(e.target.value)}
                >
                  <option value="90">Below 90%</option>
                  <option value="80">Below 80% (Default)</option>
                  <option value="70">Below 70%</option>
                  <option value="60">Below 60%</option>
                </Select>
              </div>
            </CardContent>
          </Card>

          {summary && (
            <div className="grid gap-4 sm:grid-cols-3">
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription className="text-xs font-semibold uppercase">
                    Cohort Avg Attendance
                  </CardDescription>
                  <CardTitle className="flex items-center gap-2 text-3xl font-extrabold text-primary">
                    <CalendarCheck className="h-6 w-6" />
                    <span>{summary.averageAttendanceRate}%</span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <Progress value={summary.averageAttendanceRate} />
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardDescription className="text-xs font-semibold uppercase">
                    Conducted Sessions
                  </CardDescription>
                  <CardTitle className="text-3xl font-extrabold">
                    {summary.conductedClasses}
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground">
                  Program threshold: {summary.batch.minAttendancePct}%+
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardDescription className="text-xs font-semibold uppercase">
                    Below {threshold}% Threshold
                  </CardDescription>
                  <CardTitle className="text-3xl font-extrabold text-amber-600 dark:text-amber-400">
                    {flagged.length}
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground">
                  Students needing outreach
                </CardContent>
              </Card>
            </div>
          )}

          {summary && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Student Attendance Matrix ({summary.batch.code})
                </CardTitle>
                <CardDescription className="text-xs">
                  {summary.batch.bootcampTitle} — cumulative session attendance per enrolled learner
                </CardDescription>
              </CardHeader>
              <CardContent>
                {summary.students.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    No active students enrolled in this batch.
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Student</TableHead>
                        <TableHead>Present</TableHead>
                        <TableHead>Late</TableHead>
                        <TableHead>Absent</TableHead>
                        <TableHead>Excused</TableHead>
                        <TableHead>Rate</TableHead>
                        <TableHead>Standing</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {summary.students.map((st) => (
                        <TableRow key={st.enrollmentId}>
                          <TableCell>
                            <div>
                              <p className="font-medium text-foreground">
                                {st.student.name}
                              </p>
                              <p className="text-[11px] text-muted-foreground">
                                {st.student.email}
                              </p>
                            </div>
                          </TableCell>
                          <TableCell className="text-xs">{st.presentCount}</TableCell>
                          <TableCell className="text-xs">{st.lateCount}</TableCell>
                          <TableCell className="text-xs">{st.absentCount}</TableCell>
                          <TableCell className="text-xs">{st.excusedCount}</TableCell>
                          <TableCell className="font-bold">
                            {st.attendanceRate}%
                          </TableCell>
                          <TableCell>
                            {st.attendanceRate < Number(threshold) ? (
                              <Badge variant="destructive" className="gap-1">
                                <AlertTriangle className="h-3 w-3" />
                                <span>Below {threshold}%</span>
                              </Badge>
                            ) : (
                              <Badge variant="success" className="gap-1">
                                <UserCheck className="h-3 w-3" />
                                <span>Compliant</span>
                              </Badge>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </DashboardShell>
  );
}
