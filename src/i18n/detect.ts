import type { Language } from '@/types';

/** All UI languages offered by the manual switcher and auto-detection. */
export const ALL_LANGUAGES: Language[] = ['ru', 'en', 'uk', 'de', 'es', 'fr'];

/**
 * Languages the automatic browser detection may pick. All six UI languages
 * have full key coverage (Languages Passes 2-3), so detection is unrestricted;
 * a saved manual choice always wins over detection (see LanguageProvider).
 */
export const DETECTABLE_LANGUAGES: Language[] = [...ALL_LANGUAGES];

const PRIMARY_SUBTAG_ALIASES: Record<string, Language> = {
  ua: 'uk', // defensive: some environments send the country code
};

export function languageFromTag(tag: string): Language | undefined {
  const primary = tag.toLowerCase().split(/[-_]/)[0]?.trim();
  if (!primary) return undefined;
  const aliased = PRIMARY_SUBTAG_ALIASES[primary];
  if (aliased) return aliased;
  return (ALL_LANGUAGES as string[]).includes(primary) ? (primary as Language) : undefined;
}

/**
 * Pick the initial UI language from browser preferences.
 * Saved preference always wins (handled by the caller); this only ranks the
 * browser's language list against `allowlist`, then falls back.
 */
export function detectLanguage(
  navigatorLanguages: readonly string[] | undefined,
  allowlist: readonly Language[] = DETECTABLE_LANGUAGES,
  fallback: Language = 'ru',
): Language {
  if (navigatorLanguages) {
    for (const tag of navigatorLanguages) {
      const lang = languageFromTag(tag);
      if (lang && allowlist.includes(lang)) return lang;
    }
  }
  return fallback;
}

export function isLanguage(value: string | null | undefined): value is Language {
  return !!value && (ALL_LANGUAGES as string[]).includes(value);
}
