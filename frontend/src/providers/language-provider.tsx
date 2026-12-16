"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  getDictionary,
  LOCALE_COOKIE_NAME,
  normalizeLocale,
  translateAction,
  translateApiError,
  translateDay,
  translateExamType,
  translateGender,
  translateInquirySource,
  translateLedgerDirection,
  translateLedgerType,
  translateNav,
  translateNoticeAudience,
  translateNoticeCategory,
  translatePaymentMethod,
  translatePlan,
  translateRole,
  translateStatus,
  type Locale,
  type TranslationDictionary,
} from "@/i18n";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatMonthYear,
  formatNumber,
  formatPercent,
} from "@/lib/formatters";
import type { UserRole } from "@/types";

interface LanguageContextValue {
  locale: Locale;
  setLocale: (next: Locale) => void;
  toggleLocale: () => void;
  t: TranslationDictionary;
  fmtCurrency: (amount: number) => string;
  fmtNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
  fmtPercent: (value: number) => string;
  fmtDate: (value: string | Date | null | undefined) => string;
  fmtDateTime: (value: string | Date | null | undefined) => string;
  fmtMonthYear: (month: number, year: number) => string;
  statusLabel: (status: string) => string;
  roleLabel: (role: UserRole) => string;
  navLabel: (href: string, fallback?: string) => string;
  dayLabel: (day: string) => string;
  paymentMethodLabel: (method: string) => string;
  noticeCategoryLabel: (category: string) => string;
  noticeAudienceLabel: (audience: string) => string;
  examTypeLabel: (examType: string) => string;
  inquirySourceLabel: (source: string) => string;
  genderLabel: (gender: string) => string;
  ledgerTypeLabel: (entryType: string) => string;
  ledgerDirectionLabel: (direction: string) => string;
  planLabel: (plan: string) => string;
  actionLabel: (action: string) => string;
  apiErrorMessage: (error: unknown, fallback?: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | undefined>(
  undefined
);

function persistLocaleCookie(locale: Locale) {
  if (typeof document === "undefined") return;
  const secure =
    typeof window !== "undefined" && window.location.protocol === "https:"
      ? "; Secure"
      : "";
  document.cookie = `${LOCALE_COOKIE_NAME}=${locale}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
}

export function LanguageProvider({
  initialLocale,
  children,
}: {
  initialLocale: Locale;
  children: React.ReactNode;
}) {
  const [locale, setLocaleState] = useState<Locale>(() =>
    normalizeLocale(initialLocale)
  );

  const t = useMemo(() => getDictionary(locale), [locale]);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = t.meta.title;
  }, [locale, t.meta.title]);

  const setLocale = useCallback((next: Locale) => {
    const normalized = normalizeLocale(next);
    setLocaleState(normalized);
    persistLocaleCookie(normalized);
    if (typeof document !== "undefined") {
      document.documentElement.lang = normalized;
      document.title = getDictionary(normalized).meta.title;
    }
  }, []);

  const toggleLocale = useCallback(() => {
    setLocale(locale === "en" ? "bn" : "en");
  }, [locale, setLocale]);

  const value = useMemo<LanguageContextValue>(
    () => ({
      locale,
      setLocale,
      toggleLocale,
      t,
      fmtCurrency: (amount) => formatCurrency(amount, locale),
      fmtNumber: (val, opts) => formatNumber(val, locale, opts),
      fmtPercent: (val) => formatPercent(val, locale),
      fmtDate: (val) => formatDate(val, locale),
      fmtDateTime: (val) => formatDateTime(val, locale),
      fmtMonthYear: (month, year) => formatMonthYear(month, year, locale),
      statusLabel: (status) => translateStatus(locale, status),
      roleLabel: (role) => translateRole(locale, role),
      navLabel: (href, fallback = "") => translateNav(locale, href, fallback),
      dayLabel: (day) => translateDay(locale, day),
      paymentMethodLabel: (method) => translatePaymentMethod(locale, method),
      noticeCategoryLabel: (cat) => translateNoticeCategory(locale, cat),
      noticeAudienceLabel: (aud) => translateNoticeAudience(locale, aud),
      examTypeLabel: (examType) => translateExamType(locale, examType),
      inquirySourceLabel: (source) => translateInquirySource(locale, source),
      genderLabel: (gender) => translateGender(locale, gender),
      ledgerTypeLabel: (entryType) => translateLedgerType(locale, entryType),
      ledgerDirectionLabel: (dir) => translateLedgerDirection(locale, dir),
      planLabel: (plan) => translatePlan(locale, plan),
      actionLabel: (action) => translateAction(locale, action),
      apiErrorMessage: (err, fallback) =>
        translateApiError(locale, err, fallback),
    }),
    [locale, setLocale, toggleLocale, t]
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error("useLanguage must be used within a LanguageProvider");
  }
  return ctx;
}
