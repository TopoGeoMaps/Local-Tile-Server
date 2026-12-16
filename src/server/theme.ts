'use strict';

export const DEFAULT_THEME = 'dark';
export const SUPPORTED_THEMES = ['dark', 'light'] as const;
export type SupportedTheme = (typeof SUPPORTED_THEMES)[number];

export interface ThemeLink {
  code: SupportedTheme;
  active: boolean;
  href: string;
}

/**
 * Narrows an arbitrary string (e.g. from a query param or cookie) to a
 * supported theme, falling back to the default when unrecognized.
 * @param {string} [value] Candidate theme code.
 * @returns {SupportedTheme} A supported theme code.
 */
export function resolveTheme(value?: string): SupportedTheme {
  return (SUPPORTED_THEMES as readonly string[]).includes(value ?? '')
    ? (value as SupportedTheme)
    : DEFAULT_THEME;
}
