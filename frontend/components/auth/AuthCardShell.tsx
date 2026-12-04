"use client";

import React from "react";
import Link from "next/link";
import { GraduationCap } from "lucide-react";
import { TopNav } from "@/components/layout/TopNav";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface AuthCardShellProps {
  title: string;
  description: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function AuthCardShell({
  title,
  description,
  children,
  footer,
}: AuthCardShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-b from-primary/5 via-background to-background">
      <TopNav />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-12">
        <div className="mb-6 flex flex-col items-center text-center">
          <Link
            href="/"
            className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm"
          >
            <GraduationCap className="h-6 w-6" />
          </Link>
        </div>

        <Card className="shadow-md">
          <CardHeader className="space-y-1 text-center">
            <CardTitle className="text-2xl font-bold">{title}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </CardHeader>
          <CardContent>{children}</CardContent>
        </Card>

        {footer && (
          <div className="mt-5 text-center text-xs text-muted-foreground">
            {footer}
          </div>
        )}
      </main>
    </div>
  );
}
