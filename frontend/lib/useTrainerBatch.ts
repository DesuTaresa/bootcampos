"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { apiGet, ApiClientError } from "@/lib/api";
import { BatchSummary } from "@/types/api";
import { useAuth } from "@/components/providers/AuthProvider";

const STORAGE_KEY = "bootcampos_active_trainer_batch_id";

export function useTrainerBatch(preferredBatchId?: string | null) {
  const { user } = useAuth();
  const [batches, setBatches] = useState<BatchSummary[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadBatches = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiGet<{ batches: BatchSummary[] }>(
        "/api/batches?limit=50"
      );
      const isAdmin =
        user.roles.includes("ADMIN") || user.roles.includes("SUPER_ADMIN");
      const assigned = isAdmin
        ? res.data.batches
        : res.data.batches.filter((b) =>
            b.trainerAssignments.some((ta) => ta.userId === user.id)
          );
      const items = assigned.length > 0 ? assigned : res.data.batches;
      setBatches(items);

      let stored = "";
      if (typeof window !== "undefined") {
        stored = window.localStorage.getItem(STORAGE_KEY) || "";
      }

      const candidate =
        (preferredBatchId &&
          items.find((b) => b.id === preferredBatchId)?.id) ||
        (stored && items.find((b) => b.id === stored)?.id) ||
        items.find((b) => b.isActive)?.id ||
        items[0]?.id ||
        "";

      setSelectedBatchId(candidate);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load your assigned batches."
      );
    } finally {
      setLoading(false);
    }
  }, [user, preferredBatchId]);

  useEffect(() => {
    if (user) {
      void loadBatches();
    }
  }, [user, loadBatches]);

  const setActiveBatchId = useCallback((id: string) => {
    setSelectedBatchId(id);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, id);
    }
  }, []);

  const activeBatch = useMemo(
    () => batches.find((b) => b.id === selectedBatchId) ?? batches[0] ?? null,
    [batches, selectedBatchId]
  );

  return {
    batches,
    activeBatch,
    setActiveBatchId,
    loading,
    error,
    reload: loadBatches,
  };
}
