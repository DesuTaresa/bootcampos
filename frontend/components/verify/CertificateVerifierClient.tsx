"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Award,
  Calendar,
  Check,
  Copy,
  GraduationCap,
  Search,
  ShieldAlert,
  ShieldCheck,
  User,
} from "lucide-react";
import { apiGet, ApiClientError } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import { CertificateVerificationResult } from "@/types/api";
import { TopNav } from "@/components/layout/TopNav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ErrorBanner, LoadingSpinner } from "@/components/ui/states";

interface CertificateVerifierClientProps {
  initialCode?: string;
}

export function CertificateVerifierClient({
  initialCode = "",
}: CertificateVerifierClientProps) {
  const router = useRouter();
  const [codeInput, setCodeInput] = useState(initialCode);
  const [loading, setLoading] = useState(Boolean(initialCode));
  const [error, setError] = useState<string | null>(null);
  const [certificate, setCertificate] =
    useState<CertificateVerificationResult | null>(null);
  const [copied, setCopied] = useState(false);

  const verifyCode = useCallback(async (rawCode: string) => {
    const normalized = rawCode.trim().toUpperCase();
    if (!normalized) return;

    setLoading(true);
    setError(null);
    setCertificate(null);
    try {
      const res = await apiGet<{ certificate: CertificateVerificationResult }>(
        `/api/verify/${encodeURIComponent(normalized)}`
      );
      setCertificate(res.data.certificate);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError("Unable to verify certificate code right now.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setCodeInput(initialCode);
    if (initialCode.trim()) {
      void verifyCode(initialCode);
    } else {
      setCertificate(null);
      setError(null);
      setLoading(false);
    }
  }, [initialCode, verifyCode]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = codeInput.trim().toUpperCase();
    if (!cleaned) {
      setError("Please enter a certificate verification code.");
      return;
    }

    if (cleaned !== initialCode.trim().toUpperCase()) {
      router.push(`/verify/${encodeURIComponent(cleaned)}`);
    } else {
      void verifyCode(cleaned);
    }
  };

  const handleCopyDigest = async () => {
    if (!certificate) return;
    try {
      await navigator.clipboard.writeText(certificate.verificationHash);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-b from-primary/5 via-background to-background">
      <TopNav />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-12 sm:px-6">
        <div className="space-y-3 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Award className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-4xl">
            Certificate Verification Portal
          </h1>
          <p className="mx-auto max-w-xl text-sm text-muted-foreground">
            Verify the authenticity and completion status of any BootcampOS
            graduate credential using its unique certificate code.
          </p>
        </div>

        {/* Lookup Form */}
        <Card className="mt-8 shadow-sm">
          <CardContent className="pt-6">
            <form
              onSubmit={handleSearch}
              className="flex flex-col gap-3 sm:flex-row"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="Enter certificate code (e.g. BCOS-2026-ABCD1234)"
                  className="pl-9 font-mono uppercase"
                  aria-label="Certificate code"
                />
              </div>
              <Button type="submit" disabled={loading} className="sm:w-40">
                {loading ? "Verifying..." : "Verify Code"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Results */}
        <div className="mt-8 space-y-6">
          {loading && <LoadingSpinner label="Verifying cryptographic signature..." />}

          {!loading && error && (
            <div className="space-y-4">
              <ErrorBanner
                message={error}
                onRetry={
                  codeInput.trim()
                    ? () => void verifyCode(codeInput)
                    : undefined
                }
              />
              <Card className="border-dashed">
                <CardContent className="flex items-start gap-3 py-5 text-xs text-muted-foreground">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                  <div>
                    <p className="font-semibold text-foreground">
                      Double-check the certificate code
                    </p>
                    <p className="mt-1">
                      Verification codes are printed near the bottom of every
                      official BootcampOS PDF certificate. Ensure there are no
                      extra spaces or missing characters.
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {!loading && certificate && (
            <Card
              className={
                certificate.isValid
                  ? "border-emerald-500/40 shadow-md"
                  : "border-destructive/40 shadow-md"
              }
            >
              <CardHeader
                className={
                  certificate.isValid
                    ? "border-b bg-emerald-500/5"
                    : "border-b bg-destructive/5"
                }
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    {certificate.isValid ? (
                      <ShieldCheck className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <ShieldAlert className="h-6 w-6 text-destructive" />
                    )}
                    <div>
                      <CardTitle className="text-lg">
                        {certificate.isValid
                          ? "Verified Authentic Credential"
                          : "Verification Digest Mismatch"}
                      </CardTitle>
                      <CardDescription className="text-xs">
                        {certificate.isValid
                          ? "SHA-256 HMAC digest matches official BootcampOS records."
                          : "This record failed integrity validation."}
                      </CardDescription>
                    </div>
                  </div>

                  <Badge variant={certificate.isValid ? "success" : "destructive"}>
                    {certificate.isValid ? "VALID" : "INVALID"}
                  </Badge>
                </div>
              </CardHeader>

              <CardContent className="space-y-6 pt-6">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border bg-muted/30 p-4">
                    <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      <User className="h-3.5 w-3.5 text-primary" />
                      <span>Graduate Name</span>
                    </p>
                    <p className="mt-1.5 text-lg font-bold text-foreground">
                      {certificate.studentName}
                    </p>
                  </div>

                  <div className="rounded-xl border bg-muted/30 p-4">
                    <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      <GraduationCap className="h-3.5 w-3.5 text-primary" />
                      <span>Program Completed</span>
                    </p>
                    <p className="mt-1.5 text-lg font-bold text-foreground">
                      {certificate.bootcampTitle}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {certificate.durationWeeks}-week intensive curriculum
                    </p>
                  </div>

                  <div className="rounded-xl border bg-muted/30 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Cohort Batch
                    </p>
                    <p className="mt-1.5 font-semibold text-foreground">
                      {certificate.batchName}
                    </p>
                    <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                      {certificate.batchCode}
                    </p>
                  </div>

                  <div className="rounded-xl border bg-muted/30 p-4">
                    <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      <Calendar className="h-3.5 w-3.5 text-primary" />
                      <span>Issued Date</span>
                    </p>
                    <p className="mt-1.5 font-semibold text-foreground">
                      {formatDate(certificate.issuedAt)}
                    </p>
                    <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                      Code: {certificate.certificateCode}
                    </p>
                  </div>
                </div>

                {/* Digest */}
                <div className="rounded-xl border bg-muted/40 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      SHA-256 Verification Digest
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyDigest()}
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
                          <span>Copy Hash</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="mt-2 break-all font-mono text-xs text-foreground">
                    {certificate.verificationHash}
                  </p>
                </div>

                {/* Earned Badges */}
                {certificate.earnedBadges.length > 0 && (
                  <div className="space-y-2.5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Distinctions & Earned Badges
                    </p>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {certificate.earnedBadges.map((badge) => (
                        <div
                          key={badge.code}
                          className="flex items-start gap-2.5 rounded-lg border bg-card p-3"
                        >
                          <Award className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                          <div>
                            <p className="text-xs font-bold text-foreground">
                              {badge.name}
                            </p>
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              {badge.description}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {!loading && !certificate && !error && (
            <Card className="border-dashed">
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                Enter a certificate code above to inspect graduation details,
                earned badges, and its SHA-256 verification signature.
                <div className="mt-4">
                  <Link
                    href="/#programs"
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    Explore BootcampOS Programs →
                  </Link>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </main>
    </div>
  );
}
