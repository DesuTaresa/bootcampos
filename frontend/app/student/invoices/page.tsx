"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  CreditCard,
  Download,
  Receipt,
  Sparkles,
} from "lucide-react";
import {
  apiGet,
  apiPost,
  ApiClientError,
  getApiDownloadUrl,
} from "@/lib/api";
import { useStudentEnrollment } from "@/lib/useStudentEnrollment";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  getStatusBadgeVariant,
} from "@/lib/utils";
import {
  InvoiceSummary,
  PaymentMethod,
  PaymentRecord,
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
import { Progress } from "@/components/ui/progress";
import {
  EmptyState,
  ErrorBanner,
  LoadingCardSkeleton,
} from "@/components/ui/states";

export default function StudentInvoicesPage() {
  const {
    activeEnrollment,
    loading: enrollmentLoading,
    error: enrollmentError,
    reload: reloadEnrollments,
  } = useStudentEnrollment();

  const [invoices, setInvoices] = useState<TuitionInvoice[]>([]);
  const [summary, setSummary] = useState<InvoiceSummary>({
    totalInvoiced: 0,
    totalCollected: 0,
    totalOutstanding: 0,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Payment modal state
  const [payingInvoice, setPayingInvoice] = useState<TuitionInvoice | null>(
    null
  );
  const [payAmount, setPayAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("STRIPE");
  const [transactionRef, setTransactionRef] = useState("");
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);

  const loadInvoices = useCallback(async () => {
    if (!activeEnrollment) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiGet<{
        invoices: TuitionInvoice[];
        summary: InvoiceSummary;
      }>(`/api/billing/invoices?enrollmentId=${activeEnrollment.id}&limit=50`);
      setInvoices(res.data.invoices);
      setSummary(res.data.summary);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load tuition invoices."
      );
    } finally {
      setLoading(false);
    }
  }, [activeEnrollment]);

  useEffect(() => {
    if (activeEnrollment) {
      void loadInvoices();
    }
  }, [activeEnrollment, loadInvoices]);

  const openPaymentModal = (inv: TuitionInvoice) => {
    const remaining = Math.max(
      0,
      Number(inv.amount) - Number(inv.paidAmount)
    );
    setPayingInvoice(inv);
    setPayAmount(remaining.toFixed(2));
    setPaymentMethod("STRIPE");
    setTransactionRef("");
    setPayError(null);
  };

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingInvoice) return;
    setPayError(null);

    const parsedAmount = Number(payAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setPayError("Enter a valid positive payment amount.");
      return;
    }

    setPaying(true);
    try {
      const res = await apiPost<{
        payment: PaymentRecord;
        invoice: TuitionInvoice;
      }>(`/api/billing/invoices/${payingInvoice.id}/pay`, {
        amount: parsedAmount,
        paymentMethod,
        ...(transactionRef.trim()
          ? { transactionRef: transactionRef.trim() }
          : {}),
      });

      setPayingInvoice(null);
      setSuccessMsg(
        `Payment of ${formatCurrency(res.data.payment.amount)} confirmed! Receipt ${res.data.payment.receiptNumber} is ready below.`
      );
      await loadInvoices();
    } catch (err) {
      if (err instanceof ApiClientError) {
        const detail = err.details?.map((d) => d.message).join(" ");
        setPayError(detail || err.message);
      } else {
        setPayError("Payment failed. Please check the amount and try again.");
      }
    } finally {
      setPaying(false);
    }
  };

  return (
    <DashboardShell allowedRoles={["STUDENT"]}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            Tuition & Billing
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Invoices & Payment Receipts
          </h1>
          {activeEnrollment && (
            <p className="mt-1 text-sm text-muted-foreground">
              {activeEnrollment.batch.bootcamp.title} ({activeEnrollment.batch.code})
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <Link href="/student/certificates">
            <Button variant="outline" size="sm">
              Check Certificate Eligibility
            </Button>
          </Link>
        </div>
      </div>

      {enrollmentError && (
        <ErrorBanner message={enrollmentError} onRetry={() => void reloadEnrollments()} />
      )}

      {successMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {enrollmentLoading || (loading && invoices.length === 0) ? (
        <LoadingCardSkeleton count={3} />
      ) : !activeEnrollment ? (
        <EmptyState
          title="No Active Enrollment"
          description="Tuition invoices and installment payment receipts will appear here once enrolled in a cohort."
          action={
            <Link href="/#programs">
              <Button>Browse Programs</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          {error && (
            <ErrorBanner message={error} onRetry={() => void loadInvoices()} />
          )}

          {/* Billing KPI Summary */}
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
                  Total Paid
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
                <CardTitle
                  className={`text-2xl font-extrabold ${
                    summary.totalOutstanding > 0
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-primary"
                  }`}
                >
                  {formatCurrency(summary.totalOutstanding)}
                </CardTitle>
              </CardHeader>
            </Card>
          </div>

          {/* Invoices List */}
          {invoices.length === 0 ? (
            <EmptyState
              title="No Tuition Invoices Issued"
              description="No tuition invoices have been generated for this enrollment yet."
            />
          ) : (
            <div className="space-y-5">
              {invoices.map((inv) => {
                const total = Number(inv.amount);
                const paid = Number(inv.paidAmount);
                const remaining = Math.max(0, total - paid);
                const pct =
                  total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 100;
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
                            Issued {formatDate(inv.createdAt)} · Due{" "}
                            {formatDate(inv.dueDate)}
                          </CardDescription>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="text-right">
                            <p className="text-xs text-muted-foreground">
                              Remaining / Total
                            </p>
                            <p className="text-sm font-bold text-foreground">
                              {formatCurrency(remaining)} / {formatCurrency(total)}
                            </p>
                          </div>

                          {canPay ? (
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => openPaymentModal(inv)}
                              className="gap-1.5"
                            >
                              <CreditCard className="h-4 w-4" />
                              <span>Pay Tuition</span>
                            </Button>
                          ) : inv.status === "PAID" ? (
                            <Badge variant="success" className="gap-1 py-1 px-2.5">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Settled</span>
                            </Badge>
                          ) : null}
                        </div>
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-4 pt-5">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>Installment Progress</span>
                          <span className="font-semibold text-foreground">
                            {pct}% Paid ({formatCurrency(paid)})
                          </span>
                        </div>
                        <Progress value={pct} />
                      </div>

                      <div className="space-y-2">
                        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          <Receipt className="h-3.5 w-3.5 text-primary" />
                          <span>Payment History ({inv.payments.length})</span>
                        </p>

                        {inv.payments.length === 0 ? (
                          <p className="rounded-lg border border-dashed py-4 text-center text-xs text-muted-foreground">
                            No payments recorded for this invoice yet.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {inv.payments.map((payment) => (
                              <div
                                key={payment.id}
                                className="flex flex-col gap-2 rounded-lg border bg-muted/20 p-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                              >
                                <div className="space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-mono font-bold text-foreground">
                                      {payment.receiptNumber}
                                    </span>
                                    <Badge variant="outline" className="text-[10px]">
                                      {payment.paymentMethod.replace(/_/g, " ")}
                                    </Badge>
                                  </div>
                                  <p className="text-muted-foreground">
                                    Paid {formatDateTime(payment.paidAt)}
                                    {payment.transactionRef &&
                                      ` · Ref: ${payment.transactionRef}`}
                                  </p>
                                </div>

                                <div className="flex items-center gap-3">
                                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                                    {formatCurrency(payment.amount)}
                                  </span>
                                  <a
                                    href={getApiDownloadUrl(
                                      `/api/billing/payments/${payment.id}/receipt?format=pdf`
                                    )}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                  >
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      className="gap-1.5 text-xs"
                                    >
                                      <Download className="h-3.5 w-3.5" />
                                      <span>PDF Receipt</span>
                                    </Button>
                                  </a>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Payment Modal */}
      <Modal
        open={Boolean(payingInvoice)}
        onClose={() => setPayingInvoice(null)}
        title={
          payingInvoice
            ? `Pay Invoice ${payingInvoice.invoiceNumber}`
            : "Record Tuition Payment"
        }
        description="Submit a full or partial installment payment."
      >
        <form onSubmit={handlePaySubmit} className="space-y-4">
          {payError && <ErrorBanner message={payError} />}

          <div className="space-y-1.5">
            <label
              htmlFor="pay-amount"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Payment Amount (USD) *
            </label>
            <Input
              id="pay-amount"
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
              htmlFor="pay-method"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Payment Method
            </label>
            <Select
              id="pay-method"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
            >
              <option value="STRIPE">Card / Stripe</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
              <option value="MOBILE_MONEY">Mobile Money</option>
              <option value="CASH">Cash</option>
              <option value="OTHER">Other</option>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="pay-ref"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Transaction Reference (Optional)
            </label>
            <Input
              id="pay-ref"
              placeholder="Auto-generated if left blank"
              value={transactionRef}
              onChange={(e) => setTransactionRef(e.target.value)}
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
            <Button type="submit" disabled={paying} className="gap-1.5">
              <CreditCard className="h-4 w-4" />
              <span>{paying ? "Processing..." : "Confirm Payment"}</span>
            </Button>
          </div>
        </form>
      </Modal>
    </DashboardShell>
  );
}
