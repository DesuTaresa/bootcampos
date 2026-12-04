import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number | string): string {
  const num = typeof amount === "string" ? Number(amount) : amount;
  if (Number.isNaN(num)) return "$0.00";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(num);
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "N/A";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "N/A";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(d);
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "N/A";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "N/A";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(d);
}

export type StatusVariant =
  | "default"
  | "secondary"
  | "destructive"
  | "outline"
  | "success"
  | "warning";

export function getStatusBadgeVariant(status: string): StatusVariant {
  switch (status.toUpperCase()) {
    case "PRESENT":
    case "GRADED":
    case "APPROVED":
    case "PAID":
    case "COMPLETED":
    case "ACTIVE":
    case "LOW":
    case "ACCEPTED":
      return "success";
    case "LATE":
    case "PENDING":
    case "IN_PROGRESS":
    case "PARTIALLY_PAID":
    case "MODERATE":
    case "SUBMITTED":
    case "REVIEWED":
      return "warning";
    case "ABSENT":
    case "CRITICAL":
    case "UNPAID":
    case "CHANGES_REQUESTED":
    case "RESUBMISSION_REQUESTED":
    case "REJECTED":
    case "SUSPENDED":
      return "destructive";
    default:
      return "secondary";
  }
}
