"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CheckCircle2, KeyRound } from "lucide-react";
import { apiPost, ApiClientError } from "@/lib/api";
import { AuthCardShell } from "@/components/auth/AuthCardShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ErrorBanner } from "@/components/ui/states";

interface ForgotPasswordResult {
  sent: boolean;
  resetToken?: string;
}

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ForgotPasswordResult | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await apiPost<ForgotPasswordResult>(
        "/api/auth/forgot-password",
        { email: email.trim() }
      );
      setResult(res.data);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError("Unable to process password reset request.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCardShell
      title="Forgot Password"
      description="Enter your account email to receive password reset instructions"
      footer={
        <span>
          Remembered your password?{" "}
          <Link href="/login" className="font-semibold text-primary hover:underline">
            Sign in
          </Link>
        </span>
      }
    >
      {result ? (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <p className="text-sm text-muted-foreground">
            If an active account matches{" "}
            <span className="font-semibold text-foreground">{email}</span>,
            password reset instructions have been issued (valid for 30 minutes).
          </p>

          {result.resetToken && (
            <div className="rounded-lg border bg-muted/50 p-3 text-left text-xs">
              <p className="font-semibold text-foreground">
                Development Reset Token
              </p>
              <p className="mt-1 break-all font-mono text-[11px] text-muted-foreground">
                {result.resetToken}
              </p>
              <Link
                href={`/reset-password?token=${encodeURIComponent(result.resetToken)}`}
                className="mt-2 inline-block font-semibold text-primary hover:underline"
              >
                Open Reset Password Page →
              </Link>
            </div>
          )}

          <Link href="/reset-password" className="block">
            <Button variant="outline" className="w-full">
              Enter Reset Token
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <ErrorBanner message={error} />}

          <div className="space-y-1.5">
            <label
              htmlFor="forgot-email"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Account Email
            </label>
            <Input
              id="forgot-email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@bootcampos.dev"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <Button type="submit" disabled={submitting} className="w-full gap-2">
            <KeyRound className="h-4 w-4" />
            <span>
              {submitting ? "Sending Request..." : "Request Reset Token"}
            </span>
          </Button>
        </form>
      )}
    </AuthCardShell>
  );
}
