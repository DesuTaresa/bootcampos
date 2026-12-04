"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CreditCard,
  Download,
  Plus,
  Receipt,
  Sparkles,
} from "lucide-react";
import {
  apiGet,
  apiPost,
  ApiClientError,
  getApiDownloadUrl,
} from "@/lib/api";
import {
  formatCurrency,
  formatDate,
  getStatusBadgeVariant,
} from "@/lib/utils";
import {
  BatchSummary,
  InvoiceSummary,
  PaymentMethod,
  PaymentRecord,
  StudentEnrollment,
  TuitionInvoice,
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
import { Input, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import {
  EmptyState,
  ErrorBanner,
  LoadingCardSkeleton,
} from "@/components/ui/states";

export default function AdminFinancesPage() {
  const [invoices, setInvoices] = useState<TuitionInvoice[]>([]);
  const [summary, setSummary] = useState<InvoiceSummary>({
    totalInvoiced: 0,
    totalCollected: 0,
    totalOutstanding: 0,
  });
  const [batches, setBatches] = useState<BatchSummary[]>([]);
  const [enrollments, setEnrollments] = useState<
    Array<StudentEnrollment & { user?: { name: string; email: string } }>
  >([]);

  const [batchFilter, setBatchFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create Invoice Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [invEnrollmentId, setInvEnrollmentId] = useState("");
  const [invAmount, setInvAmount] = useState("2500");
  const [invDueDate, setInvDueDate] = useState("");

  // Record Payment Modal
  const [payingInvoice, setPayingInvoice] = useState<TuitionInvoice | null>(
    null
  );
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<PaymentMethod>("BANK_TRANSFER");
  const [payRef, setPayRef] = useState("");

  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const loadFinances = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: "50" });
      if (batchFilter) params.set("batchId", batchFilter);
      if (statusFilter) params.set("status", statusFilter);

      const [invRes, bRes, enrRes] = await Promise.all([
        apiGet<{ invoices: TuitionInvoice[]; summary: InvoiceSummary }>(
          `/api/billing/invoices?${params.toString()}`
        ),
        apiGet<{ batches: BatchSummary[] }>("/api/batches?limit=50"),
        apiGet<{
          enrollments: Array<
            StudentEnrollment & { user?: { name: string; email: string } }
          >;
        }>("/api/enrollments?limit=100"),
      ]);

      setInvoices(invRes.data.invoices);
      setSummary(invRes.data.summary);
      setBatches(bRes.data.batches);
      setEnrollments(enrRes.data.enrollments);
      setInvEnrollmentId((prev) => prev || enrRes.data.enrollments[0]?.id || "");
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load tuition invoices."
      );
    } finally {
      setLoading(false);
    }
  }, [batchFilter, statusFilter]);

  useEffect(() => {
    void loadFinances();
  }, [loadFinances]);

  const openCreateInvoice = () => {
    const due = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
    setInvDueDate(due.toISOString().slice(0, 10));
    setInvAmount("2500");
    setModalError(null);
    setCreateOpen(true);
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invEnrollmentId) return;
    setSaving(true);
    setModalError(null);
    try {
      const res = await apiPost<{ invoice: TuitionInvoice }>(
        "/api/billing/invoices",
        {
          enrollmentId: invEnrollmentId,
          amount: Number(invAmount),
          dueDate: new Date(invDueDate).toISOString(),
        }
      );
      setCreateOpen(false);
      setNotice(`Issued tuition invoice ${res.data.invoice.invoiceNumber}.`);
      await loadFinances();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setModalError(err.details?.map((d) => d.message).join(" ") || err.message);
      } else {
        setModalError("Failed to issue invoice.");
      }
    } finally {
      setSaving(false);
    }
  };

  const openPayModal = (inv: TuitionInvoice) => {
    const rem = Math.max(0, Number(inv.amount) - Number(inv.paidAmount));
    setPayingInvoice(inv);
    setPayAmount(rem.toFixed(2));
    setPayMethod("BANK_TRANSFER");
    setPayRef("");
    setModalError(null);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingInvoice) return;
    setSaving(true);
    setModalError(null);
    try {
      const res = await apiPost<{ payment: PaymentRecord }>(
        `/api/billing/invoices/${payingInvoice.id}/pay`,
        {
          amount: Number(payAmount),
          paymentMethod: payMethod,
          ...(payRef.trim() ? { transactionRef: payRef.trim() } : {}),
        }
      );
      setPayingInvoice(null);
      setNotice(
        `Recorded payment (${res.data.payment.receiptNumber}) for ${payingInvoice.invoiceNumber}.`
      );
      await loadFinances();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setModalError(err.details?.map((d) => d.message).join(" ") || err.message);
      } else {
        setModalError("Failed to record payment.");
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
            Financial Operations
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Tuition Invoices & Receipts
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          {enrollments.length > 0 && (
            <Button type="button" onClick={openCreateInvoice} className="gap-1.5">
              <Plus className="h-4 w-4" />
              <span>Issue Invoice</span>
            </Button>
          )}
          <Link href="/admin">
            <Button variant="outline" size="sm">
              Back to Overview
            </Button>
          </Link>
        </div>
      </div>

      {error && (
        <ErrorBanner message={error} onRetry={() => void loadFinances()} />
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs font-semibold uppercase">
              Total Invoiced
            </CardDescription>
            <CardTitle className="text-2xl font-extrabold">
              {formatCurrency(summary.totalInvoiced)}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs font-semibold uppercase">
              Collected Revenue
            </CardDescription>
            <CardTitle className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
              {formatCurrency(summary.totalCollected)}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs font-semibold uppercase">
              Outstanding Balance
            </CardDescription>
            <CardTitle className="text-2xl font-extrabold text-amber-600 dark:text-amber-400">
              {formatCurrency(summary.totalOutstanding)}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="flex flex-wrap items-end gap-4 py-4">
          <div className="space-y-1">
            <label
              htmlFor="fin-batch"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Cohort Batch
            </label>
            <Select
              id="fin-batch"
              className="w-56"
              value={batchFilter}
              onChange={(e) => setBatchFilter(e.target.value)}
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
              htmlFor="fin-status"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Invoice Status
            </label>
            <Select
              id="fin-status"
              className="w-44"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="UNPAID">UNPAID</option>
              <option value="PARTIALLY_PAID">PARTIALLY PAID</option>
              <option value="PAID">PAID</option>
              <option value="CANCELLED">CANCELLED</option>
            </Select>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <LoadingCardSkeleton count={3} />
      ) : invoices.length === 0 ? (
        <EmptyState
          title="No Tuition Invoices Found"
          description="Issue an invoice for any active student enrollment to track payments and receipts."
        />
      ) : (
        <div className="space-y-4">
          {invoices.map((inv) => {
            const total = Number(inv.amount);
            const paid = Number(inv.paidAmount);
            const remaining = Math.max(0, total - paid);
            const canPay =
              inv.status !== "PAID" &&
              inv.status !== "CANCELLED" &&
              remaining > 0;

            return (
              <Card key={inv.id}>
                <CardHeader className="border-b">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-foreground">
                          {inv.invoiceNumber}
                        </span>
                        <Badge variant={getStatusBadgeVariant(inv.status)}>
                          {inv.status.replace(/_/g, " ")}
                        </Badge>
                      </div>
                      <CardDescription className="mt-1 text-xs">
                        {inv.enrollment?.user.name || "Learner"} (
                        {inv.enrollment?.user.email}) ·{" "}
                        {inv.enrollment?.batch.bootcamp.title} (
                        {inv.enrollment?.batch.code}) · Due{" "}
                        {formatDate(inv.dueDate)}
                      </CardDescription>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right text-xs">
                        <p className="text-muted-foreground">Paid / Total</p>
                        <p className="font-bold text-foreground">
                          {formatCurrency(paid)} / {formatCurrency(total)}
                        </p>
                      </div>
                      {canPay && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => openPayModal(inv)}
                          className="gap-1.5"
                        >
                          <CreditCard className="h-3.5 w-3.5" />
                          <span>Record Payment</span>
                        </Button>
                      )}
                    </div>
                  </div>
                </CardHeader>

                {inv.payments.length > 0 && (
                  <CardContent className="space-y-2 pt-4">
                    {inv.payments.map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/20 px-3 py-2 text-xs"
                      >
                        <span className="flex items-center gap-2">
                          <Receipt className="h-3.5 w-3.5 text-primary" />
                          <span className="font-mono font-semibold">
                            {p.receiptNumber}
                          </span>
                          <span className="text-muted-foreground">
                            {p.paymentMethod} · {formatDate(p.paidAt)}
                          </span>
                        </span>

                        <div className="flex items-center gap-3">
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">
                            {formatCurrency(p.amount)}
                          </span>
                          <a
                            href={getApiDownloadUrl(
                              `/api/billing/payments/${p.id}/receipt?format=pdf`
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 gap-1 px-2 text-[11px]"
                            >
                              <Download className="h-3 w-3" />
                              <span>Receipt PDF</span>
                            </Button>
                          </a>
                        </div>
                      </div>
                    ))}
                  </CardContent>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Issue Invoice Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Issue Student Tuition Invoice"
      >
        <form onSubmit={handleCreateInvoice} className="space-y-4">
          {modalError && <ErrorBanner message={modalError} />}

          <div className="space-y-1.5">
            <label
              htmlFor="inv-enr"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Student Enrollment *
            </label>
            <Select
              id="inv-enr"
              value={invEnrollmentId}
              onChange={(e) => setInvEnrollmentId(e.target.value)}
            >
              {enrollments.map((enr) => (
                <option key={enr.id} value={enr.id}>
                  {enr.user?.name || enr.userId} — {enr.batch.code}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="inv-amt"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Amount (USD) *
              </label>
              <Input
                id="inv-amt"
                type="number"
                step="0.01"
                min="1"
                required
                value={invAmount}
                onChange={(e) => setInvAmount(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="inv-due"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Due Date *
              </label>
              <Input
                id="inv-due"
                type="date"
                required
                value={invDueDate}
                onChange={(e) => setInvDueDate(e.target.value)}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Issuing..." : "Issue Invoice"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={Boolean(payingInvoice)}
        onClose={() => setPayingInvoice(null)}
        title={
          payingInvoice
            ? `Record Payment: ${payingInvoice.invoiceNumber}`
            : "Record Payment"
        }
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          {modalError && <ErrorBanner message={modalError} />}

          <div className="space-y-1.5">
            <label
              htmlFor="adm-pay-amt"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Amount (USD) *
            </label>
            <Input
              id="adm-pay-amt"
              type="number"
              step="0.01"
              min="0.01"
              required
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="adm-pay-method"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Method
            </label>
            <Select
              id="adm-pay-method"
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
            >
              <option value="BANK_TRANSFER">Bank Transfer</option>
              <option value="STRIPE">Card / Stripe</option>
              <option value="CASH">Cash</option>
              <option value="MOBILE_MONEY">Mobile Money</option>
              <option value="OTHER">Other</option>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="adm-pay-ref"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Transaction Reference (Optional)
            </label>
            <Input
              id="adm-pay-ref"
              value={payRef}
              onChange={(e) => setPayRef(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setPayingInvoice(null)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Record Payment"}
            </Button>
          </div>
        </form>
      </Modal>
    </DashboardShell>
  );
}
