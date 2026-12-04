"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Eye, EyeOff, UserPlus } from "lucide-react";
import { apiPost, ApiClientError } from "@/lib/api";
import { AuthUser } from "@/types/api";
import { AuthCardShell } from "@/components/auth/AuthCardShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ErrorBanner } from "@/components/ui/states";

interface RegisterResponse {
  user: AuthUser;
  verificationToken?: string;
}

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [registered, setRegistered] = useState<RegisterResponse | null>(null);

  const passwordRules = [
    { label: "At least 8 characters", ok: password.length >= 8 },
    { label: "One uppercase letter", ok: /[A-Z]/.test(password) },
    { label: "One lowercase letter", ok: /[a-z]/.test(password) },
    { label: "One number", ok: /[0-9]/.test(password) },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError("Full name must be at least 2 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (passwordRules.some((r) => !r.ok)) {
      setError("Password must meet all security requirements listed below.");
      return;
    }
    if (phone.trim() && phone.trim().length < 6) {
      setError("Phone number must be at least 6 characters if provided.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiPost<RegisterResponse>("/api/auth/register", {
        name: name.trim(),
        email: email.trim(),
        password,
        ...(phone.trim() ? { phone: phone.trim() } : {}),
      });
      setRegistered(res.data);
    } catch (err) {
      if (err instanceof ApiClientError) {
        const detailMsg = err.details?.map((d) => d.message).join(" ");
        setError(detailMsg || err.message);
      } else {
        setError("Registration failed. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (registered) {
    return (
      <AuthCardShell
        title="Verify your email"
        description="Your student account has been created."
      >
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-6 w-6" />
          </div>

          <p className="text-sm text-muted-foreground">
            Welcome, <span className="font-semibold text-foreground">{registered.user.name}</span>!{" "}
            We issued an email verification token for{" "}
            <span className="font-semibold text-foreground">{registered.user.email}</span>.
          </p>

          {registered.verificationToken && (
            <div className="rounded-lg border bg-muted/50 p-3 text-left text-xs">
              <p className="font-semibold text-foreground">
                Development Verification Token
              </p>
              <p className="mt-1 break-all font-mono text-[11px] text-muted-foreground">
                {registered.verificationToken}
              </p>
              <Link
                href={`/verify-email?token=${encodeURIComponent(registered.verificationToken)}`}
                className="mt-2 inline-block font-semibold text-primary hover:underline"
              >
                Verify Email Now →
              </Link>
            </div>
          )}

          <div className="flex flex-col gap-2 pt-2">
            <Link href="/verify-email">
              <Button className="w-full">Open Email Verification</Button>
            </Link>
            <Link href="/login">
              <Button variant="outline" className="w-full">
                Proceed to Sign In
              </Button>
            </Link>
          </div>
        </div>
      </AuthCardShell>
    );
  }

  return (
    <AuthCardShell
      title="Create Student Account"
      description="Register for BootcampOS to manage your courses and cohorts"
      footer={
        <span>
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-primary hover:underline">
            Sign in
          </Link>
        </span>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <ErrorBanner message={error} />}

        <div className="space-y-1.5">
          <label
            htmlFor="reg-name"
            className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
          >
            Full Name *
          </label>
          <Input
            id="reg-name"
            required
            autoComplete="name"
            placeholder="Grace Hopper"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="reg-email"
            className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
          >
            Email Address *
          </label>
          <Input
            id="reg-email"
            type="email"
            required
            autoComplete="email"
            placeholder="grace@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="reg-phone"
            className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
          >
            Phone (Optional)
          </label>
          <Input
            id="reg-phone"
            type="tel"
            autoComplete="tel"
            placeholder="+1 (555) 123-4567"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="reg-password"
            className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
          >
            Password *
          </label>
          <div className="relative">
            <Input
              id="reg-password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="new-password"
              placeholder="Create a strong password"
              className="pr-10"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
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
            htmlFor="reg-confirm"
            className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
          >
            Confirm Password *
          </label>
          <Input
            id="reg-confirm"
            type={showPassword ? "text" : "password"}
            required
            autoComplete="new-password"
            placeholder="Repeat your password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
        </div>

        <Button type="submit" disabled={submitting} className="w-full gap-2">
          <UserPlus className="h-4 w-4" />
          <span>{submitting ? "Creating Account..." : "Create Account"}</span>
        </Button>
      </form>
    </AuthCardShell>
  );
}
