"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  ExternalLink,
  Film,
  LogOut,
  Play,
  QrCode,
  Radio,
  Sparkles,
  UserCheck,
  Video,
  VideoOff,
} from "lucide-react";
import { apiGet, apiPost, ApiClientError } from "@/lib/api";
import { Input } from "@/components/ui/input";
import { useStudentEnrollment } from "@/lib/useStudentEnrollment";
import {
  formatDate,
  formatDateTime,
  getStatusBadgeVariant,
} from "@/lib/utils";
import {
  AttendanceStatus,
  LiveClassSchedule,
  StudentAttendanceReport,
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

interface ActiveLiveSession {
  classId: string;
  title: string;
  meetingProvider: string;
  meetingUrl: string | null;
  status: AttendanceStatus;
  durationMinutes: number;
  xpAwarded: number;
}

export default function StudentClassesPage() {
  const {
    activeEnrollment,
    loading: enrollmentLoading,
    error: enrollmentError,
    reload: reloadEnrollments,
  } = useStudentEnrollment();

  const [upcomingClasses, setUpcomingClasses] = useState<LiveClassSchedule[]>(
    []
  );
  const [pastClasses, setPastClasses] = useState<LiveClassSchedule[]>([]);
  const [attendanceReport, setAttendanceReport] =
    useState<StudentAttendanceReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [activeSession, setActiveSession] = useState<ActiveLiveSession | null>(
    null
  );
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [telemetryBusy, setTelemetryBusy] = useState(false);
  const [sessionMessage, setSessionMessage] = useState<string | null>(null);

  // QR Code Scan Attendance State
  const [qrInput, setQrInput] = useState("");
  const [qrBusy, setQrBusy] = useState(false);
  const [qrSuccess, setQrSuccess] = useState<{
    status: AttendanceStatus;
    classTitle: string;
    minutesAfterStart: number;
    xpAwarded: number;
  } | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraNotice, setCameraNotice] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const autoQrRef = useRef(false);

  const loadClassesData = useCallback(async () => {
    if (!activeEnrollment) return;
    setLoading(true);
    setError(null);
    try {
      const [upRes, pastRes, attRes] = await Promise.all([
        apiGet<{ classes: LiveClassSchedule[] }>(
          `/api/classes?upcoming=true&batchId=${activeEnrollment.batchId}&limit=30`
        ),
        apiGet<{ classes: LiveClassSchedule[] }>(
          `/api/classes?upcoming=false&batchId=${activeEnrollment.batchId}&limit=30`
        ),
        apiGet<StudentAttendanceReport>(
          `/api/attendance/enrollments/${activeEnrollment.id}`
        ),
      ]);

      setUpcomingClasses(upRes.data.classes);
      setPastClasses(pastRes.data.classes);
      setAttendanceReport(attRes.data);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load live class schedules and attendance records."
      );
    } finally {
      setLoading(false);
    }
  }, [activeEnrollment]);

  useEffect(() => {
    if (activeEnrollment) {
      void loadClassesData();
    }
  }, [activeEnrollment, loadClassesData]);

  const stopCameraScanner = useCallback(() => {
    if (scanTimerRef.current) {
      window.clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => () => stopCameraScanner(), [stopCameraScanner]);

  const submitQrCheckIn = useCallback(
    async (rawCodeOrLink: string) => {
      const clean = rawCodeOrLink.trim();
      if (!clean) return;
      setQrBusy(true);
      setError(null);
      try {
        const res = await apiPost<{
          status: AttendanceStatus;
          minutesAfterStart: number;
          xpAwarded: number;
          classSchedule: { title: string };
        }>("/api/classes/qr-checkin", { qrToken: clean });

        setQrSuccess({
          status: res.data.status,
          classTitle: res.data.classSchedule.title,
          minutesAfterStart: res.data.minutesAfterStart,
          xpAwarded: res.data.xpAwarded,
        });
        setQrInput("");
        setCameraNotice(null);
        stopCameraScanner();
        await loadClassesData();
      } catch (err) {
        setError(
          err instanceof ApiClientError
            ? err.message
            : "QR attendance check-in failed."
        );
      } finally {
        setQrBusy(false);
      }
    },
    [loadClassesData, stopCameraScanner]
  );

  useEffect(() => {
    if (!activeEnrollment || autoQrRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const paramToken = params.get("code") || params.get("qrToken");
    if (paramToken) {
      autoQrRef.current = true;
      setQrInput(paramToken);
      void submitQrCheckIn(paramToken);
    }
  }, [activeEnrollment, submitQrCheckIn]);

  const openCameraScanner = async () => {
    setCameraNotice(null);
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraNotice(
        "Camera access is unavailable on this browser. Paste your mentor's attendance link or code on the right."
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 60);

      const BarcodeDetectorCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts?: { formats?: string[] }) => {
            detect: (
              source: HTMLVideoElement
            ) => Promise<Array<{ rawValue?: string }>>;
          };
        }
      ).BarcodeDetector;

      if (!BarcodeDetectorCtor) {
        setCameraNotice(
          "Camera active — if your browser does not support automatic QR decoding, scan with your phone camera or paste the link on the right."
        );
        return;
      }

      const detector = new BarcodeDetectorCtor({ formats: ["qr_code"] });
      const scanLoop = async () => {
        if (!streamRef.current || !videoRef.current) return;
        try {
          if (videoRef.current.readyState >= 2) {
            const codes = await detector.detect(videoRef.current);
            const match = codes.find((c) => c.rawValue);
            if (match?.rawValue) {
              await submitQrCheckIn(match.rawValue);
              return;
            }
          }
        } catch {
          // frame read retry
        }
        if (streamRef.current) {
          scanTimerRef.current = window.setTimeout(() => void scanLoop(), 350);
        }
      };
      scanTimerRef.current = window.setTimeout(() => void scanLoop(), 400);
    } catch {
      setCameraNotice(
        "Camera permission blocked or unavailable. Paste the mentor's attendance link on the right."
      );
    }
  };

  // Automatic 60-second heartbeat while student stays joined in-app
  useEffect(() => {
    if (!activeSession) return;
    const intervalId = window.setInterval(async () => {
      try {
        const res = await apiPost<{
          attendance: { status: AttendanceStatus; durationMinutes: number };
          xpAwarded: number;
        }>(`/api/classes/${activeSession.classId}/telemetry`, {
          durationDeltaMinutes: 1,
          isLeaving: false,
        });

        setActiveSession((prev) =>
          prev
            ? {
                ...prev,
                status: res.data.attendance.status,
                durationMinutes: res.data.attendance.durationMinutes,
                xpAwarded: prev.xpAwarded + res.data.xpAwarded,
              }
            : null
        );
      } catch {
        // ignore transient background pulse errors
      }
    }, 60000);

    return () => window.clearInterval(intervalId);
  }, [activeSession]);

  const handleJoinClass = async (cls: LiveClassSchedule) => {
    setJoiningId(cls.id);
    setError(null);
    setSessionMessage(null);
    try {
      const res = await apiPost<{
        classSchedule: {
          id: string;
          title: string;
          meetingProvider: string;
          meetingUrl: string | null;
        };
        attendance: {
          status: AttendanceStatus;
          durationMinutes: number;
        };
      }>(`/api/classes/${cls.id}/join`);

      setActiveSession({
        classId: res.data.classSchedule.id,
        title: res.data.classSchedule.title,
        meetingProvider: res.data.classSchedule.meetingProvider,
        meetingUrl: res.data.classSchedule.meetingUrl,
        status: res.data.attendance.status,
        durationMinutes: res.data.attendance.durationMinutes,
        xpAwarded: 0,
      });

      if (res.data.classSchedule.meetingUrl) {
        window.open(
          res.data.classSchedule.meetingUrl,
          "_blank",
          "noopener,noreferrer"
        );
      }

      void loadClassesData();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to join this live class session."
      );
    } finally {
      setJoiningId(null);
    }
  };

  const handleTelemetryPulse = async (deltaMins: number, isLeaving: boolean) => {
    if (!activeSession) return;
    setTelemetryBusy(true);
    try {
      const res = await apiPost<{
        attendance: { status: AttendanceStatus; durationMinutes: number };
        xpAwarded: number;
      }>(`/api/classes/${activeSession.classId}/telemetry`, {
        durationDeltaMinutes: deltaMins,
        isLeaving,
      });

      if (isLeaving) {
        const totalXp = activeSession.xpAwarded + res.data.xpAwarded;
        setSessionMessage(
          `Checked out of "${activeSession.title}" — ${res.data.attendance.durationMinutes} mins logged (${res.data.attendance.status})${
            totalXp > 0 ? ` · +${totalXp} XP awarded!` : ""
          }`
        );
        setActiveSession(null);
      } else {
        setActiveSession((prev) =>
          prev
            ? {
                ...prev,
                status: res.data.attendance.status,
                durationMinutes: res.data.attendance.durationMinutes,
                xpAwarded: prev.xpAwarded + res.data.xpAwarded,
              }
            : null
        );
      }

      await loadClassesData();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to record session telemetry."
      );
    } finally {
      setTelemetryBusy(false);
    }
  };

  const recordedClasses = pastClasses.filter((c) => Boolean(c.recordingUrl));

  return (
    <DashboardShell allowedRoles={["STUDENT"]}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            Live Sessions & Attendance
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Live Classes & Recordings
          </h1>
          {activeEnrollment && (
            <p className="mt-1 text-sm text-muted-foreground">
              {activeEnrollment.batch.bootcamp.title} — {activeEnrollment.batch.name} (
              {activeEnrollment.batch.code})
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

      {enrollmentLoading || (loading && !attendanceReport) ? (
        <LoadingCardSkeleton count={3} />
      ) : !activeEnrollment ? (
        <EmptyState
          title="No Cohort Enrollment"
          description="Join a bootcamp batch to attend live instructor classes and view recordings."
          action={
            <Link href="/#programs">
              <Button>Browse Programs</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          {error && (
            <ErrorBanner message={error} onRetry={() => void loadClassesData()} />
          )}

          {sessionMessage && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>{sessionMessage}</span>
            </div>
          )}

          {qrSuccess && (
            <div
              className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs font-semibold ${
                qrSuccess.status === "PRESENT"
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  {qrSuccess.classTitle}: Marked <strong>{qrSuccess.status}</strong> (
                  {qrSuccess.minutesAfterStart <= 0
                    ? "On time"
                    : `+${qrSuccess.minutesAfterStart} min after start`}
                  )
                  {qrSuccess.xpAwarded > 0 ? ` · +${qrSuccess.xpAwarded} XP` : ""}
                </span>
              </span>
              <Badge variant={qrSuccess.status === "PRESENT" ? "success" : "warning"}>
                {qrSuccess.status}
              </Badge>
            </div>
          )}

          {/* QR Code Attendance Scanner Card */}
          <Card>
            <CardContent className="grid gap-6 p-5 sm:p-6 lg:grid-cols-12">
              {/* Camera Scanner Side */}
              <div className="space-y-3 lg:col-span-7">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    CHECK IN
                  </p>
                  <h2 className="mt-0.5 text-lg font-bold text-foreground">
                    Scan attendance QR
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    The mentor&apos;s code refreshes every 15 seconds — point your camera at it until it checks you in.
                  </p>
                </div>

                <div
                  className="relative flex aspect-[16/9] w-full items-center justify-center overflow-hidden rounded-xl border bg-[#111315]"
                  style={{
                    backgroundImage:
                      "radial-gradient(rgba(255,255,255,0.08) 1px, transparent 1px)",
                    backgroundSize: "14px 14px",
                  }}
                >
                  {cameraActive ? (
                    <>
                      <video
                        ref={videoRef}
                        playsInline
                        muted
                        className="h-full w-full object-cover"
                      />
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <div className="relative h-36 w-36 sm:h-44 sm:w-44">
                          <span className="absolute left-0 top-0 h-6 w-6 rounded-tl-lg border-l-4 border-t-4 border-lime-400" />
                          <span className="absolute right-0 top-0 h-6 w-6 rounded-tr-lg border-r-4 border-t-4 border-lime-400" />
                          <span className="absolute bottom-0 left-0 h-6 w-6 rounded-bl-lg border-b-4 border-l-4 border-lime-400" />
                          <span className="absolute bottom-0 right-0 h-6 w-6 rounded-br-lg border-b-4 border-r-4 border-lime-400" />
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="flex flex-col items-center justify-center gap-2">
                      <div className="relative flex h-16 w-16 items-center justify-center">
                        <span className="absolute left-0 top-0 h-4 w-4 rounded-tl-md border-l-2 border-t-2 border-lime-400/80" />
                        <span className="absolute right-0 top-0 h-4 w-4 rounded-tr-md border-r-2 border-t-2 border-lime-400/80" />
                        <span className="absolute bottom-0 left-0 h-4 w-4 rounded-bl-md border-b-2 border-l-2 border-lime-400/80" />
                        <span className="absolute bottom-0 right-0 h-4 w-4 rounded-br-md border-b-2 border-r-2 border-lime-400/80" />
                        <Camera className="h-6 w-6 text-zinc-400" />
                      </div>
                      <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-zinc-500">
                        CAMERA OFF
                      </span>
                    </div>
                  )}
                </div>

                {cameraNotice && (
                  <p className="text-xs text-amber-600 dark:text-amber-400">
                    {cameraNotice}
                  </p>
                )}

                <Button
                  type="button"
                  size="sm"
                  variant={cameraActive ? "destructive" : "default"}
                  onClick={() => (cameraActive ? stopCameraScanner() : void openCameraScanner())}
                  className="gap-1.5"
                >
                  {cameraActive ? (
                    <>
                      <VideoOff className="h-4 w-4" />
                      <span>Close Scanner</span>
                    </>
                  ) : (
                    <>
                      <QrCode className="h-4 w-4" />
                      <span>Open Scanner</span>
                    </>
                  )}
                </Button>
              </div>

              {/* Manual Link Entry + Timing Rules */}
              <div className="flex flex-col justify-between space-y-4 lg:col-span-5">
                <div className="space-y-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      OR PASTE A LINK
                    </p>
                    <h2 className="mt-0.5 text-lg font-bold text-foreground">
                      Manual link entry
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Paste the attendance link or code your mentor shared to check in.
                    </p>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void submitQrCheckIn(qrInput);
                    }}
                    className="space-y-2.5"
                  >
                    <Input
                      value={qrInput}
                      onChange={(e) => setQrInput(e.target.value)}
                      placeholder="https://.../student/classes?code=..."
                    />
                    <Button
                      type="submit"
                      disabled={qrBusy || !qrInput.trim()}
                      className="w-full"
                    >
                      {qrBusy ? "Checking in..." : "Check in with link"}
                    </Button>
                  </form>
                </div>

                <div className="space-y-2 rounded-xl border bg-muted/40 p-3.5 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                    <span className="text-muted-foreground">
                      <strong className="text-foreground">Present:</strong> on time (within first 10 minutes).
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500" />
                    <span className="text-muted-foreground">
                      <strong className="text-foreground">Late:</strong> 10+ minutes late before closing.
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-rose-500" />
                    <span className="text-muted-foreground">
                      <strong className="text-foreground">Absent:</strong> did not attend / no scan.
                    </span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Active Live Telemetry Session Banner */}
          {activeSession && (
            <Card className="border-primary bg-primary/5 shadow-sm">
              <CardContent className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="default" className="gap-1">
                      <Radio className="h-3 w-3 animate-pulse" />
                      <span>In Live Session</span>
                    </Badge>
                    <Badge variant={getStatusBadgeVariant(activeSession.status)}>
                      Current Status: {activeSession.status}
                    </Badge>
                    {activeSession.xpAwarded > 0 && (
                      <Badge variant="success">
                        +{activeSession.xpAwarded} XP
                      </Badge>
                    )}
                  </div>
                  <p className="text-base font-bold text-foreground">
                    {activeSession.title}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Telemetry duration logged:{" "}
                    <span className="font-semibold text-foreground">
                      {activeSession.durationMinutes} mins
                    </span>{" "}
                    (≥ 80% qualifies Present & +25 XP · 50–79% qualifies Late)
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {activeSession.meetingUrl && (
                    <a
                      href={activeSession.meetingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Button size="sm" variant="outline" className="gap-1.5">
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Re-open Meeting</span>
                      </Button>
                    </a>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={telemetryBusy}
                    onClick={() => void handleTelemetryPulse(5, false)}
                    className="gap-1.5"
                  >
                    <Activity className="h-3.5 w-3.5" />
                    <span>Log Check-in (+5m)</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={telemetryBusy}
                    onClick={() => void handleTelemetryPulse(0, true)}
                    className="gap-1.5"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Leave Class</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Attendance Overview Banner */}
          {attendanceReport && (
            <Card>
              <CardContent className="grid gap-6 py-5 sm:grid-cols-3 sm:items-center">
                <div className="space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Overall Attendance Rate
                  </p>
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-extrabold text-primary">
                      {attendanceReport.attendanceRate}%
                    </span>
                    <span className="text-xs text-muted-foreground">
                      (Required: {attendanceReport.batch.minAttendancePct}%)
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <Progress value={attendanceReport.attendanceRate} />
                  <p className="text-xs text-muted-foreground">
                    Across {attendanceReport.conductedClasses} conducted{" "}
                    {attendanceReport.conductedClasses === 1
                      ? "session"
                      : "sessions"}
                  </p>
                </div>

                <div className="flex sm:justify-end">
                  {attendanceReport.isAtRisk ? (
                    <Badge variant="destructive" className="gap-1.5 py-1.5 px-3">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span>Below {attendanceReport.batch.minAttendancePct}% Threshold</span>
                    </Badge>
                  ) : (
                    <Badge variant="success" className="gap-1.5 py-1.5 px-3">
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>Good Standing</span>
                    </Badge>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Upcoming Classes + Recordings Archive */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Video className="h-4 w-4 text-primary" />
                  <span>Upcoming Live Sessions</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  Launch your live room to begin automatic attendance tracking
                </CardDescription>
              </CardHeader>
              <CardContent>
                {upcomingClasses.length === 0 ? (
                  <EmptyState
                    title="No Upcoming Classes"
                    description="No future live sessions are currently scheduled for your batch."
                  />
                ) : (
                  <div className="space-y-3">
                    {upcomingClasses.map((cls) => (
                      <div
                        key={cls.id}
                        className="rounded-xl border bg-muted/20 p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h3 className="font-semibold text-sm text-foreground">
                              {cls.title}
                            </h3>
                            <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                              <Calendar className="h-3.5 w-3.5 text-primary" />
                              <span>
                                {formatDateTime(cls.scheduledStart)} –{" "}
                                {formatDateTime(cls.scheduledEnd)}
                              </span>
                            </p>
                          </div>
                          <Badge variant="outline">{cls.meetingProvider}</Badge>
                        </div>

                        {cls.description && (
                          <p className="text-xs text-muted-foreground">
                            {cls.description}
                          </p>
                        )}

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="text-xs text-muted-foreground">
                            Instructor: {cls.trainer?.name || "Cohort Trainer"}
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            disabled={joiningId === cls.id}
                            onClick={() => void handleJoinClass(cls)}
                            className="gap-1.5"
                          >
                            <Play className="h-3.5 w-3.5" />
                            <span>
                              {joiningId === cls.id
                                ? "Joining..."
                                : "Join Live Class"}
                            </span>
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Film className="h-4 w-4 text-primary" />
                  <span>Recordings Archive</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  Review past instructor-led lectures anytime
                </CardDescription>
              </CardHeader>
              <CardContent>
                {recordedClasses.length === 0 ? (
                  <EmptyState
                    title="No Recordings Available Yet"
                    description="Class recordings appear here once your trainer uploads links after past sessions."
                  />
                ) : (
                  <div className="space-y-3">
                    {recordedClasses.map((cls) => (
                      <div
                        key={cls.id}
                        className="flex flex-col gap-3 rounded-xl border bg-muted/20 p-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {cls.title}
                          </p>
                          <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                            <Clock className="h-3.5 w-3.5 text-primary" />
                            <span>Recorded {formatDate(cls.scheduledStart)}</span>
                          </p>
                        </div>
                        {cls.recordingUrl && (
                          <a
                            href={cls.recordingUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="shrink-0"
                          >
                            <Button size="sm" variant="outline" className="gap-1.5">
                              <ExternalLink className="h-3.5 w-3.5" />
                              <span>Watch Recording</span>
                            </Button>
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Personal Attendance History Table */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Personal Attendance History
              </CardTitle>
              <CardDescription className="text-xs">
                Session-by-session attendance qualifications, join telemetry, and trainer remarks
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!attendanceReport || attendanceReport.history.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  No class attendance records have been logged yet.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Session</TableHead>
                      <TableHead>Scheduled Time</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Duration</TableHead>
                      <TableHead>Remarks</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {attendanceReport.history.map((item) => (
                      <TableRow key={item.classScheduleId}>
                        <TableCell className="font-medium text-foreground">
                          {item.title}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatDateTime(item.scheduledStart)}
                        </TableCell>
                        <TableCell>
                          {item.status ? (
                            <Badge variant={getStatusBadgeVariant(item.status)}>
                              {item.status}
                            </Badge>
                          ) : item.isConducted ? (
                            <Badge variant="destructive">ABSENT</Badge>
                          ) : (
                            <Badge variant="outline">UPCOMING</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {item.durationMinutes} mins
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {item.remarks || "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </DashboardShell>
  );
}
