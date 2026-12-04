"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Eye, EyeOff, LockKeyhole } from "lucide-react";
import { apiPost, ApiClientError } from "@/lib/api";
import { AuthCardShell } from "@/components/auth/AuthCardShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ErrorBanner, LoadingSpinner } from "@/components/ui/states";

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const [token, setToken] = useState(searchParams.get("token") || "");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const passwordRules = [
    { label: "At least 8 characters", ok: newPassword.length >= 8 },
    { label: "One uppercase letter", ok: /[A-Z]/.test(newPassword) },
    { label: "One lowercase letter", ok: /[a-z]/.test(newPassword) },
    { label: "One number", ok: /[0-9]/.test(newPassword) },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (token.trim().length < 10) {
      setError("Please enter a valid password reset token.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (passwordRules.some((r) => !r.ok)) {
      setError("New password must meet all security requirements.");
      return;
    }

    setSubmitting(true);
    try {
      await apiPost("/api/auth/reset-password", {
        token: token.trim(),
        newPassword,
      });
      setDone(true);
    } catch (err) {
      if (err instanceof ApiClientError) {
        const detailMsg = err.details?.map((d) => d.message).join(" ");
        setError(detailMsg || err.message);
      } else {
        setError("Failed to reset password. Please check your reset token.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCardShell
      title="Reset Password"
      description="Set a new password for your BootcampOS account"
      footer={
        <Link href="/login" className="font-semibold text-primary hover:underline">
          Back to Sign In
        </Link>
      }
    >
      {done ? (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <p className="text-sm text-muted-foreground">
            Your password has been updated successfully. You can now sign in.
          </p>
          <Link href="/login" className="block">
            <Button className="w-full">Sign In with New Password</Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <ErrorBanner message={error} />}

          <div className="space-y-1.5">
            <label
              htmlFor="reset-token"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Reset Token
            </label>
            <Input
              id="reset-token"
              required
              placeholder="Paste your password reset token"
              value={token}
              onChange={(e) => setToken(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="reset-password"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              New Password
            </label>
            <div className="relative">
              <Input
                id="reset-password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="new-password"
                placeholder="Create a strong password"
                className="pr-10"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            <ul className="grid grid-cols-2 gap-1 pt-1 text-[11px]">
              {passwordRules.map((rule) => (
                <li
                  key={rule.label}
                  className={
                    rule.ok
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-muted-foreground"
                  }
                >
                  {rule.ok ? "✓" : "•"} {rule.label}
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="reset-confirm"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Confirm New Password
            </label>
            <Input
              id="reset-confirm"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="new-password"
              placeholder="Repeat your new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>

          <Button type="submit" disabled={submitting} className="w-full gap-2">
            <LockKeyhole className="h-4 w-4" />
            <span>{submitting ? "Updating Password..." : "Reset Password"}</span>
          </Button>
        </form>
      )}
    </AuthCardShell>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<LoadingSpinner label="Loading reset form..." />}>
      <ResetPasswordContent />
    </Suspense>
  );
}
