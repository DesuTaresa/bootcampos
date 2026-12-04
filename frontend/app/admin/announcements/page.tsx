"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Bell,
  Edit3,
  Megaphone,
  Pin,
  Plus,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  apiDelete,
  apiGet,
  apiPatch,
  apiPost,
  ApiClientError,
} from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import { AnnouncementItem, BatchSummary } from "@/types/api";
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

export default function AdminAnnouncementsPage() {
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [batches, setBatches] = useState<BatchSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Announcement modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAnn, setEditingAnn] = useState<AnnouncementItem | null>(null);
  const [targetBatchId, setTargetBatchId] = useState("");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [isPinned, setIsPinned] = useState(false);

  // Direct Notification dispatch modal
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifBatchId, setNotifBatchId] = useState("");
  const [notifTitle, setNotifTitle] = useState("");
  const [notifMessage, setNotifMessage] = useState("");

  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [annRes, bRes] = await Promise.all([
        apiGet<{ announcements: AnnouncementItem[] }>(
          "/api/announcements?limit=50"
        ),
        apiGet<{ batches: BatchSummary[] }>("/api/batches?limit=50"),
      ]);
      setAnnouncements(annRes.data.announcements);
      setBatches(bRes.data.batches);
      setNotifBatchId((prev) => prev || bRes.data.batches[0]?.id || "");
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load platform announcements."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreateModal = () => {
    setEditingAnn(null);
    setTargetBatchId("");
    setTitle("");
    setContent("");
    setIsPinned(false);
    setModalError(null);
    setModalOpen(true);
  };

  const openEditModal = (ann: AnnouncementItem) => {
    setEditingAnn(ann);
    setTargetBatchId(ann.batchId || "");
    setTitle(ann.title);
    setContent(ann.content);
    setIsPinned(ann.isPinned);
    setModalError(null);
    setModalOpen(true);
  };

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setModalError(null);
    try {
      if (editingAnn) {
        await apiPatch(`/api/announcements/${editingAnn.id}`, {
          title: title.trim(),
          content: content.trim(),
          isPinned,
        });
        setNotice(`Announcement "${title.trim()}" updated.`);
      } else {
        await apiPost("/api/announcements", {
          batchId: targetBatchId || null,
          title: title.trim(),
          content: content.trim(),
          isPinned,
        });
        setNotice(
          `Published ${
            targetBatchId ? "cohort" : "platform-wide"
          } announcement and notified recipients.`
        );
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setModalError(err.details?.map((d) => d.message).join(" ") || err.message);
      } else {
        setModalError("Failed to save announcement.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (ann: AnnouncementItem) => {
    if (!window.confirm(`Delete announcement "${ann.title}"?`)) return;
    try {
      await apiDelete(`/api/announcements/${ann.id}`);
      setNotice(`Announcement "${ann.title}" deleted.`);
      await loadData();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to delete announcement."
      );
    }
  };

  const handleDispatchNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifBatchId) return;
    setSaving(true);
    setModalError(null);
    try {
      await apiPost("/api/notifications/dispatch", {
        batchId: notifBatchId,
        type: "ADMIN_DISPATCH",
        title: notifTitle.trim(),
        message: notifMessage.trim(),
      });
      setNotifOpen(false);
      setNotifTitle("");
      setNotifMessage("");
      setNotice("Direct notification dispatched to all active students in batch.");
    } catch (err) {
      if (err instanceof ApiClientError) {
        setModalError(err.details?.map((d) => d.message).join(" ") || err.message);
      } else {
        setModalError("Failed to dispatch notification.");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardShell allowedRoles={["ADMIN", "SUPER_ADMIN"]}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            Platform Broadcasts
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Announcements & Notifications
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={openCreateModal} className="gap-1.5">
            <Plus className="h-4 w-4" />
            <span>New Announcement</span>
          </Button>
          {batches.length > 0 && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setModalError(null);
                setNotifOpen(true);
              }}
              className="gap-1.5"
            >
              <Bell className="h-4 w-4" />
              <span>Dispatch Alert</span>
            </Button>
          )}
          <Link href="/admin">
            <Button variant="outline" size="sm">
              Back to Overview
            </Button>
          </Link>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void loadData()} />}

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {loading ? (
        <LoadingCardSkeleton count={3} />
      ) : announcements.length === 0 ? (
        <EmptyState
          title="No Announcements Posted"
          description="Publish platform-wide notices or cohort updates to notify active BootcampOS users."
          action={
            <Button type="button" onClick={openCreateModal} className="gap-1.5">
              <Megaphone className="h-4 w-4" />
              <span>Publish First Announcement</span>
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {announcements.map((ann) => (
            <Card key={ann.id} className={ann.isPinned ? "border-primary/40" : ""}>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {ann.isPinned && (
                        <Badge variant="default" className="gap-1">
                          <Pin className="h-3 w-3" />
                          <span>Pinned</span>
                        </Badge>
                      )}
                      <Badge variant="outline">
                        {ann.batch ? `${ann.batch.name} (${ann.batch.code})` : "Platform-wide"}
                      </Badge>
                    </div>
                    <CardTitle className="pt-1 text-lg">{ann.title}</CardTitle>
                    <CardDescription className="text-xs">
                      By {ann.author.name} · {formatDateTime(ann.createdAt)}
                    </CardDescription>
                  </div>

                  <div className="flex gap-1">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => openEditModal(ann)}
                      aria-label={`Edit ${ann.title}`}
                    >
                      <Edit3 className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => void handleDelete(ann)}
                      aria-label={`Delete ${ann.title}`}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                  {ann.content}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Announcement Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingAnn ? "Edit Announcement" : "Publish Platform / Cohort Announcement"
        }
      >
        <form onSubmit={handleSaveAnnouncement} className="space-y-4">
          {modalError && <ErrorBanner message={modalError} />}

          {!editingAnn && (
            <div className="space-y-1.5">
              <label
                htmlFor="adm-ann-batch"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Audience Scope
              </label>
              <Select
                id="adm-ann-batch"
                value={targetBatchId}
                onChange={(e) => setTargetBatchId(e.target.value)}
              >
                <option value="">Platform-Wide (All Active Users)</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.bootcamp.title} ({b.code})
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="adm-ann-title"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Title *
            </label>
            <Input
              id="adm-ann-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="adm-ann-body"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Content *
            </label>
            <Textarea
              id="adm-ann-body"
              required
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-medium">
            <input
              type="checkbox"
              checked={isPinned}
              onChange={(e) => setIsPinned(e.target.checked)}
              className="accent-primary"
            />
            <span>Pin announcement to top</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Publishing..." : "Publish"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Dispatch Notification Modal */}
      <Modal
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        title="Dispatch Cohort In-App Alert"
        description="Send a direct notification bell alert to all active students in a batch."
      >
        <form onSubmit={handleDispatchNotification} className="space-y-4">
          {modalError && <ErrorBanner message={modalError} />}

          <div className="space-y-1.5">
            <label
              htmlFor="notif-batch"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Target Cohort
            </label>
            <Select
              id="notif-batch"
              value={notifBatchId}
              onChange={(e) => setNotifBatchId(e.target.value)}
            >
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.bootcamp.title} ({b.code})
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="notif-title"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Notification Title *
            </label>
            <Input
              id="notif-title"
              required
              value={notifTitle}
              onChange={(e) => setNotifTitle(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="notif-msg"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Message *
            </label>
            <Textarea
              id="notif-msg"
              required
              rows={3}
              value={notifMessage}
              onChange={(e) => setNotifMessage(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setNotifOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving} className="gap-1.5">
              <Send className="h-3.5 w-3.5" />
              <span>{saving ? "Sending..." : "Send Alert"}</span>
            </Button>
          </div>
        </form>
      </Modal>
    </DashboardShell>
  );
}
