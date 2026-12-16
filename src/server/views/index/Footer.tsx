'use strict';

import React from 'react';
import type { Translate } from '../../i18n/index.js';

/**
 * Page footer with MapTiler attribution and the running server version.
 * @param {object} props Component props.
 * @param {string} props.public_url Public URL prefix.
 * @param {string} props.key_query Query string suffix (e.g. "?key=...").
 * @param {string} props.server_version The "name vX.Y.Z" version banner.
 * @param {Translate} props.t Translation function.
 * @returns {React.ReactElement} The footer.
 */
export default function Footer({
  public_url,
  key_query,
  server_version,
  t,
}: {
  public_url: string;
  key_query: string;
  server_version: string;
  t: Translate;
}) {
  return (
    <footer>
      <a href="https://www.maptiler.com/" target="_blank" rel="noreferrer">
        <img src={`${public_url}images/maptiler-logo.svg${key_query}`} />
      </a>
      <p>
        <a
          href="https://github.com/maptiler/tileserver-gl"
          target="_blank"
          rel="noreferrer"
        >
          {t('footer.poweredBy', { version: server_version })}
        </a>{' '}
        –{' '}
        <a href="https://www.maptiler.com/" target="_blank" rel="noreferrer">
          {t('footer.openSource')}
        </a>
      </p>
    </footer>
  );
}
