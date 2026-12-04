"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  Award,
  BookOpen,
  CalendarCheck,
  FileCode,
  FileSpreadsheet,
  FolderKanban,
  GraduationCap,
  LayoutDashboard,
  Megaphone,
  Receipt,
  Trophy,
  UserCheck,
  Users,
  Video,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { RoleType } from "@/types/api";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ADMIN_NAV: NavItem[] = [
  { label: "Overview", href: "/admin", icon: LayoutDashboard },
  { label: "Users & Roles", href: "/admin/users", icon: Users },
  { label: "Bootcamps & Batches", href: "/admin/bootcamps", icon: GraduationCap },
  { label: "Attendance Matrix", href: "/admin/attendance", icon: CalendarCheck },
  { label: "Trainer Performance", href: "/admin/trainers", icon: UserCheck },
  { label: "Early Warning (EWS)", href: "/admin/ews", icon: AlertTriangle },
  { label: "Announcements", href: "/admin/announcements", icon: Megaphone },
  { label: "Tuition & Billing", href: "/admin/finances", icon: Receipt },
  { label: "Reports & Exports", href: "/admin/reports", icon: FileSpreadsheet },
];

const TRAINER_NAV: NavItem[] = [
  { label: "Trainer Studio", href: "/trainer", icon: LayoutDashboard },
  { label: "Curriculum & Lessons", href: "/trainer/curriculum", icon: BookOpen },
  { label: "Live Classes", href: "/trainer/classes", icon: Video },
  { label: "Attendance Studio", href: "/trainer/attendance", icon: CalendarCheck },
  { label: "Grading & Reviews", href: "/trainer/submissions", icon: FileCode },
  { label: "Student Risk (EWS)", href: "/trainer/ews", icon: AlertTriangle },
  { label: "Announcements", href: "/trainer/announcements", icon: Megaphone },
];

const STUDENT_NAV: NavItem[] = [
  { label: "Learning Hub", href: "/student", icon: LayoutDashboard },
  { label: "Courses & Lessons", href: "/student/courses", icon: BookOpen },
  { label: "Live Classes", href: "/student/classes", icon: Video },
  { label: "Assignments & Quizzes", href: "/student/assessments", icon: FileCode },
  { label: "Projects & Milestones", href: "/student/projects", icon: FolderKanban },
  { label: "Leaderboard & XP", href: "/student/leaderboard", icon: Trophy },
  { label: "Certificates", href: "/student/certificates", icon: Award },
  { label: "Tuition & Invoices", href: "/student/invoices", icon: Receipt },
];

export function getNavForRoles(roles: RoleType[]): {
  title: string;
  items: NavItem[];
} {
  if (roles.includes("SUPER_ADMIN") || roles.includes("ADMIN")) {
    return { title: "Admin Operations", items: ADMIN_NAV };
  }
  if (roles.includes("TRAINER")) {
    return { title: "Trainer Studio", items: TRAINER_NAV };
  }
  return { title: "Student Portal", items: STUDENT_NAV };
}

interface SidebarProps {
  roles: RoleType[];
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ roles, mobileOpen, onCloseMobile }: SidebarProps) {
  const pathname = usePathname();
  const { title, items } = getNavForRoles(roles);

  const navContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        <p className="mb-2 px-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
          {title}
        </p>
        <nav className="space-y-1">
          {items.map((item) => {
            const Icon = item.icon;
            const isRoot =
              item.href === "/admin" ||
              item.href === "/trainer" ||
              item.href === "/student";
            const isActive = isRoot
              ? pathname === item.href
              : pathname === item.href || pathname.startsWith(`${item.href}/`);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onCloseMobile}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="rounded-xl border bg-muted/40 p-3 text-xs">
        <p className="font-semibold text-foreground">BootcampOS</p>
        <p className="mt-0.5 text-[11px] text-muted-foreground">
          Role-Based Learning Portal
        </p>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden md:block w-64 shrink-0 border-r bg-card/50 sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto">
        {navContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 flex w-72 max-w-[80vw] flex-col border-r bg-card shadow-xl">
            <div className="flex h-16 items-center justify-between border-b px-4">
              <span className="font-bold text-sm text-foreground">Navigation</span>
              <button
                type="button"
                onClick={onCloseMobile}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-accent"
                aria-label="Close navigation menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{navContent}</div>
          </aside>
        </div>
      )}
    </>
  );
}
