'use strict';

import React from 'react';
import type { LanguageLink, Translate } from '../../i18n/index.js';

/**
 * Small language-switcher widget: a plain link per supported language that
 * re-requests the current page with `?lang=...`. No client-side JS needed -
 * switching language is a full page navigation (this app is SSR-only).
 * @param {object} props Component props.
 * @param {LanguageLink[]} props.languages Available languages for the current page.
 * @param {Translate} props.t Translation function (used for language display names).
 * @returns {React.ReactElement} The language switcher.
 */
export default function LanguageSwitcher({
  languages,
  t,
}: {
  languages: LanguageLink[];
  t: Translate;
}) {
  return (
    <nav className="lang-switcher">
      {languages.map((language, index) => (
        <React.Fragment key={language.code}>
          {index > 0 && ' | '}
          {language.active ? (
            <span className="lang-switcher-active">
              {t(`lang.${language.code}`)}
            </span>
          ) : (
            <a href={language.href}>{t(`lang.${language.code}`)}</a>
          )}
        </React.Fragment>
      ))}
    </nav>
  );
}
