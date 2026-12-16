'use strict';

import React from 'react';
import LanguageSwitcher from '../common/LanguageSwitcher.js';
import ThemeSwitcher from '../common/ThemeSwitcher.js';
import type { LanguageLink, Translate } from '../../i18n/index.js';
import type { ThemeLink } from '../../theme.js';

/**
 * Logo + subtitle banner at the top of the front page.
 * @param {object} props Component props.
 * @param {string} props.public_url Public URL prefix.
 * @param {string} props.key_query Query string suffix (e.g. "?key=...").
 * @param {boolean} props.is_light Whether running the "-light" variant.
 * @param {Translate} props.t Translation function.
 * @param {LanguageLink[]} props.languages Available languages for the current page.
 * @param {ThemeLink[]} props.themes Available themes for the current page.
 * @returns {React.ReactElement} The header.
 */
export default function Header({
  // public_url,
  // key_query,
  is_light,
  t,
  languages,
  themes,
}: {
  public_url: string;
  key_query: string;
  is_light: boolean;
  t: Translate;
  languages: LanguageLink[];
  themes: ThemeLink[];
}) {
  return (
    <>
      <div className="page-controls">
        <LanguageSwitcher languages={languages} t={t} />
        <ThemeSwitcher themes={themes} t={t} />
      </div>
      <h1 className={`title ${is_light ? 'light' : ''}`}>
        <div className="tileserver-logo">
          <span className="tileserver-text">TileServer</span>
          <span className="tileserver-badge">GL</span>
        </div>
      </h1>
      <h2 className="subtitle">
        {t('header.vector')}{' '}
        {is_light ? <s>{t('header.andRaster')}</s> : t('header.andRaster')}{' '}
        {t('header.mapsWithGlStyles')}
      </h2>
    </>
  );
}
