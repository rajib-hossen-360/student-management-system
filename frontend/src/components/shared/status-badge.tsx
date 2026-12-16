"use client";

import { Badge, type BadgeProps } from "@/components/ui/badge";
import { useLanguage } from "@/providers/language-provider";

const STATUS_VARIANTS: Record<string, BadgeProps["variant"]> = {
  ACTIVE: "success",
  PUBLISHED: "success",
  PAID: "success",
  PRESENT: "success",
  ENROLLED: "success",
  APPROVED: "success",
  ADMITTED: "success",
  PASSED: "success",
  PASS: "success",
  COMPLETED: "default",
  COMPLETE: "default",
  PROFESSIONAL: "secondary",
  STARTER: "outline",
  PARTIAL: "warning",
  LATE: "warning",
  ON_LEAVE: "warning",
  CONTACTED: "warning",
  UNDER_REVIEW: "warning",
  ONGOING: "warning",
  PENDING: "secondary",
  INTERESTED: "default",
  SCHEDULED: "secondary",
  UPCOMING: "secondary",
  NEW: "default",
  DRAFT: "secondary",
  INACTIVE: "destructive",
  UNPAID: "destructive",
  ABSENT: "destructive",
  DROPPED: "destructive",
  REJECTED: "destructive",
  FAILED: "destructive",
  FAIL: "destructive",
  ARCHIVED: "outline",
  NOT_INTERESTED: "outline",
  GRADUATED: "secondary",
  WAIVED: "secondary",
};

export function StatusBadge({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  const { statusLabel } = useLanguage();
  const normalized = status.toUpperCase();
  const variant = STATUS_VARIANTS[normalized] ?? "secondary";
  const text = label ?? statusLabel(normalized);
  return <Badge variant={variant}>{text}</Badge>;
}
