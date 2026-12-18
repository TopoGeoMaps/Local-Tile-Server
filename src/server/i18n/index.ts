'use strict';

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import i18next from 'i18next';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Reads and parses a bundled locale JSON file. Using a plain
 * `readFileSync`/`JSON.parse` instead of an ESM JSON import avoids Node's
 * "Importing JSON modules is an experimental feature" warning.
 * @param {string} filename Locale file name under ./locales.
 * @returns {Record<string, unknown>} Parsed translation resource.
 */
function loadLocale(filename: string): Record<string, unknown> {
  const file = path.join(__dirname, 'locales', filename);
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

const uk = loadLocale('uk.json');
const en = loadLocale('en.json');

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
