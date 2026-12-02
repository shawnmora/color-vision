import es from './es.json';
import ca from './ca.json';
import en from './en.json';

export const LANGUAGES = ['es', 'ca', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];
export type TranslationKey = keyof typeof es;
export type Dictionary = Record<TranslationKey, string>;
export const LANGUAGE_STORAGE_KEY = 'color-vision.language.v1';
export const dictionaries = { es, ca, en } satisfies Record<Language, Dictionary>;

export function isLanguage(value: unknown): value is Language {
  return LANGUAGES.some((language) => language === value);
}

export function isTranslationKey(value: string): value is TranslationKey {
  return Object.prototype.hasOwnProperty.call(es, value);
}

export function resolveLanguage(saved: unknown, browserLanguages: readonly string[]): Language {
  if (isLanguage(saved)) return saved;
  for (const locale of browserLanguages) {
    const language = locale.toLowerCase().split(/[-_]/)[0];
    if (isLanguage(language)) return language;
  }
  return 'es';
}

export function initialLanguage(
  browserLanguages: readonly string[],
  read: () => unknown = () => localStorage.getItem(LANGUAGE_STORAGE_KEY),
): Language {
  let saved: unknown;
  try {
    saved = read();
  } catch {
    // Storage can be blocked even before getItem is called.
  }
  return resolveLanguage(saved, browserLanguages);
}

export function rememberLanguage(
  language: Language,
  write: (value: string) => void = (value) => localStorage.setItem(LANGUAGE_STORAGE_KEY, value),
): boolean {
  try {
    write(language);
    return true;
  } catch {
    // A language switch must work for this visit even without storage.
    return false;
  }
}
