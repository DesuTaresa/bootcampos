"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  CalendarCheck,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Film,
  Plus,
  QrCode,
  RefreshCw,
  Sparkles,
  Trash2,
  UserX,
  Video,
} from "lucide-react";
import { QrCodeSvg } from "@/components/attendance/QrCodeSvg";
import {
  apiDelete,
  apiGet,
  apiPatch,
  apiPost,
  ApiClientError,
} from "@/lib/api";
import { useTrainerBatch } from "@/lib/useTrainerBatch";
import { formatDateTime } from "@/lib/utils";
import { LiveClassSchedule } from "@/types/api";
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
import { Input, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import {
  EmptyState,
  ErrorBanner,
  LoadingCardSkeleton,
} from "@/components/ui/states";

function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(
    d.getDate()
  )}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function TrainerClassesPage() {
  const {
    batches,
    activeBatch,
    setActiveBatchId,
    loading: batchesLoading,
    error: batchesError,
    reload: reloadBatches,
  } = useTrainerBatch();

  const [classes, setClasses] = useState<LiveClassSchedule[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<LiveClassSchedule | null>(
    null
  );
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [scheduledStart, setScheduledStart] = useState("");
  const [scheduledEnd, setScheduledEnd] = useState("");
  const [meetingProvider, setMeetingProvider] = useState("GOOGLE_MEET");
  const [meetingUrl, setMeetingUrl] = useState("");
  const [recordingUrl, setRecordingUrl] = useState("");
  const [isCompleted, setIsCompleted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // QR Attendance modal state
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrBusy, setQrBusy] = useState(false);
  const [qrCountdown, setQrCountdown] = useState(15);
  const [copiedQrLink, setCopiedQrLink] = useState(false);
  const [qrSession, setQrSession] = useState<{
    classSchedule: LiveClassSchedule;
    qrToken: string;
    checkInUrl: string;
    refreshesInSec?: number;
    qrExpiresAt: string;
    lateAfterMinutes: number;
  } | null>(null);

  const loadClasses = useCallback(async () => {
    if (!activeBatch) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiGet<{ classes: LiveClassSchedule[] }>(
        `/api/classes?batchId=${activeBatch.id}&limit=50`
      );
      setClasses(res.data.classes);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load live class schedules."
      );
    } finally {
      setLoading(false);
    }
  }, [activeBatch]);

  useEffect(() => {
    if (activeBatch) {
      void loadClasses();
    }
  }, [activeBatch, loadClasses]);

  const openCreateModal = () => {
    const start = new Date(Date.now() + 60 * 60 * 1000);
    const end = new Date(start.getTime() + 90 * 60 * 1000);
    setEditingClass(null);
    setTitle("");
    setDescription("");
    setScheduledStart(toDatetimeLocalValue(start.toISOString()));
    setScheduledEnd(toDatetimeLocalValue(end.toISOString()));
    setMeetingProvider("GOOGLE_MEET");
    setMeetingUrl("");
    setRecordingUrl("");
    setIsCompleted(false);
    setModalError(null);
    setModalOpen(true);
  };

  const openEditModal = (cls: LiveClassSchedule) => {
    setEditingClass(cls);
    setTitle(cls.title);
    setDescription(cls.description || "");
    setScheduledStart(toDatetimeLocalValue(cls.scheduledStart));
    setScheduledEnd(toDatetimeLocalValue(cls.scheduledEnd));
    setMeetingProvider(cls.meetingProvider);
    setMeetingUrl(cls.meetingUrl || "");
    setRecordingUrl(cls.recordingUrl || "");
    setIsCompleted(cls.isCompleted);
    setModalError(null);
    setModalOpen(true);
  };

  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBatch) return;
    setSaving(true);
    setModalError(null);

    try {
      const startIso = new Date(scheduledStart).toISOString();
      const endIso = new Date(scheduledEnd).toISOString();

      if (editingClass) {
        await apiPatch(`/api/classes/${editingClass.id}`, {
          title: title.trim(),
          description: description.trim() || null,
          scheduledStart: startIso,
          scheduledEnd: endIso,
          meetingProvider,
          meetingUrl: meetingUrl.trim() || null,
          recordingUrl: recordingUrl.trim() || null,
          isCompleted,
        });
        setNotice(`Class "${title.trim()}" updated.`);
      } else {
        await apiPost("/api/classes", {
          batchId: activeBatch.id,
          title: title.trim(),
          description: description.trim() || null,
          scheduledStart: startIso,
          scheduledEnd: endIso,
          meetingProvider,
          meetingUrl: meetingUrl.trim() || null,
        });
        setNotice(`Live class "${title.trim()}" scheduled and students notified.`);
      }

      setModalOpen(false);
      await loadClasses();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setModalError(err.details?.map((d) => d.message).join(" ") || err.message);
      } else {
        setModalError("Failed to save live class schedule.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteClass = async (cls: LiveClassSchedule) => {
    if (!window.confirm(`Delete live session "${cls.title}"?`)) return;
    try {
      await apiDelete(`/api/classes/${cls.id}`);
      setNotice(`Class "${cls.title}" deleted.`);
      await loadClasses();
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Unable to delete class."
      );
    }
  };

  const handleOpenQrSession = async (cls: LiveClassSchedule) => {
    setQrBusy(true);
    setError(null);
    setCopiedQrLink(false);
    try {
      const res = await apiPost<{
        classSchedule: LiveClassSchedule;
        qrToken: string;
        checkInUrl: string;
        refreshesInSec?: number;
        qrExpiresAt: string;
        lateAfterMinutes: number;
      }>(`/api/classes/${cls.id}/qr`, {
        ttlMinutes: 120,
        lateAfterMinutes: cls.lateAfterMinutes ?? 10,
      });
      setQrSession(res.data);
      setQrCountdown(res.data.refreshesInSec ?? 15);
      setQrModalOpen(true);
      await loadClasses();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to generate session QR code."
      );
    } finally {
      setQrBusy(false);
    }
  };

  // Auto-refresh live 15-second rotating QR while projector modal stays open
  useEffect(() => {
    if (!qrModalOpen || !qrSession) return;
    const classId = qrSession.classSchedule.id;

    const tickId = window.setInterval(() => {
      setQrCountdown((prev) => {
        if (prev <= 1) {
          void apiGet<{
            classSchedule: LiveClassSchedule;
            qrToken: string;
            checkInUrl: string;
            refreshesInSec: number;
            qrExpiresAt: string;
            lateAfterMinutes: number;
          }>(`/api/classes/${classId}/qr`)
            .then((res) => {
              setQrSession(res.data);
              setQrCountdown(res.data.refreshesInSec ?? 15);
            })
            .catch(() => {
              // ignore transient background refresh failure
            });
          return 15;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(tickId);
  }, [qrModalOpen, qrSession?.classSchedule.id]);

  const handleCopyCheckInLink = async () => {
    if (!qrSession) return;
    try {
      await navigator.clipboard.writeText(qrSession.checkInUrl);
      setCopiedQrLink(true);
      window.setTimeout(() => setCopiedQrLink(false), 2000);
    } catch {
      // clipboard blocked
    }
  };

  const handleFinalizeAbsences = async (cls: LiveClassSchedule) => {
    setQrBusy(true);
    setError(null);
    try {
      const res = await apiPost<{ absentMarkedCount: number }>(
        `/api/classes/${cls.id}/finalize-absences`
      );
      setNotice(
        `Session "${cls.title}" finalized. ${res.data.absentMarkedCount} unscanned student(s) marked ABSENT.`
      );
      setQrModalOpen(false);
      await loadClasses();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to finalize class absences."
      );
    } finally {
      setQrBusy(false);
    }
  };

  return (
    <DashboardShell allowedRoles={["TRAINER"]}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            Live Session Scheduler
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Live Classes & Recordings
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
          {activeBatch && (
            <Button type="button" onClick={openCreateModal} className="gap-1.5">
              <Plus className="h-4 w-4" />
              <span>Schedule Live Class</span>
            </Button>
          )}
        </div>
      </div>

      {batchesError && (
        <ErrorBanner message={batchesError} onRetry={() => void reloadBatches()} />
      )}
      {error && <ErrorBanner message={error} onRetry={() => void loadClasses()} />}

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
          description="Assign a batch first to schedule live classes and upload session recordings."
        />
      ) : classes.length === 0 ? (
        <EmptyState
          title="No Classes Scheduled Yet"
          description="Schedule your cohort's next Zoom, Google Meet, Teams, or Jitsi live class."
          action={
            <Button type="button" onClick={openCreateModal} className="gap-1.5">
              <Plus className="h-4 w-4" />
              <span>Schedule First Session</span>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {classes.map((cls) => {
            const isPast =
              cls.isCompleted || new Date(cls.scheduledEnd) < new Date();
            return (
              <Card key={cls.id}>
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">{cls.meetingProvider}</Badge>
                      <Badge variant={isPast ? "secondary" : "success"}>
                        {cls.isCompleted
                          ? "Completed"
                          : isPast
                          ? "Ended"
                          : "Upcoming"}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => openEditModal(cls)}
                        aria-label={`Edit ${cls.title}`}
                      >
                        <Edit3 className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => void handleDeleteClass(cls)}
                        aria-label={`Delete ${cls.title}`}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                  <CardTitle className="pt-2 text-lg">{cls.title}</CardTitle>
                  <CardDescription className="flex items-center gap-1.5 text-xs">
                    <Calendar className="h-3.5 w-3.5 text-primary" />
                    <span>
                      {formatDateTime(cls.scheduledStart)} –{" "}
                      {formatDateTime(cls.scheduledEnd)}
                    </span>
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4">
                  {cls.description && (
                    <p className="text-xs text-muted-foreground">
                      {cls.description}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-2">
                    {cls.meetingUrl && (
                      <a
                        href={cls.meetingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Button size="sm" variant="outline" className="gap-1.5">
                          <Video className="h-3.5 w-3.5" />
                          <span>Join Room</span>
                          <ExternalLink className="h-3 w-3" />
                        </Button>
                      </a>
                    )}
                    {cls.recordingUrl && (
                      <a
                        href={cls.recordingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Button size="sm" variant="outline" className="gap-1.5">
                          <Film className="h-3.5 w-3.5" />
                          <span>Recording</span>
                        </Button>
                      </a>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="default"
                      disabled={qrBusy}
                      onClick={() => void handleOpenQrSession(cls)}
                      className="gap-1.5"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      <span>Display Session QR</span>
                    </Button>
                    <Link href={`/trainer/attendance?classId=${cls.id}`}>
                      <Button size="sm" variant="secondary" className="gap-1.5">
                        <CalendarCheck className="h-3.5 w-3.5" />
                        <span>Attendance Roster</span>
                      </Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Schedule / Edit Class Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingClass ? "Edit Live Class & Recording" : "Schedule Live Class"}
      >
        <form
          onSubmit={handleSaveClass}
          className="max-h-[75vh] space-y-4 overflow-y-auto pr-1"
        >
          {modalError && <ErrorBanner message={modalError} />}

          <div className="space-y-1.5">
            <label
              htmlFor="cls-title"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Session Title *
            </label>
            <Input
              id="cls-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Live Workshop: REST API Architecture"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="cls-start"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Start Time *
              </label>
              <Input
                id="cls-start"
                type="datetime-local"
                required
                value={scheduledStart}
                onChange={(e) => setScheduledStart(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="cls-end"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                End Time *
              </label>
              <Input
                id="cls-end"
                type="datetime-local"
                required
                value={scheduledEnd}
                onChange={(e) => setScheduledEnd(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="cls-provider"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Meeting Provider
              </label>
              <Select
                id="cls-provider"
                value={meetingProvider}
                onChange={(e) => setMeetingProvider(e.target.value)}
              >
                <option value="GOOGLE_MEET">Google Meet</option>
                <option value="ZOOM">Zoom</option>
                <option value="TEAMS">Microsoft Teams</option>
                <option value="JITSI">Jitsi Meet</option>
                <option value="OTHER">Other</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="cls-url"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Meeting URL
              </label>
              <Input
                id="cls-url"
                type="url"
                value={meetingUrl}
                onChange={(e) => setMeetingUrl(e.target.value)}
                placeholder="https://meet.google.com/..."
              />
            </div>
          </div>

          {editingClass && (
            <>
              <div className="space-y-1.5">
                <label
                  htmlFor="cls-recording"
                  className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  Recording URL (Optional)
                </label>
                <Input
                  id="cls-recording"
                  type="url"
                  value={recordingUrl}
                  onChange={(e) => setRecordingUrl(e.target.value)}
                  placeholder="https://vimeo.com/..."
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={isCompleted}
                  onChange={(e) => setIsCompleted(e.target.checked)}
                  className="accent-primary"
                />
                <span>Mark session as completed</span>
              </label>
            </>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="cls-desc"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Agenda / Notes (Optional)
            </label>
            <Textarea
              id="cls-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Session"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Session QR Projector Modal */}
      <Modal
        open={qrModalOpen && Boolean(qrSession)}
        onClose={() => setQrModalOpen(false)}
        title={qrSession ? `Session QR: ${qrSession.classSchedule.title}` : "Session QR"}
      >
        {qrSession && (
          <div className="space-y-4 text-center">
            <div className="mx-auto flex w-fit flex-col items-center rounded-2xl border bg-white p-4 shadow-sm">
              <QrCodeSvg value={qrSession.checkInUrl} size={220} />
            </div>

            <div className="rounded-xl border bg-muted/40 p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-foreground">
                  Code:{" "}
                  <span className="font-mono text-primary">{qrSession.qrToken}</span>
                </p>
                <Badge variant="secondary" className="text-[10px]">
                  Refreshes in {qrCountdown}s
                </Badge>
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Starts: {formatDateTime(qrSession.classSchedule.scheduledStart)} · Expires:{" "}
                {formatDateTime(qrSession.qrExpiresAt)}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 text-[11px]">
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2 font-semibold text-emerald-700 dark:text-emerald-300">
                On Time (&lt;{qrSession.lateAfterMinutes}m)
                <br />
                PRESENT
              </div>
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 font-semibold text-amber-700 dark:text-amber-300">
                Late (&ge;{qrSession.lateAfterMinutes}m)
                <br />
                LATE
              </div>
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-2 font-semibold text-destructive">
                No Scan
                <br />
                ABSENT
              </div>
            </div>

            <div className="flex flex-wrap justify-between gap-2 pt-2">
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleCopyCheckInLink()}
                  className="gap-1.5"
                >
                  {copiedQrLink ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                      <span>Link Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy Check-In Link</span>
                    </>
                  )}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={qrBusy}
                  onClick={() => void handleOpenQrSession(qrSession.classSchedule)}
                  className="gap-1.5"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Reset QR Seed</span>
                </Button>
              </div>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={qrBusy}
                onClick={() => void handleFinalizeAbsences(qrSession.classSchedule)}
                className="gap-1.5"
              >
                <UserX className="h-3.5 w-3.5" />
                <span>End Session & Mark Absent</span>
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </DashboardShell>
  );
}
