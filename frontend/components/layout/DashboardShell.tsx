"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { RoleType } from "@/types/api";
import { useAuth } from "@/components/providers/AuthProvider";
import { TopNav } from "./TopNav";
import { Sidebar } from "./Sidebar";
import { LoadingSpinner } from "@/components/ui/states";
import { Button } from "@/components/ui/button";

interface DashboardShellProps {
  allowedRoles: RoleType[];
  children: React.ReactNode;
}

export function DashboardShell({
  allowedRoles,
  children,
}: DashboardShellProps) {
  const router = useRouter();
  const { user, isLoading, hasRole, getDefaultDashboardPath } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace("/login");
    }
  }, [isLoading, user, router]);

  if (isLoading || !user) {
    return (
      <div className="flex min-h-screen flex-col">
        <TopNav />
        <div className="flex flex-1 items-center justify-center">
          <LoadingSpinner label="Verifying session..." />
        </div>
      </div>
    );
  }

  if (!hasRole(...allowedRoles)) {
    return (
      <div className="flex min-h-screen flex-col">
        <TopNav />
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="max-w-md rounded-xl border bg-card p-6 text-center shadow-sm">
            <ShieldAlert className="mx-auto h-10 w-10 text-destructive" />
            <h2 className="mt-3 text-lg font-bold text-foreground">
              Access Restricted
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Your account role does not have permission to view this portal.
            </p>
            <div className="mt-4">
              <Link href={getDefaultDashboardPath(user)}>
                <Button size="sm">Go to My Dashboard</Button>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <TopNav
        showSidebarToggle
        onToggleSidebar={() => setMobileOpen((prev) => !prev)}
      />
      <div className="flex flex-1">
        <Sidebar
          roles={user.roles}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
        />
        <main className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl space-y-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
