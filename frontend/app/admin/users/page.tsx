"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ClipboardList,
  Plus,
  Search,
  Shield,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  UserX,
} from "lucide-react";
import {
  apiGet,
  apiPatch,
  apiPost,
  apiPut,
  ApiClientError,
} from "@/lib/api";
import { useAuth } from "@/components/providers/AuthProvider";
import { formatDate, getStatusBadgeVariant } from "@/lib/utils";
import {
  ApplicationStatus,
  AuthUser,
  GuestApplicationDetail,
  RoleType,
} from "@/types/api";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  EmptyState,
  ErrorBanner,
  LoadingCardSkeleton,
} from "@/components/ui/states";

const STANDARD_ROLES: RoleType[] = ["STUDENT", "TRAINER", "GUEST"];
const ALL_ROLES: RoleType[] = [
  "SUPER_ADMIN",
  "ADMIN",
  "TRAINER",
  "STUDENT",
  "GUEST",
];

type ActiveTab = "users" | "applications";

export default function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const isSuperAdmin = Boolean(currentUser?.roles.includes("SUPER_ADMIN"));
  const assignableRoles = isSuperAdmin ? ALL_ROLES : STANDARD_ROLES;

  const [activeTab, setActiveTab] = useState<ActiveTab>("users");

  // Users state
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [activeFilter, setActiveFilter] = useState("");
  const [usersLoading, setUsersLoading] = useState(true);

  // Applications state
  const [applications, setApplications] = useState<GuestApplicationDetail[]>(
    []
  );
  const [appStatusFilter, setAppStatusFilter] = useState("");
  const [appsLoading, setAppsLoading] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create User modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newRoles, setNewRoles] = useState<RoleType[]>(["STUDENT"]);
  const [creating, setCreating] = useState(false);

  // Assign Roles modal
  const [roleModalUser, setRoleModalUser] = useState<AuthUser | null>(null);
  const [editRoles, setEditRoles] = useState<RoleType[]>([]);
  const [savingRoles, setSavingRoles] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setUsersLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: "50" });
      if (appliedSearch.trim()) params.set("search", appliedSearch.trim());
      if (roleFilter) params.set("role", roleFilter);
      if (activeFilter) params.set("isActive", activeFilter);

      const res = await apiGet<{ users: AuthUser[] }>(
        `/api/users?${params.toString()}`
      );
      setUsers(res.data.users);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Unable to load users."
      );
    } finally {
      setUsersLoading(false);
    }
  }, [appliedSearch, roleFilter, activeFilter]);

  const loadApplications = useCallback(async () => {
    setAppsLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: "50" });
      if (appStatusFilter) params.set("status", appStatusFilter);
      const res = await apiGet<{ applications: GuestApplicationDetail[] }>(
        `/api/applications?${params.toString()}`
      );
      setApplications(res.data.applications);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load guest applications."
      );
    } finally {
      setAppsLoading(false);
    }
  }, [appStatusFilter]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    if (activeTab === "applications") {
      void loadApplications();
    }
  }, [activeTab, loadApplications]);

  const toggleNewRole = (role: RoleType) => {
    setNewRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
    );
  };

  const toggleEditRole = (role: RoleType) => {
    setEditRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
    );
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    if (newRoles.length === 0) {
      setModalError("Select at least one role.");
      return;
    }

    setCreating(true);
    try {
      const res = await apiPost<{ user: AuthUser }>("/api/users", {
        name: newName.trim(),
        email: newEmail.trim(),
        password: newPassword,
        ...(newPhone.trim() ? { phone: newPhone.trim() } : {}),
        roles: newRoles,
      });
      setCreateOpen(false);
      setNewName("");
      setNewEmail("");
      setNewPassword("");
      setNewPhone("");
      setNewRoles(["STUDENT"]);
      setNotice(`Created user account for ${res.data.user.name}.`);
      await loadUsers();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setModalError(err.details?.map((d) => d.message).join(" ") || err.message);
      } else {
        setModalError("Failed to create user.");
      }
    } finally {
      setCreating(false);
    }
  };

  const handleToggleUserStatus = async (u: AuthUser) => {
    setError(null);
    setNotice(null);
    try {
      const res = await apiPatch<{ user: AuthUser }>(
        `/api/users/${u.id}/status`,
        { isActive: !u.isActive }
      );
      setNotice(
        `${res.data.user.name} account ${
          res.data.user.isActive ? "activated" : "deactivated"
        }.`
      );
      await loadUsers();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to update account status."
      );
    }
  };

  const handleSaveRoles = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleModalUser) return;
    setModalError(null);
    if (editRoles.length === 0) {
      setModalError("Select at least one role.");
      return;
    }

    setSavingRoles(true);
    try {
      const res = await apiPut<{ user: AuthUser }>(
        `/api/users/${roleModalUser.id}/roles`,
        { roles: editRoles }
      );
      setRoleModalUser(null);
      setNotice(`Updated roles for ${res.data.user.name}.`);
      await loadUsers();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setModalError(err.details?.map((d) => d.message).join(" ") || err.message);
      } else {
        setModalError("Failed to update user roles.");
      }
    } finally {
      setSavingRoles(false);
    }
  };

  const handleUpdateApplicationStatus = async (
    appId: string,
    status: ApplicationStatus
  ) => {
    setError(null);
    try {
      await apiPatch(`/api/applications/${appId}/status`, { status });
      setNotice(`Application marked ${status}.`);
      await loadApplications();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to update application status."
      );
    }
  };

  return (
    <DashboardShell allowedRoles={["ADMIN", "SUPER_ADMIN"]}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            Identity & Admissions Control
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Users, Roles & Applications
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            onClick={() => {
              setModalError(null);
              setCreateOpen(true);
            }}
            className="gap-1.5"
          >
            <UserPlus className="h-4 w-4" />
            <span>Create User</span>
          </Button>
          <Link href="/admin">
            <Button variant="outline" size="sm">
              Back to Overview
            </Button>
          </Link>
        </div>
      </div>

      {error && <ErrorBanner message={error} />}

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b pb-3">
        <Button
          type="button"
          size="sm"
          variant={activeTab === "users" ? "default" : "outline"}
          onClick={() => setActiveTab("users")}
          className="gap-1.5"
        >
          <Users className="h-4 w-4" />
          <span>Platform Users ({users.length})</span>
        </Button>
        <Button
          type="button"
          size="sm"
          variant={activeTab === "applications" ? "default" : "outline"}
          onClick={() => setActiveTab("applications")}
          className="gap-1.5"
        >
          <ClipboardList className="h-4 w-4" />
          <span>Admissions Applications</span>
        </Button>
      </div>

      {activeTab === "users" && (
        <div className="space-y-5">
          <Card>
            <CardContent className="flex flex-wrap items-end gap-4 py-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setAppliedSearch(searchInput);
                }}
                className="flex flex-1 min-w-[220px] gap-2"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search name or email..."
                    className="pl-9"
                  />
                </div>
                <Button type="submit" variant="secondary">
                  Filter
                </Button>
              </form>

              <Select
                aria-label="Filter by role"
                className="w-40"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
              >
                <option value="">All Roles</option>
                {ALL_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </Select>

              <Select
                aria-label="Filter by account status"
                className="w-40"
                value={activeFilter}
                onChange={(e) => setActiveFilter(e.target.value)}
              >
                <option value="">All Statuses</option>
                <option value="true">Active</option>
                <option value="false">Deactivated</option>
              </Select>
            </CardContent>
          </Card>

          {usersLoading ? (
            <LoadingCardSkeleton count={3} />
          ) : users.length === 0 ? (
            <EmptyState
              title="No Users Found"
              description="Try adjusting your search query or role filters."
            />
          ) : (
            <Card>
              <CardContent className="pt-4">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>User</TableHead>
                      <TableHead>Roles</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Joined</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {users.map((u) => {
                      const targetElevated =
                        u.roles.includes("ADMIN") ||
                        u.roles.includes("SUPER_ADMIN");
                      const canEditTarget = isSuperAdmin || !targetElevated;

                      return (
                        <TableRow key={u.id}>
                          <TableCell>
                            <div>
                              <p className="font-semibold text-foreground">
                                {u.name}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {u.email}
                              </p>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              {u.roles.map((r) => (
                                <Badge key={r} variant="outline" className="text-[10px]">
                                  {r}
                                </Badge>
                              ))}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant={u.isActive ? "success" : "destructive"}>
                              {u.isActive ? "Active" : "Deactivated"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {formatDate(u.createdAt)}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-2">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={!canEditTarget}
                                onClick={() => {
                                  setRoleModalUser(u);
                                  setEditRoles(u.roles);
                                  setModalError(null);
                                }}
                                className="gap-1 text-xs"
                              >
                                <Shield className="h-3.5 w-3.5" />
                                <span>Roles</span>
                              </Button>

                              {u.id !== currentUser?.id && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  disabled={!canEditTarget}
                                  onClick={() => void handleToggleUserStatus(u)}
                                  className="gap-1 text-xs"
                                >
                                  {u.isActive ? (
                                    <>
                                      <UserX className="h-3.5 w-3.5 text-destructive" />
                                      <span>Deactivate</span>
                                    </>
                                  ) : (
                                    <>
                                      <UserCheck className="h-3.5 w-3.5 text-emerald-500" />
                                      <span>Activate</span>
                                    </>
                                  )}
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {activeTab === "applications" && (
        <div className="space-y-5">
          <Card>
            <CardContent className="flex items-center justify-between gap-4 py-4">
              <Select
                aria-label="Filter applications by status"
                className="w-48"
                value={appStatusFilter}
                onChange={(e) => setAppStatusFilter(e.target.value)}
              >
                <option value="">All Statuses</option>
                <option value="PENDING">PENDING</option>
                <option value="REVIEWED">REVIEWED</option>
                <option value="ACCEPTED">ACCEPTED</option>
                <option value="REJECTED">REJECTED</option>
              </Select>
              <span className="text-xs text-muted-foreground">
                Showing {applications.length} inquiry record(s)
              </span>
            </CardContent>
          </Card>

          {appsLoading ? (
            <LoadingCardSkeleton count={3} />
          ) : applications.length === 0 ? (
            <EmptyState
              title="No Guest Applications Found"
              description="Prospective student inquiries submitted from the public portal appear here."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {applications.map((app) => (
                <Card key={app.id}>
                  <CardHeader>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <CardTitle className="text-base">{app.fullName}</CardTitle>
                        <CardDescription className="text-xs">
                          {app.email}
                          {app.phone ? ` · ${app.phone}` : ""}
                        </CardDescription>
                      </div>
                      <Badge variant={getStatusBadgeVariant(app.status)}>
                        {app.status}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs">
                    <p className="font-semibold text-foreground">
                      Program: {app.bootcamp?.title || "General Inquiry"}
                    </p>
                    <p className="rounded-lg border bg-muted/20 p-3 text-muted-foreground">
                      {app.motivation}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-muted-foreground">
                        Submitted {formatDate(app.createdAt)}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            "REVIEWED",
                            "ACCEPTED",
                            "REJECTED",
                          ] as ApplicationStatus[]
                        ).map((st) => (
                          <Button
                            key={st}
                            type="button"
                            size="sm"
                            variant={app.status === st ? "default" : "outline"}
                            onClick={() =>
                              void handleUpdateApplicationStatus(app.id, st)
                            }
                            className="h-7 px-2 text-[11px]"
                          >
                            {st}
                          </Button>
                        ))}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Create User Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Provision Platform User"
        description={
          isSuperAdmin
            ? "Super Administrators can create any role including Admin & Super Admin."
            : "Admins can provision Student, Trainer, or Guest accounts."
        }
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          {modalError && <ErrorBanner message={modalError} />}

          <div className="space-y-1.5">
            <label
              htmlFor="u-name"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Full Name *
            </label>
            <Input
              id="u-name"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="u-email"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Email *
              </label>
              <Input
                id="u-email"
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="u-phone"
                className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
              >
                Phone (Optional)
              </label>
              <Input
                id="u-phone"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="u-pass"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Initial Password * (8+ chars, upper, lower, digit)
            </label>
            <Input
              id="u-pass"
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Assign Roles *
            </span>
            <div className="flex flex-wrap gap-2">
              {assignableRoles.map((r) => (
                <label
                  key={r}
                  className="flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium"
                >
                  <input
                    type="checkbox"
                    checked={newRoles.includes(r)}
                    onChange={() => toggleNewRole(r)}
                    className="accent-primary"
                  />
                  <span>{r}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={creating} className="gap-1.5">
              <Plus className="h-4 w-4" />
              <span>{creating ? "Creating..." : "Create User"}</span>
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Roles Modal */}
      <Modal
        open={Boolean(roleModalUser)}
        onClose={() => setRoleModalUser(null)}
        title={
          roleModalUser
            ? `Update Roles: ${roleModalUser.name}`
            : "Update User Roles"
        }
      >
        <form onSubmit={handleSaveRoles} className="space-y-4">
          {modalError && <ErrorBanner message={modalError} />}

          <div className="flex flex-wrap gap-2">
            {assignableRoles.map((r) => (
              <label
                key={r}
                className="flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium"
              >
                <input
                  type="checkbox"
                  checked={editRoles.includes(r)}
                  onChange={() => toggleEditRole(r)}
                  className="accent-primary"
                />
                <span>{r}</span>
              </label>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setRoleModalUser(null)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={savingRoles} className="gap-1.5">
              <CheckCircle2 className="h-4 w-4" />
              <span>{savingRoles ? "Saving..." : "Save Roles"}</span>
            </Button>
          </div>
        </form>
      </Modal>
    </DashboardShell>
  );
}
