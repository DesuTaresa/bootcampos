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
import { useTrainerBatch } from "@/lib/useTrainerBatch";
import { formatDateTime, getStatusBadgeVariant } from "@/lib/utils";
import { EwsAlertItem } from "@/types/api";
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

export default function TrainerEwsPage() {
  const {
    batches,
    activeBatch,
    setActiveBatchId,
    loading: batchesLoading,
    error: batchesError,
    reload: reloadBatches,
  } = useTrainerBatch();

  const [alerts, setAlerts] = useState<EwsAlertItem[]>([]);
  const [resolvedFilter, setResolvedFilter] = useState<"false" | "true" | "all">(
    "false"
  );
  const [riskFilter, setRiskFilter] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Resolve intervention modal
  const [resolvingAlert, setResolvingAlert] = useState<EwsAlertItem | null>(
    null
  );
  const [actionTaken, setActionTaken] = useState("");
  const [resolving, setResolving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const loadAlerts = useCallback(async () => {
    if (!activeBatch) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        batchId: activeBatch.id,
        limit: "50",
      });
      if (resolvedFilter !== "all") {
        params.set("isResolved", resolvedFilter);
      }
      if (riskFilter) {
        params.set("riskLevel", riskFilter);
      }

      const res = await apiGet<{ alerts: EwsAlertItem[] }>(
        `/api/ews/alerts?${params.toString()}`
      );
      setAlerts(res.data.alerts);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load early warning alerts."
      );
    } finally {
      setLoading(false);
    }
  }, [activeBatch, resolvedFilter, riskFilter]);

  useEffect(() => {
    if (activeBatch) {
      void loadAlerts();
    }
  }, [activeBatch, loadAlerts]);

  const handleEvaluateCohort = async () => {
    if (!activeBatch) return;
    setEvaluating(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiPost<{
        evaluated: { enrollmentId: string; riskLevel: string }[];
      }>("/api/ews/evaluate", { batchId: activeBatch.id });

      const atRiskCount = res.data.evaluated.filter(
        (e) => e.riskLevel !== "LOW"
      ).length;
      setNotice(
        `Evaluated ${res.data.evaluated.length} learner(s) in ${activeBatch.code}. ${atRiskCount} flagged at MODERATE or CRITICAL risk.`
      );
      await loadAlerts();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to run EWS risk scan."
      );
    } finally {
      setEvaluating(false);
    }
  };

  const openResolveModal = (alert: EwsAlertItem) => {
    setResolvingAlert(alert);
    setActionTaken("");
    setModalError(null);
  };

  const handleResolveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvingAlert) return;
    setModalError(null);

    if (actionTaken.trim().length < 5) {
      setModalError("Please describe the counseling or mentoring action taken (min 5 chars).");
      return;
    }

    setResolving(true);
    try {
      await apiPost(`/api/ews/alerts/${resolvingAlert.id}/resolve`, {
        actionTaken: actionTaken.trim(),
      });
      setResolvingAlert(null);
      setNotice(
        `Logged intervention and resolved EWS alert for ${resolvingAlert.student.name}.`
      );
      await loadAlerts();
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
    <DashboardShell allowedRoles={["TRAINER"]}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            Early Warning System & Counseling
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Student Risk Monitoring (EWS)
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
            <Button
              type="button"
              disabled={evaluating}
              onClick={() => void handleEvaluateCohort()}
              className="gap-1.5"
            >
              <Activity className="h-4 w-4" />
              <span>{evaluating ? "Scanning..." : "Run EWS Risk Scan"}</span>
            </Button>
          )}
        </div>
      </div>

      {batchesError && (
        <ErrorBanner message={batchesError} onRetry={() => void reloadBatches()} />
      )}
      {error && <ErrorBanner message={error} onRetry={() => void loadAlerts()} />}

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
          description="Assign a cohort batch to view and counsel at-risk learners."
        />
      ) : (
        <div className="space-y-6">
          {/* Filters */}
          <Card>
            <CardContent className="flex flex-wrap items-end gap-4 py-4">
              <div className="space-y-1">
                <label
                  htmlFor="ews-status-filter"
                  className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  Alert Status
                </label>
                <Select
                  id="ews-status-filter"
                  className="w-44"
                  value={resolvedFilter}
                  onChange={(e) =>
                    setResolvedFilter(
                      e.target.value as "false" | "true" | "all"
                    )
                  }
                >
                  <option value="false">Open Alerts</option>
                  <option value="true">Resolved</option>
                  <option value="all">All Alerts</option>
                </Select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="ews-risk-filter"
                  className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  Severity Level
                </label>
                <Select
                  id="ews-risk-filter"
                  className="w-44"
                  value={riskFilter}
                  onChange={(e) => setRiskFilter(e.target.value)}
                >
                  <option value="">All Severities</option>
                  <option value="CRITICAL">CRITICAL</option>
                  <option value="MODERATE">MODERATE</option>
                </Select>
              </div>

              <Link href="/trainer" className="ml-auto">
                <Button variant="outline" size="sm">
                  Back to Studio
                </Button>
              </Link>
            </CardContent>
          </Card>

          {alerts.length === 0 ? (
            <EmptyState
              title="No Matching EWS Alerts"
              description="Run an EWS scan above or clear filters if all cohort learners are in healthy standing."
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
                        {alert.riskLevel} RISK · {alert.riskScore}/100
                      </Badge>
                      <Badge variant={alert.isResolved ? "success" : "warning"}>
                        {alert.isResolved ? "RESOLVED" : "OPEN"}
                      </Badge>
                    </div>
                    <CardTitle className="pt-2 text-lg">
                      {alert.student.name}
                    </CardTitle>
                    <CardDescription className="text-xs">
                      {alert.student.email} · {alert.batch.code} · Flagged{" "}
                      {formatDateTime(alert.createdAt)}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="space-y-4 text-xs">
                    <div className="rounded-lg border bg-muted/20 p-3 space-y-1">
                      <p className="font-semibold text-foreground">
                        Risk Signals Detected:
                      </p>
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
                            {alert.resolvedAt
                              ? formatDateTime(alert.resolvedAt)
                              : ""}
                            {alert.resolvedBy
                              ? ` by ${alert.resolvedBy.name}`
                              : ""}
                          </span>
                        </p>
                        <p className="text-muted-foreground">
                          {alert.actionTaken}
                        </p>
                      </div>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => openResolveModal(alert)}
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
        </div>
      )}

      {/* Resolve Intervention Modal */}
      <Modal
        open={Boolean(resolvingAlert)}
        onClose={() => setResolvingAlert(null)}
        title={
          resolvingAlert
            ? `Counseling Log: ${resolvingAlert.student.name}`
            : "Resolve EWS Alert"
        }
        description="Record 1-on-1 check-in notes, catch-up plan, or mentoring action before resolving."
      >
        <form onSubmit={handleResolveSubmit} className="space-y-4">
          {modalError && <ErrorBanner message={modalError} />}

          <div className="space-y-1.5">
            <label
              htmlFor="ews-action-taken"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Mentor Intervention & Action Taken *
            </label>
            <Textarea
              id="ews-action-taken"
              required
              rows={4}
              value={actionTaken}
              onChange={(e) => setActionTaken(e.target.value)}
              placeholder="Held 1-on-1 office hours, shared catch-up recording links, and agreed on revised submission timeline..."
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
              {resolving ? "Saving..." : "Log & Resolve Alert"}
            </Button>
          </div>
        </form>
      </Modal>
    </DashboardShell>
  );
}
