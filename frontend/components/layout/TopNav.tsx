"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Award,
  Bell,
  CheckCheck,
  GraduationCap,
  LogOut,
  Menu,
  Moon,
  Sun,
} from "lucide-react";
import { apiGet, apiPatch, apiPost } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import { NotificationItem } from "@/types/api";
import { useAuth } from "@/components/providers/AuthProvider";
import { useTheme } from "@/components/providers/ThemeProvider";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface TopNavProps {
  onToggleSidebar?: () => void;
  showSidebarToggle?: boolean;
}

export function TopNav({
  onToggleSidebar,
  showSidebarToggle = false,
}: TopNavProps) {
  const router = useRouter();
  const { user, logout, getDefaultDashboardPath } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiGet<{
        notifications: NotificationItem[];
        unreadCount: number;
      }>("/api/notifications?limit=6");
      setNotifications(res.data.notifications);
      setUnreadCount(res.data.unreadCount);
    } catch {
      // ignore background fetch errors in navbar
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      void loadNotifications();
    } else {
      setNotifications([]);
      setUnreadCount(0);
    }
  }, [user, loadNotifications]);

  const handleMarkRead = async (id: string) => {
    try {
      await apiPatch(`/api/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // ignore
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiPost("/api/notifications/read-all");
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

  const handleLogout = async () => {
    await logout();
    router.push("/login");
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b bg-card/95 backdrop-blur">
      <div className="flex h-16 items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-3">
          {showSidebarToggle && onToggleSidebar && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onToggleSidebar}
              className="md:hidden"
              aria-label="Toggle navigation menu"
            >
              <Menu className="h-5 w-5" />
            </Button>
          )}

          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div className="flex flex-col">
              <span className="text-sm font-extrabold tracking-tight text-foreground">
                BootcampOS
              </span>
              <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                LMS & Operations
              </span>
            </div>
          </Link>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <Link href="/#programs" className="hidden md:inline-flex">
            <Button variant="ghost" size="sm" className="text-xs">
              Programs
            </Button>
          </Link>
          <Link href="/verify" className="hidden sm:inline-flex">
            <Button variant="ghost" size="sm" className="gap-1.5 text-xs">
              <Award className="h-3.5 w-3.5 text-primary" />
              <span>Verify Certificate</span>
            </Button>
          </Link>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4 text-muted-foreground" />
            )}
          </Button>

          {user ? (
            <>
              <div className="relative">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    const next = !notifOpen;
                    setNotifOpen(next);
                    if (next) void loadNotifications();
                  }}
                  aria-label="Notifications"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute right-1.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                </Button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 rounded-xl border bg-card p-3 shadow-xl z-50">
                    <div className="flex items-center justify-between border-b pb-2">
                      <span className="text-xs font-bold text-foreground">
                        Notifications ({unreadCount} unread)
                      </span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllRead}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                        >
                          <CheckCheck className="h-3 w-3" />
                          <span>Mark all read</span>
                        </button>
                      )}
                    </div>

                    <div className="mt-2 max-h-72 space-y-1.5 overflow-y-auto">
                      {notifications.length === 0 ? (
                        <p className="py-6 text-center text-xs text-muted-foreground">
                          No notifications yet.
                        </p>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              if (!n.isRead) void handleMarkRead(n.id);
                              setNotifOpen(false);
                              if (n.linkUrl) router.push(n.linkUrl);
                            }}
                            className={`w-full rounded-lg p-2.5 text-left text-xs transition-colors ${
                              n.isRead
                                ? "bg-transparent hover:bg-muted/50"
                                : "bg-primary/5 hover:bg-primary/10"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-foreground line-clamp-1">
                                {n.title}
                              </span>
                              {!n.isRead && (
                                <span className="h-2 w-2 shrink-0 rounded-full bg-primary" />
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] text-muted-foreground line-clamp-2">
                              {n.message}
                            </p>
                            <span className="mt-1 block text-[10px] text-muted-foreground">
                              {formatDateTime(n.createdAt)}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="hidden sm:flex items-center gap-2 border-l pl-3">
                <Link
                  href={getDefaultDashboardPath(user)}
                  className="flex flex-col text-right hover:opacity-80"
                >
                  <span className="text-xs font-semibold leading-none text-foreground">
                    {user.name}
                  </span>
                  <Badge variant="secondary" className="mt-1 self-end text-[10px]">
                    {user.roles[0]?.replace("_", " ") || "USER"}
                  </Badge>
                </Link>
              </div>

              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={handleLogout}
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut className="h-4 w-4 text-muted-foreground hover:text-destructive" />
              </Button>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <Link href="/login">
                <Button variant="outline" size="sm" className="text-xs">
                  Sign In
                </Button>
              </Link>
              <Link href="/register" className="hidden sm:inline-flex">
                <Button size="sm" className="text-xs">
                  Register
                </Button>
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
