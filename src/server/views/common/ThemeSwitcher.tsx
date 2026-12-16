'use strict';

import React from 'react';
import type { ThemeLink } from '../../theme.js';
import type { Translate } from '../../i18n/index.js';

/**
 * Small theme-switcher widget: a plain link per supported theme that
 * re-requests the current page with `?theme=...`. No client-side JS needed -
 * switching theme is a full page navigation (this app is SSR-only).
 * @param {object} props Component props.
 * @param {ThemeLink[]} props.themes Available themes for the current page.
 * @param {Translate} props.t Translation function (used for theme display names).
 * @returns {React.ReactElement} The theme switcher.
 */
export default function ThemeSwitcher({
  themes,
  t,
}: {
  themes: ThemeLink[];
  t: Translate;
}) {
  return (
    <nav className="theme-switcher">
      {themes.map((theme, index) => (
        <React.Fragment key={theme.code}>
          {index > 0 && ' | '}
          {theme.active ? (
            <span className="theme-switcher-active">
              {t(`theme.${theme.code}`)}
            </span>
          ) : (
            <a href={theme.href}>{t(`theme.${theme.code}`)}</a>
          )}
        </React.Fragment>
      ))}
    </nav>
  );
}
