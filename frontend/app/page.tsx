"use client";

import React from "react";
import Link from "next/link";
import { Award, BookOpen, ShieldCheck, Users } from "lucide-react";
import { TopNav } from "@/components/layout/TopNav";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <TopNav />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 py-12 sm:px-6">
        <div className="space-y-6">
          <Badge variant="outline" className="w-fit">
            Step 12 — Design System, API Client & App Shell Ready
          </Badge>
          <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-5xl">
            BootcampOS Learning & Management Platform
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">
            Core UI primitives, dark/light theme support, typed REST client,
            authentication context, and role-aware navigation shell are in place.
          </p>

          <div className="flex flex-wrap gap-3">
            <Link href="/login">
              <Button>Sign In</Button>
            </Link>
            <Link href="/verify">
              <Button variant="outline">Verify Certificate</Button>
            </Link>
          </div>

          <div className="grid gap-4 pt-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <BookOpen className="h-5 w-5 text-primary" />
                <CardTitle className="text-sm pt-2">Student LMS</CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-xs">
                  Courses, live classes, projects, quizzes, leaderboard, and certificates.
                </CardDescription>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <Users className="h-5 w-5 text-primary" />
                <CardTitle className="text-sm pt-2">Trainer Studio</CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-xs">
                  Lessons, live scheduling, attendance studio, and rubric grading.
                </CardDescription>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <ShieldCheck className="h-5 w-5 text-primary" />
                <CardTitle className="text-sm pt-2">Admin Ops</CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-xs">
                  Users, cohorts, trainer metrics, EWS alerts, finances, and reports.
                </CardDescription>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <Award className="h-5 w-5 text-primary" />
                <CardTitle className="text-sm pt-2">Public Verify</CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-xs">
                  Instant SHA-256 certificate verification for graduates and employers.
                </CardDescription>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
