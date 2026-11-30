import enMessages from "@messages/en.json";
import filMessages from "@messages/fil.json";

export const SUPPORTED_LOCALES = ["en", "fil"] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

export type Messages = typeof enMessages;

const DICTIONARIES: Record<Locale, Messages> = {
  en: enMessages,
  fil: filMessages,
};

/**
 * Returns the typed translation dictionary for the given locale,
 * falling back to English if an invalid code is provided.
 */
export function getMessages(locale: Locale = DEFAULT_LOCALE): Messages {
  return DICTIONARIES[locale] ?? DICTIONARIES.en;
}

/**
 * Resolves a localized string from a `{ en: string; fil?: string }` JSONB object
 * stored in the database, falling back cleanly to `en`.
 */
export function resolveLocalizedText(
  localized: Record<string, string | undefined> | null | undefined,
  locale: Locale,
  fallback = "",
): string {
  if (!localized) {
    return fallback;
  }
  const primary = localized[locale]?.trim();
  if (primary) {
    return primary;
  }
  const enFallback = localized.en?.trim();
  return enFallback || fallback;
}
