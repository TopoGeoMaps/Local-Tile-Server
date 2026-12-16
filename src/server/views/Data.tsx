'use strict';

import React from 'react';
import MaplibreHead from './data/MaplibreHead.js';
import LeafletHead from './data/LeafletHead.js';
import { buildMaplibreScript } from './data/maplibre_script.js';
import { buildLeafletScript } from './data/leaflet_script.js';
import type { DataProps } from './data/types.js';

export type { DataProps } from './data/types.js';

/**
 * Data view page: MapLibre-based vector/terrain inspector, or a Leaflet
 * raster-tile preview for everything else.
 * @param {DataProps} props Page data.
 * @returns {React.ReactElement} The data view page.
 */
export default function Data(props: DataProps) {
  const { name, use_maplibre, is_terrain, public_url, key_query, lang, theme } =
    props;

  if (use_maplibre) {
    return (
      <html lang={lang} data-theme={theme}>
        <MaplibreHead {...props} />
        <body>
          <h1>{name}</h1>
          <div id="map"></div>
          {!is_terrain && (
            <>
              <div id="layerList"></div>
              <pre id="propertyList"></pre>
            </>
          )}
          <script
            dangerouslySetInnerHTML={{ __html: buildMaplibreScript(props) }}
          />
        </body>
      </html>
    );
  }

  return (
    <html lang={lang} data-theme={theme}>
      <LeafletHead
        name={name}
        public_url={public_url}
        key_query={key_query}
        theme={theme}
      />
      <body>
        <h1 style={{ display: 'none' }}>{name}</h1>
        <div id="map"></div>
        <script
          dangerouslySetInnerHTML={{ __html: buildLeafletScript(props) }}
        />
      </body>
    </html>
  );
}
