'use strict';

import i18next from 'i18next';
import uk from './locales/uk.json' with { type: 'json' };
import en from './locales/en.json' with { type: 'json' };

export const DEFAULT_LANGUAGE = 'uk';
export const SUPPORTED_LANGUAGES = ['uk', 'en'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export type Translate = (
  key: string,
  options?: Record<string, unknown>,
) => string;

export interface LanguageLink {
  code: SupportedLanguage;
  active: boolean;
  href: string;
}

const instance = i18next.createInstance();
let initialized: Promise<unknown> | null = null;

/**
 * Lazily initializes the shared i18next instance with the bundled locale
 * resources. Safe to call on every request; init only runs once.
 * @returns {Promise<void>} Resolves once i18next is ready.
 */
function init() {
  if (!initialized) {
    initialized = instance.init({
      lng: DEFAULT_LANGUAGE,
      fallbackLng: DEFAULT_LANGUAGE,
      supportedLngs: SUPPORTED_LANGUAGES as unknown as string[],
      resources: {
        uk: { translation: uk },
        en: { translation: en },
      },
      interpolation: { escapeValue: false },
    });
  }
  return initialized;
}

/**
 * Narrows an arbitrary string (e.g. from a query param or cookie) to a
 * supported language, falling back to the default when unrecognized.
 * @param {string} [value] Candidate language code.
 * @returns {SupportedLanguage} A supported language code.
 */
export function resolveLanguage(value?: string): SupportedLanguage {
  return (SUPPORTED_LANGUAGES as readonly string[]).includes(value ?? '')
    ? (value as SupportedLanguage)
    : DEFAULT_LANGUAGE;
}

/**
 * Returns a translation function fixed to the given language.
 * @param {SupportedLanguage} lang Language to translate into.
 * @returns {Promise<Translate>} The scoped `t` function.
 */
export async function getTranslator(
  lang: SupportedLanguage,
): Promise<Translate> {
  await init();
  return instance.getFixedT(lang) as unknown as Translate;
}
