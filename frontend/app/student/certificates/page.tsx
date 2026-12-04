"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Award,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import {
  apiGet,
  apiPost,
  ApiClientError,
  getApiDownloadUrl,
} from "@/lib/api";
import { useStudentEnrollment } from "@/lib/useStudentEnrollment";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  CertificateEligibilityReport,
  IssuedCertificateRecord,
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
import {
  EmptyState,
  ErrorBanner,
  LoadingCardSkeleton,
} from "@/components/ui/states";

export default function StudentCertificatesPage() {
  const {
    activeEnrollment,
    loading: enrollmentLoading,
    error: enrollmentError,
    reload: reloadEnrollments,
  } = useStudentEnrollment();

  const [eligibility, setEligibility] =
    useState<CertificateEligibilityReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [issuing, setIssuing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issuedMsg, setIssuedMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadEligibility = useCallback(async () => {
    if (!activeEnrollment) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiGet<CertificateEligibilityReport>(
        `/api/certificates/enrollments/${activeEnrollment.id}/eligibility`
      );
      setEligibility(res.data);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to check graduation certificate eligibility."
      );
    } finally {
      setLoading(false);
    }
  }, [activeEnrollment]);

  useEffect(() => {
    if (activeEnrollment) {
      void loadEligibility();
    }
  }, [activeEnrollment, loadEligibility]);

  const handleIssueCertificate = async () => {
    if (!activeEnrollment) return;
    setIssuing(true);
    setError(null);
    setIssuedMsg(null);
    try {
      const res = await apiPost<{ certificate: IssuedCertificateRecord }>(
        `/api/certificates/enrollments/${activeEnrollment.id}/issue`
      );
      setIssuedMsg(
        `Certificate ${res.data.certificate.certificateCode} has been officially issued!`
      );
      await loadEligibility();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to issue graduation certificate."
      );
    } finally {
      setIssuing(false);
    }
  };

  const handleCopyDigest = async (hash: string) => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard unavailable
    }
  };

  const cert = eligibility?.existingCertificate ?? null;

  return (
    <DashboardShell allowedRoles={["STUDENT"]}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            Graduation & Credentials
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Digital Certificates
          </h1>
          {activeEnrollment && (
            <p className="mt-1 text-sm text-muted-foreground">
              {activeEnrollment.batch.bootcamp.title} ({activeEnrollment.batch.code})
            </p>
          )}
        </div>
        <Link href="/student">
          <Button variant="outline" size="sm">
            Back to Learning Hub
          </Button>
        </Link>
      </div>

      {enrollmentError && (
        <ErrorBanner message={enrollmentError} onRetry={() => void reloadEnrollments()} />
      )}

      {issuedMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>{issuedMsg}</span>
        </div>
      )}

      {enrollmentLoading || (loading && !eligibility) ? (
        <LoadingCardSkeleton count={2} />
      ) : !activeEnrollment ? (
        <EmptyState
          title="No Enrolled Cohort"
          description="Complete a bootcamp cohort to unlock and download your SHA-256 verifiable certificate."
          action={
            <Link href="/#programs">
              <Button>Browse Programs</Button>
            </Link>
          }
        />
      ) : error && !eligibility ? (
        <ErrorBanner message={error} onRetry={() => void loadEligibility()} />
      ) : eligibility ? (
        <div className="space-y-6">
          {error && (
            <ErrorBanner message={error} onRetry={() => void loadEligibility()} />
          )}

          {/* Issued Certificate Showcase */}
          {cert ? (
            <Card className="border-emerald-500/40 bg-gradient-to-br from-emerald-500/5 via-card to-card shadow-sm">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                      <Award className="h-5 w-5" />
                    </div>
                    <div>
                      <CardTitle className="text-lg">
                        Official Graduation Certificate Issued
                      </CardTitle>
                      <CardDescription className="text-xs">
                        Issued on {formatDate(cert.issuedAt)} · Cryptographically signed
                      </CardDescription>
                    </div>
                  </div>
                  <Badge variant="success">ISSUED</Badge>
                </div>
              </CardHeader>

              <CardContent className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border bg-background/80 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Verification Code
                    </p>
                    <p className="mt-1 font-mono text-lg font-bold text-primary">
                      {cert.certificateCode}
                    </p>
                  </div>

                  <div className="rounded-xl border bg-background/80 p-4">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        SHA-256 Digest
                      </p>
                      <button
                        type="button"
                        onClick={() => void handleCopyDigest(cert.verificationHash)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                      >
                        {copied ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                    <p className="mt-1.5 break-all font-mono text-xs text-foreground">
                      {cert.verificationHash}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3">
                  <a
                    href={getApiDownloadUrl(
                      `/api/certificates/enrollments/${activeEnrollment.id}/download`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Button className="gap-2">
                      <Download className="h-4 w-4" />
                      <span>Download Official PDF</span>
                    </Button>
                  </a>

                  <Link href={`/verify/${encodeURIComponent(cert.certificateCode)}`}>
                    <Button variant="outline" className="gap-2">
                      <ShieldCheck className="h-4 w-4 text-primary" />
                      <span>Open Public Verification Page</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card
              className={
                eligibility.isEligible
                  ? "border-primary/40 bg-primary/5"
                  : "border-border"
              }
            >
              <CardContent className="flex flex-col gap-4 py-6 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Award className="h-5 w-5 text-primary" />
                    <h2 className="text-lg font-bold text-foreground">
                      {eligibility.isEligible
                        ? "You Are Eligible to Graduate!"
                        : "Certificate Requirements In Progress"}
                    </h2>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {eligibility.isEligible
                      ? "All academic thresholds and tuition settlement requirements have been met. Claim your official PDF certificate below."
                      : "Complete every academic and tuition requirement in the checklist below to issue your official certificate."}
                  </p>
                </div>

                {eligibility.isEligible ? (
                  <Button
                    type="button"
                    disabled={issuing}
                    onClick={() => void handleIssueCertificate()}
                    className="shrink-0 gap-2"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>
                      {issuing ? "Issuing Certificate..." : "Claim Official Certificate"}
                    </span>
                  </Button>
                ) : !eligibility.tuitionSettled ? (
                  <Link href="/student/invoices" className="shrink-0">
                    <Button variant="outline" className="gap-2">
                      <CreditCard className="h-4 w-4" />
                      <span>
                        Settle Tuition ({formatCurrency(eligibility.outstandingBalance)})
                      </span>
                    </Button>
                  </Link>
                ) : null}
              </CardContent>
            </Card>
          )}

          {/* Eligibility Checklist */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Graduation Eligibility Checklist
              </CardTitle>
              <CardDescription className="text-xs">
                Verified automatically against curriculum progress, assessments, attendance, and billing
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[
                {
                  label: "Mandatory Lessons",
                  satisfied: eligibility.requirements.mandatoryLessons.satisfied,
                  detail: `${eligibility.requirements.mandatoryLessons.current} / ${eligibility.requirements.mandatoryLessons.required} completed`,
                },
                {
                  label: "Live Class Attendance",
                  satisfied: eligibility.requirements.attendance.satisfied,
                  detail: `${eligibility.requirements.attendance.currentPct}% (min ${eligibility.requirements.attendance.requiredPct}%)`,
                },
                {
                  label: "Assignment Average",
                  satisfied: eligibility.requirements.assignments.satisfied,
                  detail: `${eligibility.requirements.assignments.currentPct}% (min ${eligibility.requirements.assignments.requiredPct}%)`,
                },
                {
                  label: "Capstone Milestones",
                  satisfied: eligibility.requirements.capstone.satisfied,
                  detail: `${eligibility.requirements.capstone.approved} / ${eligibility.requirements.capstone.required} approved`,
                },
                {
                  label: "Tuition Settled",
                  satisfied: eligibility.tuitionSettled,
                  detail: eligibility.tuitionSettled
                    ? "All invoices paid ($0.00 due)"
                    : `${formatCurrency(eligibility.outstandingBalance)} remaining`,
                },
              ].map((req) => (
                <div
                  key={req.label}
                  className={`rounded-xl border p-4 ${
                    req.satisfied
                      ? "border-emerald-500/30 bg-emerald-500/5"
                      : "bg-muted/20"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-foreground">
                      {req.label}
                    </span>
                    {req.satisfied ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <XCircle className="h-4 w-4 text-amber-500" />
                    )}
                  </div>
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    {req.detail}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </DashboardShell>
  );
}
