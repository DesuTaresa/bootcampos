"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Edit3,
  Megaphone,
  Pin,
  Plus,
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
import { useAuth } from "@/components/providers/AuthProvider";
import { useTrainerBatch } from "@/lib/useTrainerBatch";
import { formatDateTime } from "@/lib/utils";
import { AnnouncementItem } from "@/types/api";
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

export default function TrainerAnnouncementsPage() {
  const { user } = useAuth();
  const {
    batches,
    activeBatch,
    setActiveBatchId,
    loading: batchesLoading,
    error: batchesError,
    reload: reloadBatches,
  } = useTrainerBatch();

  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAnn, setEditingAnn] = useState<AnnouncementItem | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [isPinned, setIsPinned] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const loadAnnouncements = useCallback(async () => {
    if (!activeBatch) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiGet<{ announcements: AnnouncementItem[] }>(
        `/api/announcements?batchId=${activeBatch.id}&limit=50`
      );
      setAnnouncements(res.data.announcements);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load cohort announcements."
      );
    } finally {
      setLoading(false);
    }
  }, [activeBatch]);

  useEffect(() => {
    if (activeBatch) {
      void loadAnnouncements();
    }
  }, [activeBatch, loadAnnouncements]);

  const openCreateModal = () => {
    setEditingAnn(null);
    setTitle("");
    setContent("");
    setIsPinned(false);
    setModalError(null);
    setModalOpen(true);
  };

  const openEditModal = (ann: AnnouncementItem) => {
    setEditingAnn(ann);
    setTitle(ann.title);
    setContent(ann.content);
    setIsPinned(ann.isPinned);
    setModalError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBatch) return;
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
          batchId: activeBatch.id,
          title: title.trim(),
          content: content.trim(),
          isPinned,
        });
        setNotice(`Announcement published to ${activeBatch.code} learners.`);
      }
      setModalOpen(false);
      await loadAnnouncements();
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
      await loadAnnouncements();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to delete announcement."
      );
    }
  };

  return (
    <DashboardShell allowedRoles={["TRAINER"]}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            Cohort Communications
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Announcements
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
              <span>Publish Announcement</span>
            </Button>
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
        <ErrorBanner message={error} onRetry={() => void loadAnnouncements()} />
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
          description="Assign a cohort batch to broadcast announcements to your learners."
        />
      ) : announcements.length === 0 ? (
        <EmptyState
          title="No Cohort Announcements Yet"
          description="Keep your learners informed about office hours, deadlines, and demo days."
          action={
            <Button type="button" onClick={openCreateModal} className="gap-1.5">
              <Megaphone className="h-4 w-4" />
              <span>Post First Announcement</span>
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {announcements.map((ann) => {
            const canModify =
              ann.author.id === user?.id ||
              user?.roles.includes("ADMIN") ||
              user?.roles.includes("SUPER_ADMIN");

            return (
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
                          {ann.batch ? ann.batch.code : "Platform-wide"}
                        </Badge>
                      </div>
                      <CardTitle className="pt-1 text-lg">{ann.title}</CardTitle>
                      <CardDescription className="text-xs">
                        By {ann.author.name} · {formatDateTime(ann.createdAt)}
                      </CardDescription>
                    </div>

                    {canModify && (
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
                    )}
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                    {ann.content}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingAnn
            ? "Edit Batch Announcement"
            : `Publish Announcement (${activeBatch?.code || ""})`
        }
        description="Enrolled students in this batch receive an automatic notification."
      >
        <form onSubmit={handleSave} className="space-y-4">
          {modalError && <ErrorBanner message={modalError} />}

          <div className="space-y-1.5">
            <label
              htmlFor="ann-title"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Title *
            </label>
            <Input
              id="ann-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Friday Office Hours & Demo Day Prep"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="ann-content"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Message Body *
            </label>
            <Textarea
              id="ann-content"
              required
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Share reminders, live links, or milestone prep notes..."
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-foreground">
            <input
              type="checkbox"
              checked={isPinned}
              onChange={(e) => setIsPinned(e.target.checked)}
              className="accent-primary"
            />
            <span>Pin announcement to top of feed</span>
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
    </DashboardShell>
  );
}
