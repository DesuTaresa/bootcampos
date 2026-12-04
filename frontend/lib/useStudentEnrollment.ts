"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { apiGet, ApiClientError } from "@/lib/api";
import { StudentEnrollment } from "@/types/api";
import { useAuth } from "@/components/providers/AuthProvider";

const STORAGE_KEY = "bootcampos_active_enrollment_id";

export function useStudentEnrollment(preferredEnrollmentId?: string | null) {
  const { user } = useAuth();
  const [enrollments, setEnrollments] = useState<StudentEnrollment[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadEnrollments = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiGet<{ enrollments: StudentEnrollment[] }>(
        "/api/enrollments?limit=50"
      );
      const list = res.data.enrollments.filter((e) => e.userId === user.id);
      const items = list.length > 0 ? list : res.data.enrollments;
      setEnrollments(items);

      let stored = "";
      if (typeof window !== "undefined") {
        stored = window.localStorage.getItem(STORAGE_KEY) || "";
      }

      const candidate =
        (preferredEnrollmentId &&
          items.find((e) => e.id === preferredEnrollmentId)?.id) ||
        (stored && items.find((e) => e.id === stored)?.id) ||
        items.find((e) => e.status === "ACTIVE")?.id ||
        items[0]?.id ||
        "";

      setSelectedId(candidate);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load your cohort enrollments."
      );
    } finally {
      setLoading(false);
    }
  }, [user, preferredEnrollmentId]);

  useEffect(() => {
    if (user) {
      void loadEnrollments();
    }
  }, [user, loadEnrollments]);

  const setActiveEnrollmentId = useCallback((id: string) => {
    setSelectedId(id);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, id);
    }
  }, []);

  const activeEnrollment = useMemo(
    () => enrollments.find((e) => e.id === selectedId) ?? enrollments[0] ?? null,
    [enrollments, selectedId]
  );

  return {
    enrollments,
    activeEnrollment,
    setActiveEnrollmentId,
    loading,
    error,
    reload: loadEnrollments,
  };
}
