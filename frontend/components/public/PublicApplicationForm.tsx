"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Send } from "lucide-react";
import { apiPost, ApiClientError } from "@/lib/api";
import { GuestApplication, PublicBootcampSummary } from "@/types/api";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ErrorBanner } from "@/components/ui/states";

interface PublicApplicationFormProps {
  bootcamps?: PublicBootcampSummary[];
  defaultBootcampId?: string;
  lockBootcampSelection?: boolean;
  title?: string;
  description?: string;
}

export function PublicApplicationForm({
  bootcamps = [],
  defaultBootcampId = "",
  lockBootcampSelection = false,
  title = "Apply or Request Admissions Info",
  description = "Submit your application or program question. Our admissions team reviews every inquiry within one business day.",
}: PublicApplicationFormProps) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [bootcampId, setBootcampId] = useState(defaultBootcampId);
  const [motivation, setMotivation] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedApp, setSubmittedApp] = useState<GuestApplication | null>(null);

  useEffect(() => {
    if (defaultBootcampId) {
      setBootcampId(defaultBootcampId);
    }
  }, [defaultBootcampId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (fullName.trim().length < 2) {
      setError("Please enter your full name (at least 2 characters).");
      return;
    }
    if (motivation.trim().length < 10) {
      setError("Please share at least 10 characters about your goals or question.");
      return;
    }
    if (phone.trim() && phone.trim().length < 6) {
      setError("Phone number must be at least 6 characters if provided.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        fullName: fullName.trim(),
        email: email.trim(),
        ...(phone.trim() ? { phone: phone.trim() } : {}),
        ...(bootcampId ? { bootcampId } : {}),
        motivation: motivation.trim(),
      };

      const res = await apiPost<{ application: GuestApplication }>(
        "/api/public/applications",
        payload
      );
      setSubmittedApp(res.data.application);
      setFullName("");
      setEmail("");
      setPhone("");
      setMotivation("");
    } catch (err) {
      if (err instanceof ApiClientError) {
        const detailMsg = err.details?.map((d) => d.message).join(" ");
        setError(detailMsg || err.message);
      } else {
        setError("Failed to submit your application. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedApp) {
    return (
      <Card className="border-emerald-500/30 bg-emerald-500/5">
        <CardContent className="flex flex-col items-center py-10 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-lg font-bold text-foreground">
            Application Received
          </h3>
          <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
            Thank you, <span className="font-semibold text-foreground">{submittedApp.fullName}</span>.
            Your submission is currently{" "}
            <span className="font-semibold text-foreground">{submittedApp.status}</span>{" "}
            and our admissions team will follow up at{" "}
            <span className="font-semibold text-foreground">{submittedApp.email}</span>.
          </p>
          <p className="mt-3 rounded-md bg-muted px-3 py-1 font-mono text-xs text-muted-foreground">
            Reference ID: {submittedApp.id}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-6"
            onClick={() => setSubmittedApp(null)}
          >
            Submit Another Inquiry
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <ErrorBanner message={error} />}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="apply-fullName"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Full Name *
              </label>
              <Input
                id="apply-fullName"
                required
                placeholder="Ada Lovelace"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="apply-email"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Email Address *
              </label>
              <Input
                id="apply-email"
                type="email"
                required
                placeholder="ada@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="apply-phone"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Phone (Optional)
              </label>
              <Input
                id="apply-phone"
                type="tel"
                placeholder="+1 (555) 234-5678"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>

            {!lockBootcampSelection && (
              <div className="space-y-1.5">
                <label
                  htmlFor="apply-bootcamp"
                  className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  Program of Interest
                </label>
                <Select
                  id="apply-bootcamp"
                  value={bootcampId}
                  onChange={(e) => setBootcampId(e.target.value)}
                >
                  <option value="">General Inquiry / Undecided</option>
                  {bootcamps.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title} ({b.durationWeeks} wks)
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="apply-motivation"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Learning Goals or Questions *
            </label>
            <Textarea
              id="apply-motivation"
              required
              rows={4}
              placeholder="Tell us about your current experience, target career track, or any questions about upcoming cohorts..."
              value={motivation}
              onChange={(e) => setMotivation(e.target.value)}
            />
          </div>

          <div className="flex items-center justify-between gap-4 pt-1">
            <p className="text-xs text-muted-foreground">
              Already accepted?{" "}
              <a href="/register" className="font-semibold text-primary hover:underline">
                Create a student account
              </a>
            </p>
            <Button type="submit" disabled={submitting} className="gap-2">
              <Send className="h-4 w-4" />
              <span>{submitting ? "Submitting..." : "Submit Application"}</span>
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
