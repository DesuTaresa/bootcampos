"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { apiGet, apiPost, ApiClientError } from "@/lib/api";
import { formatDateTime, getStatusBadgeVariant } from "@/lib/utils";
import { BatchSummary, EwsAlertItem } from "@/types/api";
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
import { Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import {
  EmptyState,
  ErrorBanner,
  LoadingCardSkeleton,
} from "@/components/ui/states";

export default function AdminEwsPage() {
  const [batches, setBatches] = useState<BatchSummary[]>([]);
  const [batchId, setBatchId] = useState("");
  const [resolvedFilter, setResolvedFilter] = useState<"false" | "true" | "all">(
    "false"
  );
  const [riskFilter, setRiskFilter] = useState("");
  const [alerts, setAlerts] = useState<EwsAlertItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [resolvingAlert, setResolvingAlert] = useState<EwsAlertItem | null>(
    null
  );
  const [actionTaken, setActionTaken] = useState("");
  const [resolving, setResolving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const loadBatchesAndAlerts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: "100" });
      if (batchId) params.set("batchId", batchId);
      if (resolvedFilter !== "all") params.set("isResolved", resolvedFilter);
      if (riskFilter) params.set("riskLevel", riskFilter);

      const [bRes, aRes] = await Promise.all([
        apiGet<{ batches: BatchSummary[] }>("/api/batches?limit=50"),
        apiGet<{ alerts: EwsAlertItem[] }>(
          `/api/ews/alerts?${params.toString()}`
        ),
      ]);
      setBatches(bRes.data.batches);
      setAlerts(aRes.data.alerts);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load platform EWS alerts."
      );
    } finally {
      setLoading(false);
    }
  }, [batchId, resolvedFilter, riskFilter]);

  useEffect(() => {
    void loadBatchesAndAlerts();
  }, [loadBatchesAndAlerts]);

  const handleRunScan = async () => {
    setEvaluating(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiPost<{
        evaluated: { enrollmentId: string; riskLevel: string }[];
      }>("/api/ews/evaluate", batchId ? { batchId } : {});
      const atRisk = res.data.evaluated.filter(
        (e) => e.riskLevel !== "LOW"
      ).length;
      setNotice(
        `Scanned ${res.data.evaluated.length} active enrollment(s). ${atRisk} flagged MODERATE or CRITICAL.`
      );
      await loadBatchesAndAlerts();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to run EWS risk evaluation."
      );
    } finally {
      setEvaluating(false);
    }
  };

  const handleResolveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvingAlert) return;
    setModalError(null);
    if (actionTaken.trim().length < 5) {
      setModalError("Please describe the administrative/mentor intervention taken.");
      return;
    }

    setResolving(true);
    try {
      await apiPost(`/api/ews/alerts/${resolvingAlert.id}/resolve`, {
        actionTaken: actionTaken.trim(),
      });
      setResolvingAlert(null);
      setNotice(
        `Resolved EWS alert for ${resolvingAlert.student.name} (${resolvingAlert.batch.code}).`
      );
      await loadBatchesAndAlerts();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setModalError(err.details?.map((d) => d.message).join(" ") || err.message);
      } else {
        setModalError("Failed to resolve alert.");
      }
    } finally {
      setResolving(false);
    }
  };

  return (
    <DashboardShell allowedRoles={["ADMIN", "SUPER_ADMIN"]}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            Platform Retention & Care
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Early Warning Intervention Center
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={evaluating}
            onClick={() => void handleRunScan()}
            className="gap-1.5"
          >
            <Activity className="h-4 w-4" />
            <span>
              {evaluating
                ? "Evaluating..."
                : batchId
                ? "Scan Selected Batch"
                : "Scan Entire Platform"}
            </span>
          </Button>
          <Link href="/admin">
            <Button variant="outline" size="sm">
              Back to Overview
            </Button>
          </Link>
        </div>
      </div>

      {error && (
        <ErrorBanner
          message={error}
          onRetry={() => void loadBatchesAndAlerts()}
        />
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <Card>
        <CardContent className="flex flex-wrap items-end gap-4 py-4">
          <div className="space-y-1">
            <label
              htmlFor="adm-ews-batch"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Cohort Batch
            </label>
            <Select
              id="adm-ews-batch"
              className="w-56"
              value={batchId}
              onChange={(e) => setBatchId(e.target.value)}
            >
              <option value="">All Batches</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.bootcamp.title} ({b.code})
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="adm-ews-status"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Status
            </label>
            <Select
              id="adm-ews-status"
              className="w-40"
              value={resolvedFilter}
              onChange={(e) =>
                setResolvedFilter(e.target.value as "false" | "true" | "all")
              }
            >
              <option value="false">Open</option>
              <option value="true">Resolved</option>
              <option value="all">All</option>
            </Select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="adm-ews-risk"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Severity
            </label>
            <Select
              id="adm-ews-risk"
              className="w-40"
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value)}
            >
              <option value="">All Levels</option>
              <option value="CRITICAL">CRITICAL</option>
              <option value="MODERATE">MODERATE</option>
            </Select>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <LoadingCardSkeleton count={3} />
      ) : alerts.length === 0 ? (
        <EmptyState
          title="No Matching EWS Alerts"
          description="Click Scan Entire Platform above to evaluate student risk signals across all cohorts."
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {alerts.map((alert) => (
            <Card
              key={alert.id}
              className={
                !alert.isResolved && alert.riskLevel === "CRITICAL"
                  ? "border-destructive/40"
                  : ""
              }
            >
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant={getStatusBadgeVariant(alert.riskLevel)}>
                    <AlertTriangle className="mr-1 h-3 w-3" />
                    {alert.riskLevel} · {alert.riskScore}/100
                  </Badge>
                  <Badge variant={alert.isResolved ? "success" : "warning"}>
                    {alert.isResolved ? "RESOLVED" : "OPEN"}
                  </Badge>
                </div>
                <CardTitle className="pt-2 text-lg">
                  {alert.student.name}
                </CardTitle>
                <CardDescription className="text-xs">
                  {alert.batch.bootcampTitle} ({alert.batch.code}) ·{" "}
                  {alert.student.email}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4 text-xs">
                <div className="rounded-lg border bg-muted/20 p-3 space-y-1">
                  <p className="font-semibold text-foreground">Triggers:</p>
                  <ul className="list-disc pl-4 text-muted-foreground">
                    {alert.triggers.map((t, idx) => (
                      <li key={idx}>{t}</li>
                    ))}
                  </ul>
                </div>

                {alert.isResolved ? (
                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-1">
                    <p className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>
                        Resolved{" "}
                        {alert.resolvedAt ? formatDateTime(alert.resolvedAt) : ""}
                        {alert.resolvedBy ? ` by ${alert.resolvedBy.name}` : ""}
                      </span>
                    </p>
                    <p className="text-muted-foreground">{alert.actionTaken}</p>
                  </div>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setResolvingAlert(alert);
                      setActionTaken("");
                      setModalError(null);
                    }}
                    className="gap-1.5"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>Log Intervention & Resolve</span>
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(resolvingAlert)}
        onClose={() => setResolvingAlert(null)}
        title={
          resolvingAlert
            ? `Resolve Alert: ${resolvingAlert.student.name}`
            : "Resolve EWS Alert"
        }
      >
        <form onSubmit={handleResolveSubmit} className="space-y-4">
          {modalError && <ErrorBanner message={modalError} />}

          <div className="space-y-1.5">
            <label
              htmlFor="adm-ews-action"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Intervention Action Taken *
            </label>
            <Textarea
              id="adm-ews-action"
              required
              rows={4}
              value={actionTaken}
              onChange={(e) => setActionTaken(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setResolvingAlert(null)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={resolving}>
              {resolving ? "Resolving..." : "Confirm Resolution"}
            </Button>
          </div>
        </form>
      </Modal>
    </DashboardShell>
  );
}
