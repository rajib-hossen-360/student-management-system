import { Badge, type BadgeProps } from "@/components/ui/badge";

const STATUS_VARIANTS: Record<string, BadgeProps["variant"]> = {
  ACTIVE: "success",
  PUBLISHED: "success",
  PAID: "success",
  PRESENT: "success",
  ENROLLED: "success",
  APPROVED: "success",
  ADMITTED: "success",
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
  INACTIVE: "destructive",
  UNPAID: "destructive",
  ABSENT: "destructive",
  DROPPED: "destructive",
  REJECTED: "destructive",
  NOT_INTERESTED: "outline",
  GRADUATED: "secondary",
};

export function StatusBadge({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  const normalized = status.toUpperCase();
  const variant = STATUS_VARIANTS[normalized] ?? "secondary";
  const text =
    label ??
    normalized
      .split("_")
      .map((s) => s.charAt(0) + s.slice(1).toLowerCase())
      .join(" ");
  return <Badge variant={variant}>{text}</Badge>;
}
