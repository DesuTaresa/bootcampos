"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCheck,
  Save,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { apiGet, apiPost, ApiClientError } from "@/lib/api";
import { useTrainerBatch } from "@/lib/useTrainerBatch";
import { formatDateTime, getStatusBadgeVariant } from "@/lib/utils";
import {
  AttendanceStatus,
  BatchAttendanceSummaryResponse,
  ClassAttendanceRosterResponse,
  LiveClassSchedule,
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
  LoadingSpinner,
} from "@/components/ui/states";

const STATUS_OPTIONS: AttendanceStatus[] = [
  "PRESENT",
  "LATE",
  "ABSENT",
  "EXCUSED",
];

function TrainerAttendanceContent() {
  const searchParams = useSearchParams();
  const preferredClassId = searchParams.get("classId");

  const {
    batches,
    activeBatch,
    setActiveBatchId,
    loading: batchesLoading,
    error: batchesError,
    reload: reloadBatches,
  } = useTrainerBatch();

  const [classes, setClasses] = useState<LiveClassSchedule[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>("");
  const [rosterData, setRosterData] =
    useState<ClassAttendanceRosterResponse | null>(null);
  const [draftRecords, setDraftRecords] = useState<
    Record<string, { status: AttendanceStatus; remarks: string }>
  >({});
  const [batchSummary, setBatchSummary] =
    useState<BatchAttendanceSummaryResponse | null>(null);

  const [loading, setLoading] = useState(false);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadBatchClassesAndSummary = useCallback(async () => {
    if (!activeBatch) return;
    setLoading(true);
    setError(null);
    try {
      const [clsRes, sumRes] = await Promise.all([
        apiGet<{ classes: LiveClassSchedule[] }>(
          `/api/classes?batchId=${activeBatch.id}&limit=50`
        ),
        apiGet<BatchAttendanceSummaryResponse>(
          `/api/attendance/batches/${activeBatch.id}/summary`
        ),
      ]);

      setClasses(clsRes.data.classes);
      setBatchSummary(sumRes.data);

      setSelectedClassId((prev) => {
        if (
          preferredClassId &&
          clsRes.data.classes.some((c) => c.id === preferredClassId)
        ) {
          return preferredClassId;
        }
        if (prev && clsRes.data.classes.some((c) => c.id === prev)) {
          return prev;
        }
        return clsRes.data.classes[0]?.id || "";
      });
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load cohort classes and attendance summary."
      );
    } finally {
      setLoading(false);
    }
  }, [activeBatch, preferredClassId]);

  const loadRoster = useCallback(async (classId: string) => {
    if (!classId) {
      setRosterData(null);
      setDraftRecords({});
      return;
    }
    setRosterLoading(true);
    setError(null);
    try {
      const res = await apiGet<ClassAttendanceRosterResponse>(
        `/api/attendance/classes/${classId}`
      );
      setRosterData(res.data);

      const initialDraft: Record<
        string,
        { status: AttendanceStatus; remarks: string }
      > = {};
      for (const item of res.data.roster) {
        initialDraft[item.enrollmentId] = {
          status: item.status,
          remarks: item.remarks || "",
        };
      }
      setDraftRecords(initialDraft);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load session attendance roster."
      );
    } finally {
      setRosterLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeBatch) {
      void loadBatchClassesAndSummary();
    }
  }, [activeBatch, loadBatchClassesAndSummary]);

  useEffect(() => {
    if (selectedClassId) {
      void loadRoster(selectedClassId);
    } else {
      setRosterData(null);
    }
  }, [selectedClassId, loadRoster]);

  const handleStatusChange = (
    enrollmentId: string,
    status: AttendanceStatus
  ) => {
    setDraftRecords((prev) => ({
      ...prev,
      [enrollmentId]: {
        status,
        remarks: prev[enrollmentId]?.remarks || "",
      },
    }));
  };

  const handleRemarksChange = (enrollmentId: string, remarks: string) => {
    setDraftRecords((prev) => ({
      ...prev,
      [enrollmentId]: {
        status: prev[enrollmentId]?.status || "ABSENT",
        remarks,
      },
    }));
  };

  const handleMarkAll = (status: AttendanceStatus) => {
    if (!rosterData) return;
    setDraftRecords((prev) => {
      const next = { ...prev };
      for (const item of rosterData.roster) {
        next[item.enrollmentId] = {
          status,
          remarks: next[item.enrollmentId]?.remarks || "",
        };
      }
      return next;
    });
  };

  const handleSaveAttendance = async () => {
    if (!selectedClassId || !rosterData || rosterData.roster.length === 0) {
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const records = rosterData.roster.map((item) => {
        const draft = draftRecords[item.enrollmentId];
        return {
          enrollmentId: item.enrollmentId,
          status: draft?.status || item.status,
          remarks: draft?.remarks.trim() || null,
        };
      });

      await apiPost(`/api/attendance/classes/${selectedClassId}/mark`, {
        records,
      });

      setNotice(
        `Saved attendance for ${records.length} student(s). Low-attendance notifications checked automatically.`
      );
      await Promise.all([
        loadRoster(selectedClassId),
        loadBatchClassesAndSummary(),
      ]);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to save attendance roster."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardShell allowedRoles={["TRAINER"]}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            Interactive Roll Call
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Attendance Studio
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {batches.length > 1 && activeBatch && (
            <Select
              aria-label="Select assigned batch"
              className="w-56"
              value={activeBatch.id}
              onChange={(e) => setActiveBatchId(e.target.value)}
            >
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.bootcamp.title} ({b.code})
                </option>
              ))}
            </Select>
          )}
          <Link href="/trainer">
            <Button variant="outline" size="sm">
              Back to Studio
            </Button>
          </Link>
        </div>
      </div>

      {batchesError && (
        <ErrorBanner message={batchesError} onRetry={() => void reloadBatches()} />
      )}
      {error && (
        <ErrorBanner
          message={error}
          onRetry={() => void loadBatchClassesAndSummary()}
        />
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {batchesLoading || loading ? (
        <LoadingCardSkeleton count={3} />
      ) : !activeBatch ? (
        <EmptyState
          title="No Assigned Batches"
          description="Assign a batch first to record live session attendance."
        />
      ) : (
        <div className="space-y-6">
          {/* Batch Summary KPI */}
          {batchSummary && (
            <div className="grid gap-4 sm:grid-cols-3">
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription className="text-xs font-semibold uppercase">
                    Batch Average Attendance
                  </CardDescription>
                  <CardTitle className="text-3xl font-extrabold text-primary">
                    {batchSummary.averageAttendanceRate}%
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <Progress value={batchSummary.averageAttendanceRate} />
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardDescription className="text-xs font-semibold uppercase">
                    Conducted Sessions
                  </CardDescription>
                  <CardTitle className="text-3xl font-extrabold">
                    {batchSummary.conductedClasses}
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground">
                  Threshold: {batchSummary.batch.minAttendancePct}%+
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardDescription className="text-xs font-semibold uppercase">
                    Flagged Poor Attendance
                  </CardDescription>
                  <CardTitle className="text-3xl font-extrabold text-amber-600 dark:text-amber-400">
                    {
                      batchSummary.students.filter((s) => s.isPoorAttendance)
                        .length
                    }
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground">
                  Students below {batchSummary.batch.minAttendancePct}% threshold
                </CardContent>
              </Card>
            </div>
          )}

          {/* Session Roster Recorder */}
          <Card>
            <CardHeader className="border-b">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div className="flex-1 space-y-1.5">
                  <label
                    htmlFor="att-class-select"
                    className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                  >
                    Select Live Class Session
                  </label>
                  {classes.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No classes scheduled in this batch yet.{" "}
                      <Link
                        href="/trainer/classes"
                        className="font-semibold text-primary hover:underline"
                      >
                        Schedule a session →
                      </Link>
                    </p>
                  ) : (
                    <Select
                      id="att-class-select"
                      value={selectedClassId}
                      onChange={(e) => setSelectedClassId(e.target.value)}
                    >
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title} — {formatDateTime(c.scheduledStart)}
                        </option>
                      ))}
                    </Select>
                  )}
                </div>

                {rosterData && rosterData.roster.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleMarkAll("PRESENT")}
                      className="gap-1.5"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      <span>All Present</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={saving}
                      onClick={() => void handleSaveAttendance()}
                      className="gap-1.5"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>
                        {saving ? "Saving..." : "Save Attendance Roster"}
                      </span>
                    </Button>
                  </div>
                )}
              </div>
            </CardHeader>

            <CardContent className="pt-4">
              {rosterLoading ? (
                <LoadingSpinner label="Loading class attendance roster..." />
              ) : !rosterData || rosterData.roster.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  {classes.length === 0
                    ? "Schedule a class session to mark attendance."
                    : "No enrolled students found in this batch."}
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Student</TableHead>
                      <TableHead>Live Telemetry</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Remarks</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rosterData.roster.map((item) => {
                      const draft = draftRecords[item.enrollmentId] || {
                        status: item.status,
                        remarks: item.remarks || "",
                      };

                      return (
                        <TableRow key={item.enrollmentId}>
                          <TableCell>
                            <div>
                              <p className="font-medium text-foreground">
                                {item.student.name}
                              </p>
                              <p className="text-[11px] text-muted-foreground">
                                {item.student.email}
                              </p>
                            </div>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {item.durationMinutes > 0
                              ? `${item.durationMinutes} mins logged`
                              : item.isRecorded
                              ? "Manual record"
                              : "No join pulse"}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1.5">
                              {STATUS_OPTIONS.map((st) => {
                                const active = draft.status === st;
                                return (
                                  <button
                                    key={st}
                                    type="button"
                                    onClick={() =>
                                      handleStatusChange(item.enrollmentId, st)
                                    }
                                    className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                                      active
                                        ? "border-primary bg-primary text-primary-foreground"
                                        : "border-border bg-background text-muted-foreground hover:bg-muted"
                                    }`}
                                  >
                                    {st}
                                  </button>
                                );
                              })}
                            </div>
                          </TableCell>
                          <TableCell className="min-w-[180px]">
                            <Input
                              value={draft.remarks}
                              onChange={(e) =>
                                handleRemarksChange(
                                  item.enrollmentId,
                                  e.target.value
                                )
                              }
                              placeholder="Optional note..."
                              className="h-8 text-xs"
                            />
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {/* Student Cumulative Attendance Summary */}
          {batchSummary && batchSummary.students.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Cohort Cumulative Attendance Matrix
                </CardTitle>
              </CardHeader>
              <CardContent>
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
                    {batchSummary.students.map((st) => (
                      <TableRow key={st.enrollmentId}>
                        <TableCell className="font-medium text-foreground">
                          {st.student.name}
                        </TableCell>
                        <TableCell className="text-xs">{st.presentCount}</TableCell>
                        <TableCell className="text-xs">{st.lateCount}</TableCell>
                        <TableCell className="text-xs">{st.absentCount}</TableCell>
                        <TableCell className="text-xs">{st.excusedCount}</TableCell>
                        <TableCell className="font-bold">
                          {st.attendanceRate}%
                        </TableCell>
                        <TableCell>
                          {st.isPoorAttendance ? (
                            <Badge variant="destructive" className="gap-1">
                              <AlertTriangle className="h-3 w-3" />
                              <span>At Risk</span>
                            </Badge>
                          ) : (
                            <Badge
                              variant={getStatusBadgeVariant("ACTIVE")}
                              className="gap-1"
                            >
                              <UserCheck className="h-3 w-3" />
                              <span>On Track</span>
                            </Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </DashboardShell>
  );
}

export default function TrainerAttendancePage() {
  return (
    <Suspense fallback={<LoadingSpinner label="Opening Attendance Studio..." />}>
      <TrainerAttendanceContent />
    </Suspense>
  );
}
