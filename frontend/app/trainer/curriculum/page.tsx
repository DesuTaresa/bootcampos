"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Clock,
  Edit3,
  FileText,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  Video,
} from "lucide-react";
import {
  apiDelete,
  apiGet,
  apiPatch,
  apiPost,
  ApiClientError,
} from "@/lib/api";
import { useTrainerBatch } from "@/lib/useTrainerBatch";
import {
  LmsCourseItem,
  LmsLessonSummary,
  LmsModuleItem,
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
import { Input, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import {
  EmptyState,
  ErrorBanner,
  LoadingCardSkeleton,
} from "@/components/ui/states";

export default function TrainerCurriculumPage() {
  const {
    batches,
    activeBatch,
    setActiveBatchId,
    loading: batchesLoading,
    error: batchesError,
    reload: reloadBatches,
  } = useTrainerBatch();

  const [courses, setCourses] = useState<LmsCourseItem[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>("");
  const [courseDetail, setCourseDetail] = useState<LmsCourseItem | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Module modal state
  const [moduleModalOpen, setModuleModalOpen] = useState(false);
  const [editingModule, setEditingModule] = useState<LmsModuleItem | null>(
    null
  );
  const [modTitle, setModTitle] = useState("");
  const [modDesc, setModDesc] = useState("");
  const [modOrder, setModOrder] = useState("0");
  const [savingModule, setSavingModule] = useState(false);

  // Lesson modal state
  const [lessonModalOpen, setLessonModalOpen] = useState(false);
  const [lessonModuleId, setLessonModuleId] = useState<string>("");
  const [editingLesson, setEditingLesson] = useState<LmsLessonSummary | null>(
    null
  );
  const [lessonTitle, setLessonTitle] = useState("");
  const [lessonContent, setLessonContent] = useState("");
  const [lessonVideoUrl, setLessonVideoUrl] = useState("");
  const [lessonAttachmentUrl, setLessonAttachmentUrl] = useState("");
  const [lessonDuration, setLessonDuration] = useState("30");
  const [lessonOrder, setLessonOrder] = useState("0");
  const [lessonMandatory, setLessonMandatory] = useState(true);
  const [savingLesson, setSavingLesson] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const loadCourses = useCallback(async () => {
    if (!activeBatch) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiGet<{ courses: LmsCourseItem[] }>(
        `/api/courses?bootcampId=${activeBatch.bootcampId}`
      );
      setCourses(res.data.courses);
      setSelectedCourseId((prev) =>
        prev && res.data.courses.some((c) => c.id === prev)
          ? prev
          : res.data.courses[0]?.id || ""
      );
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load bootcamp courses."
      );
    } finally {
      setLoading(false);
    }
  }, [activeBatch]);

  const loadCourseDetail = useCallback(async (courseId: string) => {
    if (!courseId) {
      setCourseDetail(null);
      return;
    }
    try {
      const res = await apiGet<{ course: LmsCourseItem }>(
        `/api/courses/${courseId}`
      );
      setCourseDetail(res.data.course);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load course modules and lessons."
      );
    }
  }, []);

  useEffect(() => {
    if (activeBatch) {
      void loadCourses();
    }
  }, [activeBatch, loadCourses]);

  useEffect(() => {
    if (selectedCourseId) {
      void loadCourseDetail(selectedCourseId);
    } else {
      setCourseDetail(null);
    }
  }, [selectedCourseId, loadCourseDetail]);

  const openCreateModule = () => {
    setEditingModule(null);
    setModTitle("");
    setModDesc("");
    setModOrder(String(courseDetail?.modules.length ?? 0));
    setModalError(null);
    setModuleModalOpen(true);
  };

  const openEditModule = (mod: LmsModuleItem) => {
    setEditingModule(mod);
    setModTitle(mod.title);
    setModDesc(mod.description || "");
    setModOrder(String(mod.sortOrder));
    setModalError(null);
    setModuleModalOpen(true);
  };

  const handleSaveModule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId) return;
    setSavingModule(true);
    setModalError(null);
    try {
      const payload = {
        title: modTitle.trim(),
        description: modDesc.trim() || null,
        sortOrder: Number(modOrder) || 0,
      };

      if (editingModule) {
        await apiPatch(`/api/modules/${editingModule.id}`, payload);
        setNotice(`Module "${payload.title}" updated.`);
      } else {
        await apiPost("/api/modules", {
          courseId: selectedCourseId,
          ...payload,
        });
        setNotice(`Module "${payload.title}" created.`);
      }
      setModuleModalOpen(false);
      await loadCourseDetail(selectedCourseId);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setModalError(err.details?.map((d) => d.message).join(" ") || err.message);
      } else {
        setModalError("Failed to save module.");
      }
    } finally {
      setSavingModule(false);
    }
  };

  const handleDeleteModule = async (mod: LmsModuleItem) => {
    if (!window.confirm(`Delete module "${mod.title}" and all its lessons?`)) {
      return;
    }
    setError(null);
    try {
      await apiDelete(`/api/modules/${mod.id}`);
      setNotice(`Module "${mod.title}" deleted.`);
      if (selectedCourseId) await loadCourseDetail(selectedCourseId);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Unable to delete module."
      );
    }
  };

  const openCreateLesson = (mod: LmsModuleItem) => {
    setEditingLesson(null);
    setLessonModuleId(mod.id);
    setLessonTitle("");
    setLessonContent("");
    setLessonVideoUrl("");
    setLessonAttachmentUrl("");
    setLessonDuration("30");
    setLessonOrder(String(mod.lessons.length));
    setLessonMandatory(true);
    setModalError(null);
    setLessonModalOpen(true);
  };

  const openEditLesson = (moduleId: string, lesson: LmsLessonSummary) => {
    setEditingLesson(lesson);
    setLessonModuleId(moduleId);
    setLessonTitle(lesson.title);
    setLessonContent(lesson.content || "");
    setLessonVideoUrl(lesson.videoUrl || "");
    setLessonAttachmentUrl(lesson.attachmentUrl || "");
    setLessonDuration(String(lesson.durationMins));
    setLessonOrder(String(lesson.sortOrder));
    setLessonMandatory(lesson.isMandatory);
    setModalError(null);
    setLessonModalOpen(true);
  };

  const handleSaveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingLesson(true);
    setModalError(null);
    try {
      const payload = {
        title: lessonTitle.trim(),
        content: lessonContent.trim() || null,
        videoUrl: lessonVideoUrl.trim() || null,
        attachmentUrl: lessonAttachmentUrl.trim() || null,
        durationMins: Math.max(1, Number(lessonDuration) || 30),
        sortOrder: Number(lessonOrder) || 0,
        isMandatory: lessonMandatory,
      };

      if (editingLesson) {
        await apiPatch(`/api/lessons/${editingLesson.id}`, payload);
        setNotice(`Lesson "${payload.title}" updated.`);
      } else {
        await apiPost("/api/lessons", {
          moduleId: lessonModuleId,
          ...payload,
        });
        setNotice(`Lesson "${payload.title}" added.`);
      }
      setLessonModalOpen(false);
      if (selectedCourseId) await loadCourseDetail(selectedCourseId);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setModalError(err.details?.map((d) => d.message).join(" ") || err.message);
      } else {
        setModalError("Failed to save lesson.");
      }
    } finally {
      setSavingLesson(false);
    }
  };

  const handleDeleteLesson = async (lesson: LmsLessonSummary) => {
    if (!window.confirm(`Delete lesson "${lesson.title}"?`)) return;
    setError(null);
    try {
      await apiDelete(`/api/lessons/${lesson.id}`);
      setNotice(`Lesson "${lesson.title}" deleted.`);
      if (selectedCourseId) await loadCourseDetail(selectedCourseId);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Unable to delete lesson."
      );
    }
  };

  return (
    <DashboardShell allowedRoles={["TRAINER"]}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            Curriculum & Materials Studio
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Modules, Lessons & Resources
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
      {error && <ErrorBanner message={error} onRetry={() => void loadCourses()} />}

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
          description="You must be assigned to a cohort batch before managing its course modules and lessons."
        />
      ) : courses.length === 0 ? (
        <EmptyState
          title="No Courses in Bootcamp"
          description="Ask an administrator to create the initial course container for this bootcamp."
        />
      ) : (
        <div className="space-y-6">
          {/* Course Switcher + Add Module CTA */}
          <Card>
            <CardContent className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex-1 space-y-1">
                <label
                  htmlFor="course-select"
                  className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  Select Course to Author
                </label>
                <Select
                  id="course-select"
                  value={selectedCourseId}
                  onChange={(e) => setSelectedCourseId(e.target.value)}
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </Select>
              </div>

              {selectedCourseId && (
                <Button
                  type="button"
                  onClick={openCreateModule}
                  className="gap-1.5 sm:self-end"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add Course Module</span>
                </Button>
              )}
            </CardContent>
          </Card>

          {/* Modules & Lessons */}
          {courseDetail && courseDetail.modules.length === 0 ? (
            <EmptyState
              title="No Modules Created Yet"
              description="Add your first course module and populate it with video lessons and downloadable materials."
              action={
                <Button type="button" onClick={openCreateModule} className="gap-1.5">
                  <Plus className="h-4 w-4" />
                  <span>Create First Module</span>
                </Button>
              }
            />
          ) : (
            <div className="space-y-5">
              {courseDetail?.modules.map((mod) => (
                <Card key={mod.id}>
                  <CardHeader className="border-b">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="gap-1">
                            <Layers className="h-3 w-3 text-primary" />
                            <span>Order {mod.sortOrder}</span>
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {mod.lessons.length}{" "}
                            {mod.lessons.length === 1 ? "Lesson" : "Lessons"}
                          </span>
                        </div>
                        <CardTitle className="pt-2 text-lg">
                          {mod.title}
                        </CardTitle>
                        {mod.description && (
                          <CardDescription className="text-xs">
                            {mod.description}
                          </CardDescription>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => openCreateLesson(mod)}
                          className="gap-1"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Add Lesson</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => openEditModule(mod)}
                          aria-label={`Edit ${mod.title}`}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => void handleDeleteModule(mod)}
                          aria-label={`Delete ${mod.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="pt-4">
                    {mod.lessons.length === 0 ? (
                      <p className="py-4 text-center text-xs text-muted-foreground">
                        No lessons in this module yet. Click &quot;Add Lesson&quot; above.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {mod.lessons.map((lesson) => (
                          <div
                            key={lesson.id}
                            className="flex flex-col gap-3 rounded-lg border bg-muted/20 p-3 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <BookOpen className="h-4 w-4 text-primary shrink-0" />
                                <span className="font-semibold text-sm text-foreground">
                                  {lesson.title}
                                </span>
                                {lesson.isMandatory && (
                                  <Badge variant="secondary" className="text-[10px]">
                                    Mandatory
                                  </Badge>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="h-3 w-3" />
                                  {lesson.durationMins}m
                                </span>
                                {lesson.videoUrl && (
                                  <span className="inline-flex items-center gap-1 text-primary">
                                    <Video className="h-3 w-3" /> Video linked
                                  </span>
                                )}
                                {lesson.attachmentUrl && (
                                  <span className="inline-flex items-center gap-1 text-primary">
                                    <FileText className="h-3 w-3" /> Attachment linked
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => openEditLesson(mod.id, lesson)}
                                className="gap-1 text-xs"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                <span>Edit</span>
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => void handleDeleteLesson(lesson)}
                                aria-label={`Delete ${lesson.title}`}
                              >
                                <Trash2 className="h-3.5 w-3.5 text-destructive" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Module Modal */}
      <Modal
        open={moduleModalOpen}
        onClose={() => setModuleModalOpen(false)}
        title={editingModule ? "Edit Course Module" : "Add Course Module"}
      >
        <form onSubmit={handleSaveModule} className="space-y-4">
          {modalError && <ErrorBanner message={modalError} />}

          <div className="space-y-1.5">
            <label
              htmlFor="mod-title"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Module Title *
            </label>
            <Input
              id="mod-title"
              required
              value={modTitle}
              onChange={(e) => setModTitle(e.target.value)}
              placeholder="Week 1: Foundations & TypeScript"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="mod-desc"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Description (Optional)
            </label>
            <Textarea
              id="mod-desc"
              rows={2}
              value={modDesc}
              onChange={(e) => setModDesc(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="mod-order"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Sort Order
            </label>
            <Input
              id="mod-order"
              type="number"
              min="0"
              value={modOrder}
              onChange={(e) => setModOrder(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModuleModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={savingModule}>
              {savingModule ? "Saving..." : "Save Module"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Lesson & Material Modal */}
      <Modal
        open={lessonModalOpen}
        onClose={() => setLessonModalOpen(false)}
        title={
          editingLesson ? "Edit Lesson & Materials" : "Add Lesson & Materials"
        }
      >
        <form
          onSubmit={handleSaveLesson}
          className="max-h-[75vh] space-y-4 overflow-y-auto pr-1"
        >
          {modalError && <ErrorBanner message={modalError} />}

          <div className="space-y-1.5">
            <label
              htmlFor="lesson-title"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Lesson Title *
            </label>
            <Input
              id="lesson-title"
              required
              value={lessonTitle}
              onChange={(e) => setLessonTitle(e.target.value)}
              placeholder="Async Patterns & Error Boundaries"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="lesson-duration"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Duration (Minutes)
              </label>
              <Input
                id="lesson-duration"
                type="number"
                min="1"
                value={lessonDuration}
                onChange={(e) => setLessonDuration(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="lesson-order"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Sort Order
              </label>
              <Input
                id="lesson-order"
                type="number"
                min="0"
                value={lessonOrder}
                onChange={(e) => setLessonOrder(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="lesson-video"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Video Lecture URL (YouTube / Vimeo / MP4)
            </label>
            <Input
              id="lesson-video"
              type="url"
              value={lessonVideoUrl}
              onChange={(e) => setLessonVideoUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="lesson-attachment"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Downloadable Material / PDF URL
            </label>
            <Input
              id="lesson-attachment"
              type="url"
              value={lessonAttachmentUrl}
              onChange={(e) => setLessonAttachmentUrl(e.target.value)}
              placeholder="https://cdn.example.com/slides.pdf"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="lesson-content"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Written Notes / Lab Guide
            </label>
            <Textarea
              id="lesson-content"
              rows={4}
              value={lessonContent}
              onChange={(e) => setLessonContent(e.target.value)}
              placeholder="Detailed lesson instructions and code walkthrough..."
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-foreground">
            <input
              type="checkbox"
              checked={lessonMandatory}
              onChange={(e) => setLessonMandatory(e.target.checked)}
              className="accent-primary"
            />
            <span>Required for graduation eligibility</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setLessonModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={savingLesson}>
              {savingLesson ? "Saving..." : "Save Lesson"}
            </Button>
          </div>
        </form>
      </Modal>
    </DashboardShell>
  );
}
