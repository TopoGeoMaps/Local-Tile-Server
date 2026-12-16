'use strict';

import type { DataProps } from './types.js';

/**
 * Builds the inline client script for the Leaflet-raster branch (used for
 * non-vector, non-terrain data sources).
 * @param {DataProps} props Page data.
 * @returns {string} The script source.
 */
export function buildLeafletScript({ id, public_url }: DataProps): string {
  return `
    var keyMatch = location.search.match(/[\\?\\&]key=([^&]+)/i);
    var keyParam = keyMatch ? '?key=' + keyMatch[1] : '';
    var map = L.map('map', { zoomControl: false });
    new L.Control.Zoom({ position: 'topright' }).addTo(map);

    var tile_urls = [], tile_attribution, tile_minzoom, tile_maxzoom;
    var url = '${public_url}data/${id}.json' + keyParam;
    var req = new XMLHttpRequest();
    req.overrideMimeType("application/json");
    req.open('GET', url, true);
    req.onload = function() {
        var jsonResponse = JSON.parse(req.responseText);
        for (key in jsonResponse) {
          var keyl = key.toLowerCase();
            switch(keyl) {
              case "tiles":
                tile_urls = jsonResponse[key];
                break;
              case "attribution":
                tile_attribution = jsonResponse[key];
                break;
              case "minzoom":
                tile_minzoom = jsonResponse[key];
                break;
              case "maxzoom":
                tile_maxzoom = jsonResponse[key];
                break;
            }
        }

        for (tile_url in tile_urls) {
            L.tileLayer(tile_urls[tile_url], {
                tileSize: 256,
                minZoom: tile_minzoom,
                maxZoom: tile_maxzoom,
                attribution: tile_attribution
            }).addTo(map);
        }
    };
    req.send(null);

    setTimeout(function() {
      new L.Hash(map);
    }, 0);
  `;
}
