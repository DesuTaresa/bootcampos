"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, LogIn } from "lucide-react";
import { apiPost, ApiClientError } from "@/lib/api";
import { AuthUser } from "@/types/api";
import {
  getDashboardPathForRoles,
  useAuth,
} from "@/components/providers/AuthProvider";
import { AuthCardShell } from "@/components/auth/AuthCardShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ErrorBanner, LoadingSpinner } from "@/components/ui/states";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, refreshUser } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      const next = searchParams.get("redirect");
      if (next && next.startsWith("/") && !next.startsWith("//")) {
        router.replace(next);
      } else {
        router.replace(getDashboardPathForRoles(user.roles));
      }
    }
  }, [user, router, searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await apiPost<{ user: AuthUser; token: string }>(
        "/api/auth/login",
        { email: email.trim(), password }
      );
      await refreshUser();

      const next = searchParams.get("redirect");
      if (next && next.startsWith("/") && !next.startsWith("//")) {
        router.push(next);
      } else {
        router.push(getDashboardPathForRoles(res.data.user.roles));
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError("Unable to sign in right now. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCardShell
      title="Welcome back"
      description="Sign in to access your BootcampOS learning workspace"
      footer={
        <span>
          New student?{" "}
          <Link href="/register" className="font-semibold text-primary hover:underline">
            Create an account
          </Link>{" "}
          or{" "}
          <Link href="/#apply" className="font-semibold text-primary hover:underline">
            submit an application
          </Link>
        </span>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <ErrorBanner message={error} />}

        <div className="space-y-1.5">
          <label
            htmlFor="login-email"
            className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
          >
            Email Address
          </label>
          <Input
            id="login-email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@bootcampos.dev"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="login-password"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Password
            </label>
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-primary hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <Input
              id="login-password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              placeholder="••••••••"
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
        </div>

        <Button type="submit" disabled={submitting} className="w-full gap-2">
          <LogIn className="h-4 w-4" />
          <span>{submitting ? "Signing In..." : "Sign In"}</span>
        </Button>
      </form>
    </AuthCardShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoadingSpinner label="Loading sign-in..." />}>
      <LoginFormContent />
    </Suspense>
  );
}
