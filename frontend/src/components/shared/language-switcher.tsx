"use client";

import { useLanguage } from "@/providers/language-provider";
import { cn } from "@/lib/utils";

export function LanguageSwitcher({ className }: { className?: string }) {
  const { locale, setLocale, t } = useLanguage();

  return (
    <div
      role="group"
      aria-label={t.languageSwitcher.groupLabel}
      className={cn(
        "inline-flex shrink-0 items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-medium",
        className
      )}
    >
      <button
        type="button"
        lang="bn"
        aria-pressed={locale === "bn"}
        onClick={() => setLocale("bn")}
        className={cn(
          "rounded-md px-2 py-1 whitespace-nowrap transition-colors cursor-pointer",
          locale === "bn"
            ? "bg-indigo-600 text-white shadow-xs"
            : "text-slate-600 hover:text-slate-900"
        )}
      >
        {t.languageSwitcher.bnLabel}
      </button>
      <span className="px-0.5 text-slate-300 select-none" aria-hidden="true">
        |
      </span>
      <button
        type="button"
        lang="en"
        aria-pressed={locale === "en"}
        onClick={() => setLocale("en")}
        className={cn(
          "rounded-md px-2 py-1 whitespace-nowrap transition-colors cursor-pointer",
          locale === "en"
            ? "bg-indigo-600 text-white shadow-xs"
            : "text-slate-600 hover:text-slate-900"
        )}
      >
        {t.languageSwitcher.enLabel}
      </button>
    </div>
  );
}
