"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { apiGet, ApiClientError, getApiDownloadUrl } from "@/lib/api";
import { formatDate, getStatusBadgeVariant } from "@/lib/utils";
import {
  AdminBootcampItem,
  AuthUser,
  BatchSummary,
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
import { Input, Select } from "@/components/ui/input";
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

export default function AdminReportsPage() {
  const [bootcamps, setBootcamps] = useState<AdminBootcampItem[]>([]);
  const [batches, setBatches] = useState<BatchSummary[]>([]);
  const [trainers, setTrainers] = useState<AuthUser[]>([]);
  const [students, setStudents] = useState<AuthUser[]>([]);

  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [bootcampId, setBootcampId] = useState("");
  const [batchId, setBatchId] = useState("");
  const [trainerId, setTrainerId] = useState("");
  const [studentId, setStudentId] = useState("");

  const [report, setReport] = useState<PlatformAnalyticsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const filterQueryString = useMemo(() => {
    const params = new URLSearchParams();
    if (startDate) params.set("startDate", new Date(startDate).toISOString());
    if (endDate) params.set("endDate", new Date(endDate).toISOString());
    if (bootcampId) params.set("bootcampId", bootcampId);
    if (batchId) params.set("batchId", batchId);
    if (trainerId) params.set("trainerId", trainerId);
    if (studentId) params.set("studentId", studentId);
    return params.toString();
  }, [startDate, endDate, bootcampId, batchId, trainerId, studentId]);

  const loadFilterOptions = useCallback(async () => {
    try {
      const [bcRes, bRes, tRes, sRes] = await Promise.all([
        apiGet<{ bootcamps: AdminBootcampItem[] }>("/api/bootcamps?limit=50"),
        apiGet<{ batches: BatchSummary[] }>("/api/batches?limit=50"),
        apiGet<{ users: AuthUser[] }>("/api/users?role=TRAINER&limit=100"),
        apiGet<{ users: AuthUser[] }>("/api/users?role=STUDENT&limit=100"),
      ]);
      setBootcamps(bcRes.data.bootcamps);
      setBatches(bRes.data.batches);
      setTrainers(tRes.data.users);
      setStudents(sRes.data.users);
    } catch {
      // ignore optional dropdown pre-population error
    }
  }, []);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = filterQueryString ? `?${filterQueryString}` : "";
      const res = await apiGet<PlatformAnalyticsReport>(
        `/api/reports/overview${qs}`
      );
      setReport(res.data);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to generate platform report."
      );
    } finally {
      setLoading(false);
    }
  }, [filterQueryString]);

  useEffect(() => {
    void loadFilterOptions();
  }, [loadFilterOptions]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const getExportUrl = (format: "csv" | "xlsx" | "pdf") => {
    const params = new URLSearchParams(filterQueryString);
    params.set("format", format);
    return getApiDownloadUrl(`/api/reports/export?${params.toString()}`);
  };

  return (
    <DashboardShell allowedRoles={["ADMIN", "SUPER_ADMIN"]}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            Analytics & Compliance Exports
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Reports & CSV / Excel / PDF Exports
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <a href={getExportUrl("csv")} target="_blank" rel="noopener noreferrer">
            <Button variant="outline" size="sm" className="gap-1.5">
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </Button>
          </a>
          <a href={getExportUrl("xlsx")} target="_blank" rel="noopener noreferrer">
            <Button variant="outline" size="sm" className="gap-1.5">
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
              <span>Export Excel (.xlsx)</span>
            </Button>
          </a>
          <a href={getExportUrl("pdf")} target="_blank" rel="noopener noreferrer">
            <Button size="sm" className="gap-1.5">
              <FileText className="h-3.5 w-3.5" />
              <span>Export PDF</span>
            </Button>
          </a>
          <Link href="/admin">
            <Button variant="ghost" size="sm">
              Back
            </Button>
          </Link>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Report Scope Filters</CardTitle>
          <CardDescription className="text-xs">
            All CSV, Excel, and PDF exports strictly honor your selected filters
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1">
            <label
              htmlFor="rep-start"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Enrolled After
            </label>
            <Input
              id="rep-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="rep-end"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Enrolled Before
            </label>
            <Input
              id="rep-end"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="rep-bc"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Bootcamp
            </label>
            <Select
              id="rep-bc"
              value={bootcampId}
              onChange={(e) => setBootcampId(e.target.value)}
            >
              <option value="">All Bootcamps</option>
              {bootcamps.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="rep-batch"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Batch
            </label>
            <Select
              id="rep-batch"
              value={batchId}
              onChange={(e) => setBatchId(e.target.value)}
            >
              <option value="">All Batches</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="rep-trainer"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Assigned Trainer
            </label>
            <Select
              id="rep-trainer"
              value={trainerId}
              onChange={(e) => setTrainerId(e.target.value)}
            >
              <option value="">All Trainers</option>
              {trainers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="rep-student"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Student
            </label>
            <Select
              id="rep-student"
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
            >
              <option value="">All Students</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.email})
                </option>
              ))}
            </Select>
          </div>
        </CardContent>
      </Card>

      {error && (
        <ErrorBanner message={error} onRetry={() => void loadReport()} />
      )}

      {loading && !report ? (
        <LoadingCardSkeleton count={3} />
      ) : report ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="text-xs font-semibold uppercase">
                  Matching Records
                </CardDescription>
                <CardTitle className="text-2xl font-extrabold">
                  {report.rows.length}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="text-xs font-semibold uppercase">
                  Avg Attendance (Filtered)
                </CardDescription>
                <CardTitle className="text-2xl font-extrabold text-primary">
                  {report.kpis.averageAttendanceRatePct}%
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="text-xs font-semibold uppercase">
                  Avg Grade (Filtered)
                </CardDescription>
                <CardTitle className="text-2xl font-extrabold">
                  {report.kpis.averageStudentPerformancePct}%
                </CardTitle>
              </CardHeader>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Student Performance Preview Table
              </CardTitle>
              <CardDescription className="text-xs">
                Generated {formatDate(report.generatedAt)}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {report.rows.length === 0 ? (
                <EmptyState
                  title="No Enrollment Records Match Filters"
                  description="Clear or broaden your filters above to include more cohorts or learners."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Student</TableHead>
                      <TableHead>Program & Batch</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Attendance</TableHead>
                      <TableHead>Avg Grade</TableHead>
                      <TableHead>Lessons</TableHead>
                      <TableHead>Enrolled</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {report.rows.map((row) => (
                      <TableRow key={row.enrollmentId}>
                        <TableCell>
                          <div>
                            <p className="font-semibold text-foreground">
                              {row.studentName}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {row.studentEmail}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell className="text-xs">
                          <p className="font-medium text-foreground">
                            {row.bootcampTitle}
                          </p>
                          <p className="text-muted-foreground">
                            {row.batchName} ({row.batchCode})
                          </p>
                        </TableCell>
                        <TableCell>
                          <Badge variant={getStatusBadgeVariant(row.status)}>
                            {row.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-semibold">
                          {row.attendanceRatePct}%
                        </TableCell>
                        <TableCell className="font-semibold">
                          {row.averageGradePct}%
                        </TableCell>
                        <TableCell className="text-xs">
                          {row.lessonsCompleted}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatDate(row.enrolledAt)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </DashboardShell>
  );
}
