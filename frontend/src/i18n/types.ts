import type { en } from "./translations/en";

export type Locale = "en" | "bn";

export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE_NAME = "bfcc_locale";

export type TranslationDictionary = typeof en;

export function normalizeLocale(value: string | null | undefined): Locale {
  return value === "bn" ? "bn" : "en";
}
