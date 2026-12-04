"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BookPlus,
  Calendar,
  Edit3,
  GraduationCap,
  Plus,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import {
  apiDelete,
  apiGet,
  apiPatch,
  apiPost,
  ApiClientError,
} from "@/lib/api";
import { useAuth } from "@/components/providers/AuthProvider";
import { formatCurrency, formatDate } from "@/lib/utils";
import { AdminBootcampItem, AuthUser, BatchSummary } from "@/types/api";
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

type ActiveTab = "bootcamps" | "batches";

export default function AdminBootcampsPage() {
  const { user: currentUser } = useAuth();
  const isSuperAdmin = Boolean(currentUser?.roles.includes("SUPER_ADMIN"));

  const [activeTab, setActiveTab] = useState<ActiveTab>("bootcamps");
  const [bootcamps, setBootcamps] = useState<AdminBootcampItem[]>([]);
  const [batches, setBatches] = useState<BatchSummary[]>([]);
  const [trainers, setTrainers] = useState<AuthUser[]>([]);
  const [students, setStudents] = useState<AuthUser[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Bootcamp Modal
  const [bcModalOpen, setBcModalOpen] = useState(false);
  const [editingBc, setEditingBc] = useState<AdminBootcampItem | null>(null);
  const [bcTitle, setBcTitle] = useState("");
  const [bcDescription, setBcDescription] = useState("");
  const [bcObjectives, setBcObjectives] = useState("");
  const [bcDuration, setBcDuration] = useState("12");
  const [bcPrice, setBcPrice] = useState("2500");
  const [bcMinAtt, setBcMinAtt] = useState("80");
  const [bcMinGrade, setBcMinGrade] = useState("70");
  const [bcPublished, setBcPublished] = useState(true);

  // Course creation quick modal
  const [courseModalBc, setCourseModalBc] =
    useState<AdminBootcampItem | null>(null);
  const [courseTitle, setCourseTitle] = useState("");
  const [courseDesc, setCourseDesc] = useState("");

  // Batch Modal
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [editingBatch, setEditingBatch] = useState<BatchSummary | null>(null);
  const [batchBootcampId, setBatchBootcampId] = useState("");
  const [batchName, setBatchName] = useState("");
  const [batchCode, setBatchCode] = useState("");
  const [batchStart, setBatchStart] = useState("");
  const [batchEnd, setBatchEnd] = useState("");
  const [batchMaxStudents, setBatchMaxStudents] = useState("30");
  const [batchActive, setBatchActive] = useState(true);

  // Assign Trainer Modal
  const [trainerModalBatch, setTrainerModalBatch] =
    useState<BatchSummary | null>(null);
  const [selectedTrainerId, setSelectedTrainerId] = useState("");
  const [isLeadTrainer, setIsLeadTrainer] = useState(true);

  // Enroll Student Modal
  const [enrollModalBatch, setEnrollModalBatch] =
    useState<BatchSummary | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState("");

  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [bcRes, batchRes, trRes, stRes] = await Promise.all([
        apiGet<{ bootcamps: AdminBootcampItem[] }>("/api/bootcamps?limit=50"),
        apiGet<{ batches: BatchSummary[] }>("/api/batches?limit=50"),
        apiGet<{ users: AuthUser[] }>("/api/users?role=TRAINER&limit=100"),
        apiGet<{ users: AuthUser[] }>("/api/users?role=STUDENT&limit=100"),
      ]);
      setBootcamps(bcRes.data.bootcamps);
      setBatches(batchRes.data.batches);
      setTrainers(trRes.data.users);
      setStudents(stRes.data.users);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load bootcamps and batches."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openCreateBootcamp = () => {
    setEditingBc(null);
    setBcTitle("");
    setBcDescription("");
    setBcObjectives("");
    setBcDuration("12");
    setBcPrice("2500");
    setBcMinAtt("80");
    setBcMinGrade("70");
    setBcPublished(true);
    setModalError(null);
    setBcModalOpen(true);
  };

  const openEditBootcamp = (b: AdminBootcampItem) => {
    setEditingBc(b);
    setBcTitle(b.title);
    setBcDescription(b.description);
    setBcObjectives(b.objectives || "");
    setBcDuration(String(b.durationWeeks));
    setBcPrice(String(b.price));
    setBcMinAtt(String(b.minAttendancePct));
    setBcMinGrade(String(b.minAssignmentAvgPct));
    setBcPublished(b.isPublished);
    setModalError(null);
    setBcModalOpen(true);
  };

  const handleSaveBootcamp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setModalError(null);
    try {
      const payload = {
        title: bcTitle.trim(),
        description: bcDescription.trim(),
        objectives: bcObjectives.trim() || null,
        durationWeeks: Number(bcDuration) || 12,
        price: Number(bcPrice) || 0,
        minAttendancePct: Number(bcMinAtt) || 80,
        minAssignmentAvgPct: Number(bcMinGrade) || 70,
        isPublished: bcPublished,
      };
      if (editingBc) {
        await apiPatch(`/api/bootcamps/${editingBc.id}`, payload);
        setNotice(`Bootcamp "${payload.title}" updated.`);
      } else {
        await apiPost("/api/bootcamps", payload);
        setNotice(`Bootcamp "${payload.title}" created.`);
      }
      setBcModalOpen(false);
      await loadAll();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setModalError(err.details?.map((d) => d.message).join(" ") || err.message);
      } else {
        setModalError("Failed to save bootcamp.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBootcamp = async (b: AdminBootcampItem) => {
    if (!window.confirm(`Delete bootcamp "${b.title}" permanently?`)) return;
    try {
      await apiDelete(`/api/bootcamps/${b.id}`);
      setNotice(`Bootcamp "${b.title}" deleted.`);
      await loadAll();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to delete bootcamp."
      );
    }
  };

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseModalBc) return;
    setSaving(true);
    setModalError(null);
    try {
      await apiPost("/api/courses", {
        bootcampId: courseModalBc.id,
        title: courseTitle.trim(),
        description: courseDesc.trim(),
      });
      setNotice(`Course "${courseTitle.trim()}" added to ${courseModalBc.title}.`);
      setCourseModalBc(null);
      await loadAll();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setModalError(err.details?.map((d) => d.message).join(" ") || err.message);
      } else {
        setModalError("Failed to create course.");
      }
    } finally {
      setSaving(false);
    }
  };

  const openCreateBatch = () => {
    const start = new Date();
    const end = new Date(Date.now() + 84 * 24 * 60 * 60 * 1000);
    setEditingBatch(null);
    setBatchBootcampId(bootcamps[0]?.id || "");
    setBatchName("");
    setBatchCode("");
    setBatchStart(start.toISOString().slice(0, 10));
    setBatchEnd(end.toISOString().slice(0, 10));
    setBatchMaxStudents("30");
    setBatchActive(true);
    setModalError(null);
    setBatchModalOpen(true);
  };

  const openEditBatch = (batch: BatchSummary) => {
    setEditingBatch(batch);
    setBatchBootcampId(batch.bootcampId);
    setBatchName(batch.name);
    setBatchCode(batch.code);
    setBatchStart(batch.startDate.slice(0, 10));
    setBatchEnd(batch.endDate.slice(0, 10));
    setBatchMaxStudents(String(batch.maxStudents));
    setBatchActive(batch.isActive);
    setModalError(null);
    setBatchModalOpen(true);
  };

  const handleSaveBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setModalError(null);
    try {
      if (editingBatch) {
        await apiPatch(`/api/batches/${editingBatch.id}`, {
          name: batchName.trim(),
          startDate: new Date(batchStart).toISOString(),
          endDate: new Date(batchEnd).toISOString(),
          maxStudents: Number(batchMaxStudents) || 30,
          isActive: batchActive,
        });
        setNotice(`Batch "${batchName.trim()}" updated.`);
      } else {
        await apiPost("/api/batches", {
          bootcampId: batchBootcampId,
          name: batchName.trim(),
          code: batchCode.trim().toUpperCase(),
          startDate: new Date(batchStart).toISOString(),
          endDate: new Date(batchEnd).toISOString(),
          maxStudents: Number(batchMaxStudents) || 30,
          isActive: batchActive,
        });
        setNotice(`Batch "${batchName.trim()}" created.`);
      }
      setBatchModalOpen(false);
      await loadAll();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setModalError(err.details?.map((d) => d.message).join(" ") || err.message);
      } else {
        setModalError("Failed to save batch.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAssignTrainer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trainerModalBatch || !selectedTrainerId) return;
    setSaving(true);
    setModalError(null);
    try {
      await apiPost(`/api/batches/${trainerModalBatch.id}/trainers`, {
        userId: selectedTrainerId,
        isLead: isLeadTrainer,
      });
      setNotice(`Trainer assigned to ${trainerModalBatch.code}.`);
      setTrainerModalBatch(null);
      await loadAll();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setModalError(err.message);
      } else {
        setModalError("Failed to assign trainer.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveTrainer = async (batchId: string, trainerId: string) => {
    try {
      await apiDelete(`/api/batches/${batchId}/trainers/${trainerId}`);
      setNotice("Trainer removed from batch.");
      setTrainerModalBatch(null);
      await loadAll();
    } catch (err) {
      setModalError(
        err instanceof ApiClientError ? err.message : "Failed to remove trainer."
      );
    }
  };

  const handleEnrollStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollModalBatch || !selectedStudentId) return;
    setSaving(true);
    setModalError(null);
    try {
      await apiPost("/api/enrollments", {
        userId: selectedStudentId,
        batchId: enrollModalBatch.id,
      });
      setNotice(`Enrolled learner into ${enrollModalBatch.code}.`);
      setEnrollModalBatch(null);
      await loadAll();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setModalError(err.message);
      } else {
        setModalError("Failed to enroll student.");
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
            Program & Cohort Operations
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Bootcamps, Batches & Assignments
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={openCreateBootcamp} className="gap-1.5">
            <Plus className="h-4 w-4" />
            <span>New Bootcamp</span>
          </Button>
          {bootcamps.length > 0 && (
            <Button
              type="button"
              variant="outline"
              onClick={openCreateBatch}
              className="gap-1.5"
            >
              <Calendar className="h-4 w-4" />
              <span>New Batch</span>
            </Button>
          )}
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void loadAll()} />}

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b pb-3">
        <Button
          type="button"
          size="sm"
          variant={activeTab === "bootcamps" ? "default" : "outline"}
          onClick={() => setActiveTab("bootcamps")}
          className="gap-1.5"
        >
          <GraduationCap className="h-4 w-4" />
          <span>Bootcamps ({bootcamps.length})</span>
        </Button>
        <Button
          type="button"
          size="sm"
          variant={activeTab === "batches" ? "default" : "outline"}
          onClick={() => setActiveTab("batches")}
          className="gap-1.5"
        >
          <Users className="h-4 w-4" />
          <span>Batches & Trainers ({batches.length})</span>
        </Button>
        <Link href="/admin" className="ml-auto">
          <Button variant="outline" size="sm">
            Back to Overview
          </Button>
        </Link>
      </div>

      {loading ? (
        <LoadingCardSkeleton count={3} />
      ) : activeTab === "bootcamps" ? (
        bootcamps.length === 0 ? (
          <EmptyState
            title="No Bootcamps Created"
            description="Create your first coding bootcamp program to launch courses and batches."
            action={
              <Button type="button" onClick={openCreateBootcamp}>
                Create First Bootcamp
              </Button>
            }
          />
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {bootcamps.map((b) => (
              <Card key={b.id}>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge variant={b.isPublished ? "success" : "secondary"}>
                        {b.isPublished ? "Published" : "Draft"}
                      </Badge>
                      <Badge variant="outline">{b.durationWeeks} weeks</Badge>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => openEditBootcamp(b)}
                        aria-label={`Edit ${b.title}`}
                      >
                        <Edit3 className="h-4 w-4" />
                      </Button>
                      {isSuperAdmin && (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          onClick={() => void handleDeleteBootcamp(b)}
                          aria-label={`Delete ${b.title}`}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      )}
                    </div>
                  </div>
                  <CardTitle className="pt-2 text-lg">{b.title}</CardTitle>
                  <CardDescription className="line-clamp-2 text-xs">
                    {b.description}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground">
                    <span>Tuition: {formatCurrency(b.price)}</span>
                    <span>
                      Rules: {b.minAttendancePct}% att · {b.minAssignmentAvgPct}% avg
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t pt-3">
                    <span className="text-muted-foreground">
                      {b._count.courses} courses · {b._count.batches} batches
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setCourseModalBc(b);
                        setCourseTitle("");
                        setCourseDesc("");
                        setModalError(null);
                      }}
                      className="gap-1.5"
                    >
                      <BookPlus className="h-3.5 w-3.5" />
                      <span>Add Course</span>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )
      ) : batches.length === 0 ? (
        <EmptyState
          title="No Cohort Batches Created"
          description="Launch a batch under any bootcamp to enroll students and assign trainers."
          action={
            bootcamps.length > 0 ? (
              <Button type="button" onClick={openCreateBatch}>
                Create First Batch
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {batches.map((batch) => (
            <Card key={batch.id}>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant={batch.isActive ? "success" : "secondary"}>
                      {batch.isActive ? "Active" : "Archived"}
                    </Badge>
                    <Badge variant="outline" className="font-mono">
                      {batch.code}
                    </Badge>
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() => openEditBatch(batch)}
                    aria-label={`Edit ${batch.name}`}
                  >
                    <Edit3 className="h-4 w-4" />
                  </Button>
                </div>
                <CardTitle className="pt-2 text-lg">{batch.name}</CardTitle>
                <CardDescription className="text-xs">
                  {batch.bootcamp.title} · {formatDate(batch.startDate)} –{" "}
                  {formatDate(batch.endDate)}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4 text-xs">
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>
                    Enrolled: {batch._count.enrollments} / {batch.maxStudents} seats
                  </span>
                  <span>{batch._count.classSchedules} classes</span>
                </div>

                <div className="rounded-lg border bg-muted/20 p-3 space-y-1">
                  <p className="font-semibold text-foreground">
                    Assigned Trainers:
                  </p>
                  {batch.trainerAssignments.length === 0 ? (
                    <p className="text-muted-foreground">None assigned yet</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {batch.trainerAssignments.map((ta) => (
                        <Badge key={ta.id} variant="outline" className="text-[11px]">
                          {ta.user.name}
                          {ta.isLead ? " (Lead)" : ""}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setTrainerModalBatch(batch);
                      setSelectedTrainerId(trainers[0]?.id || "");
                      setIsLeadTrainer(true);
                      setModalError(null);
                    }}
                    className="gap-1.5"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Trainers</span>
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setEnrollModalBatch(batch);
                      setSelectedStudentId(students[0]?.id || "");
                      setModalError(null);
                    }}
                    className="gap-1.5"
                  >
                    <Users className="h-3.5 w-3.5" />
                    <span>Enroll Student</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Bootcamp Modal */}
      <Modal
        open={bcModalOpen}
        onClose={() => setBcModalOpen(false)}
        title={editingBc ? "Edit Bootcamp" : "Create Bootcamp Program"}
      >
        <form
          onSubmit={handleSaveBootcamp}
          className="max-h-[75vh] space-y-4 overflow-y-auto pr-1"
        >
          {modalError && <ErrorBanner message={modalError} />}

          <div className="space-y-1.5">
            <label
              htmlFor="bc-title"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Bootcamp Title *
            </label>
            <Input
              id="bc-title"
              required
              value={bcTitle}
              onChange={(e) => setBcTitle(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="bc-desc"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Description *
            </label>
            <Textarea
              id="bc-desc"
              required
              rows={3}
              value={bcDescription}
              onChange={(e) => setBcDescription(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="bc-obj"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Objectives (Optional)
            </label>
            <Textarea
              id="bc-obj"
              rows={2}
              value={bcObjectives}
              onChange={(e) => setBcObjectives(e.target.value)}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="bc-weeks"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Duration (Weeks)
              </label>
              <Input
                id="bc-weeks"
                type="number"
                min="1"
                value={bcDuration}
                onChange={(e) => setBcDuration(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="bc-price"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Tuition (USD)
              </label>
              <Input
                id="bc-price"
                type="number"
                min="0"
                step="0.01"
                value={bcPrice}
                onChange={(e) => setBcPrice(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="bc-att"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Min Attendance %
              </label>
              <Input
                id="bc-att"
                type="number"
                min="0"
                max="100"
                value={bcMinAtt}
                onChange={(e) => setBcMinAtt(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="bc-grade"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Min Assignment Avg %
              </label>
              <Input
                id="bc-grade"
                type="number"
                min="0"
                max="100"
                value={bcMinGrade}
                onChange={(e) => setBcMinGrade(e.target.value)}
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium">
            <input
              type="checkbox"
              checked={bcPublished}
              onChange={(e) => setBcPublished(e.target.checked)}
              className="accent-primary"
            />
            <span>Published on public catalog</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setBcModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Bootcamp"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Add Course Modal */}
      <Modal
        open={Boolean(courseModalBc)}
        onClose={() => setCourseModalBc(null)}
        title={
          courseModalBc
            ? `Add Course to ${courseModalBc.title}`
            : "Add Course"
        }
      >
        <form onSubmit={handleCreateCourse} className="space-y-4">
          {modalError && <ErrorBanner message={modalError} />}

          <div className="space-y-1.5">
            <label
              htmlFor="c-title"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Course Title *
            </label>
            <Input
              id="c-title"
              required
              value={courseTitle}
              onChange={(e) => setCourseTitle(e.target.value)}
              placeholder="Backend APIs with Node, Express & PostgreSQL"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="c-desc"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Description *
            </label>
            <Textarea
              id="c-desc"
              required
              rows={3}
              value={courseDesc}
              onChange={(e) => setCourseDesc(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCourseModalBc(null)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Create Course"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Batch Modal */}
      <Modal
        open={batchModalOpen}
        onClose={() => setBatchModalOpen(false)}
        title={editingBatch ? "Edit Cohort Batch" : "Create Cohort Batch"}
      >
        <form onSubmit={handleSaveBatch} className="space-y-4">
          {modalError && <ErrorBanner message={modalError} />}

          {!editingBatch && (
            <div className="space-y-1.5">
              <label
                htmlFor="batch-bc"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Bootcamp *
              </label>
              <Select
                id="batch-bc"
                value={batchBootcampId}
                onChange={(e) => setBatchBootcampId(e.target.value)}
              >
                {bootcamps.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title}
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="batch-name"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Batch Name *
              </label>
              <Input
                id="batch-name"
                required
                value={batchName}
                onChange={(e) => setBatchName(e.target.value)}
                placeholder="Winter 2026 Cohort"
              />
            </div>

            {!editingBatch && (
              <div className="space-y-1.5">
                <label
                  htmlFor="batch-code"
                  className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  Batch Code *
                </label>
                <Input
                  id="batch-code"
                  required
                  value={batchCode}
                  onChange={(e) => setBatchCode(e.target.value.toUpperCase())}
                  placeholder="FSW-2026-01"
                />
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label
                htmlFor="batch-start"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Start Date *
              </label>
              <Input
                id="batch-start"
                type="date"
                required
                value={batchStart}
                onChange={(e) => setBatchStart(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="batch-end"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                End Date *
              </label>
              <Input
                id="batch-end"
                type="date"
                required
                value={batchEnd}
                onChange={(e) => setBatchEnd(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="batch-cap"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Max Seats
              </label>
              <Input
                id="batch-cap"
                type="number"
                min="1"
                value={batchMaxStudents}
                onChange={(e) => setBatchMaxStudents(e.target.value)}
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium">
            <input
              type="checkbox"
              checked={batchActive}
              onChange={(e) => setBatchActive(e.target.checked)}
              className="accent-primary"
            />
            <span>Active cohort accepting attendance and submissions</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setBatchModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Batch"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Manage Trainers Modal */}
      <Modal
        open={Boolean(trainerModalBatch)}
        onClose={() => setTrainerModalBatch(null)}
        title={
          trainerModalBatch
            ? `Trainers: ${trainerModalBatch.code}`
            : "Assign Trainer"
        }
      >
        <div className="space-y-5">
          {modalError && <ErrorBanner message={modalError} />}

          {trainerModalBatch && trainerModalBatch.trainerAssignments.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Currently Assigned
              </p>
              {trainerModalBatch.trainerAssignments.map((ta) => (
                <div
                  key={ta.id}
                  className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
                >
                  <span>
                    {ta.user.name} ({ta.user.email})
                    {ta.isLead ? " · Lead" : ""}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      void handleRemoveTrainer(trainerModalBatch.id, ta.userId)
                    }
                    className="h-7 text-destructive"
                  >
                    Remove
                  </Button>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleAssignTrainer} className="space-y-4 border-t pt-4">
            <div className="space-y-1.5">
              <label
                htmlFor="assign-tr-select"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Select Trainer to Assign
              </label>
              <Select
                id="assign-tr-select"
                value={selectedTrainerId}
                onChange={(e) => setSelectedTrainerId(e.target.value)}
              >
                {trainers.length === 0 ? (
                  <option value="">No active trainers found</option>
                ) : (
                  trainers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.email})
                    </option>
                  ))
                )}
              </Select>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={isLeadTrainer}
                onChange={(e) => setIsLeadTrainer(e.target.checked)}
                className="accent-primary"
              />
              <span>Assign as Lead Cohort Trainer</span>
            </label>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setTrainerModalBatch(null)}
              >
                Close
              </Button>
              <Button type="submit" disabled={saving || trainers.length === 0}>
                {saving ? "Assigning..." : "Assign Trainer"}
              </Button>
            </div>
          </form>
        </div>
      </Modal>

      {/* Enroll Student Modal */}
      <Modal
        open={Boolean(enrollModalBatch)}
        onClose={() => setEnrollModalBatch(null)}
        title={
          enrollModalBatch
            ? `Enroll Student into ${enrollModalBatch.code}`
            : "Enroll Student"
        }
      >
        <form onSubmit={handleEnrollStudent} className="space-y-4">
          {modalError && <ErrorBanner message={modalError} />}

          <div className="space-y-1.5">
            <label
              htmlFor="enroll-st-select"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Select Student
            </label>
            <Select
              id="enroll-st-select"
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
            >
              {students.length === 0 ? (
                <option value="">No student accounts found</option>
              ) : (
                students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.email})
                  </option>
                ))
              )}
            </Select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setEnrollModalBatch(null)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving || students.length === 0}>
              {saving ? "Enrolling..." : "Confirm Enrollment"}
            </Button>
          </div>
        </form>
      </Modal>
    </DashboardShell>
  );
}
