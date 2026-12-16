'use strict';

import React from 'react';
import Head from './viewer/Head.js';
import { buildScript } from './viewer/script.js';
import type { ViewerProps } from './viewer/types.js';

export type { ViewerProps } from './viewer/types.js';

/**
 * Style viewer page: renders a MapLibre (vector) or Leaflet (raster
 * fallback) map for a single configured style.
 * @param {ViewerProps} props Page data.
 * @returns {React.ReactElement} The viewer page.
 */
export default function Viewer(props: ViewerProps) {
  const { name, public_url, key_query, lang, theme } = props;

  return (
    <html lang={lang} data-theme={theme}>
      <Head
        name={name}
        public_url={public_url}
        key_query={key_query}
        theme={theme}
      />
      <body>
        <h1 style={{ display: 'none' }}>{name}</h1>
        <div id="map"></div>
        <script dangerouslySetInnerHTML={{ __html: buildScript(props) }} />
      </body>
    </html>
  );
}
