"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, MailCheck } from "lucide-react";
import { apiPost, ApiClientError } from "@/lib/api";
import { AuthUser } from "@/types/api";
import { AuthCardShell } from "@/components/auth/AuthCardShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ErrorBanner, LoadingSpinner } from "@/components/ui/states";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const initialToken = searchParams.get("token") || "";

  const [token, setToken] = useState(initialToken);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verifiedUser, setVerifiedUser] = useState<AuthUser | null>(null);

  const verifyToken = useCallback(async (rawToken: string) => {
    const cleaned = rawToken.trim();
    if (cleaned.length < 10) {
      setError("Please enter a valid email verification token.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await apiPost<{ user: AuthUser }>("/api/auth/verify-email", {
        token: cleaned,
      });
      setVerifiedUser(res.data.user);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError("Verification failed. Please check your token and try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }, []);

  useEffect(() => {
    if (initialToken && initialToken.trim().length >= 10) {
      void verifyToken(initialToken);
    }
  }, [initialToken, verifyToken]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void verifyToken(token);
  };

  return (
    <AuthCardShell
      title="Email Verification"
      description="Confirm your BootcampOS email address to activate full account status"
      footer={
        <Link href="/login" className="font-semibold text-primary hover:underline">
          Back to Sign In
        </Link>
      }
    >
      {verifiedUser ? (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <p className="text-sm text-muted-foreground">
            <span className="font-semibold text-foreground">{verifiedUser.email}</span>{" "}
            has been verified successfully.
          </p>
          <Link href="/login" className="block">
            <Button className="w-full">Continue to Sign In</Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <ErrorBanner message={error} />}

          <div className="space-y-1.5">
            <label
              htmlFor="verify-token"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Verification Token
            </label>
            <Input
              id="verify-token"
              required
              placeholder="Paste your email verification token"
              value={token}
              onChange={(e) => setToken(e.target.value)}
            />
          </div>

          <Button type="submit" disabled={submitting} className="w-full gap-2">
            <MailCheck className="h-4 w-4" />
            <span>{submitting ? "Verifying..." : "Verify Email"}</span>
          </Button>
        </form>
      )}
    </AuthCardShell>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<LoadingSpinner label="Checking verification token..." />}>
      <VerifyEmailContent />
    </Suspense>
  );
}
