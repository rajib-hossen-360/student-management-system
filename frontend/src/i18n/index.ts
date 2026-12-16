import { ApiClientError } from "@/lib/api";
import { bn } from "./translations/bn";
import { en } from "./translations/en";
import type { Locale, TranslationDictionary } from "./types";
import type { UserRole } from "@/types";

export const dictionaries: Record<Locale, TranslationDictionary> = {
  en,
  bn,
};

export function getDictionary(locale: Locale): TranslationDictionary {
  return dictionaries[locale] ?? en;
}

export function translateStatus(locale: Locale, status: string): string {
  const dict = getDictionary(locale);
  const key = status.trim().toUpperCase();
  if (dict.statuses[key]) return dict.statuses[key];
  return status
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function translateRole(locale: Locale, role: UserRole): string {
  return getDictionary(locale).roles[role] ?? role;
}

export function translateNav(locale: Locale, href: string, fallback: string): string {
  return getDictionary(locale).nav[href] ?? fallback;
}

export function translateDay(locale: Locale, day: string): string {
  return getDictionary(locale).enums.days[day.toUpperCase()] ?? day;
}

export function translatePaymentMethod(locale: Locale, method: string): string {
  return getDictionary(locale).enums.paymentMethod[method.toUpperCase()] ?? method;
}

export function translateNoticeCategory(locale: Locale, category: string): string {
  return (
    getDictionary(locale).enums.noticeCategory[category.toUpperCase()] ??
    category
  );
}

export function translateNoticeAudience(locale: Locale, audience: string): string {
  return (
    getDictionary(locale).enums.noticeAudience[audience.toUpperCase()] ??
    audience
  );
}

export function translateExamType(locale: Locale, examType: string): string {
  return getDictionary(locale).enums.examType[examType.toUpperCase()] ?? examType;
}

export function translateInquirySource(locale: Locale, source: string): string {
  return (
    getDictionary(locale).enums.inquirySource[source.toUpperCase()] ?? source
  );
}

export function translateGender(locale: Locale, gender: string): string {
  return getDictionary(locale).enums.gender[gender.toUpperCase()] ?? gender;
}

export function translateLedgerType(locale: Locale, entryType: string): string {
  return (
    getDictionary(locale).enums.ledgerEntryType[entryType.toUpperCase()] ??
    entryType
  );
}

export function translateLedgerDirection(
  locale: Locale,
  direction: string
): string {
  return (
    getDictionary(locale).enums.ledgerDirection[direction.toUpperCase()] ??
    direction
  );
}

export function translatePlan(locale: Locale, plan: string): string {
  return (
    getDictionary(locale).enums.subscriptionPlan[plan.toUpperCase()] ?? plan
  );
}

export function translateAction(locale: Locale, action: string): string {
  const mapped = getDictionary(locale).enums.actions[action.toUpperCase()];
  if (mapped) return mapped;
  return action
    .toLowerCase()
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export function translateApiError(
  locale: Locale,
  error: unknown,
  fallback?: string
): string {
  const dict = getDictionary(locale);
  const safeFallback = fallback ?? dict.common.requestFailed;

  if (error instanceof ApiClientError) {
    const byCode = dict.errors[error.code];
    if (byCode) return byCode;
    if (error.status === 401) return dict.errors.UNAUTHORIZED;
    if (error.status === 403) return dict.errors.FORBIDDEN;
    if (locale === "en" && error.message) return error.message;
    return safeFallback;
  }

  if (error instanceof TypeError) {
    return dict.errors.NETWORK_ERROR;
  }

  if (error instanceof Error && locale === "en" && error.message) {
    return error.message;
  }

  return safeFallback;
}

export * from "./types";
