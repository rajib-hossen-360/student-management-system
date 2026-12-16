import type { Locale } from "@/i18n/types";

function toIntlLocale(locale: Locale): string {
  return locale === "bn" ? "bn-BD" : "en-US";
}

export function formatNumber(
  value: number,
  locale: Locale = "en",
  options?: Intl.NumberFormatOptions
): string {
  return value.toLocaleString(toIntlLocale(locale), options);
}

export function formatCurrency(amount: number, locale: Locale = "en"): string {
  return `৳${amount.toLocaleString(toIntlLocale(locale), {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

export function formatPercent(value: number, locale: Locale = "en"): string {
  return `${value.toLocaleString(toIntlLocale(locale), {
    maximumFractionDigits: 1,
  })}%`;
}

export function formatDate(
  value: string | Date | null | undefined,
  locale: Locale = "en"
): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(toIntlLocale(locale), {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function formatDateTime(
  value: string | Date | null | undefined,
  locale: Locale = "en"
): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(toIntlLocale(locale), {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatMonthYear(
  month: number,
  year: number,
  locale: Locale = "en"
): string {
  const d = new Date(Date.UTC(year, Math.max(0, month - 1), 1));
  return d.toLocaleDateString(toIntlLocale(locale), {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatActionLabel(action: string): string {
  return action
    .toLowerCase()
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}
