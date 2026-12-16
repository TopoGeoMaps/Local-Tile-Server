'use strict';

import type { ViewerProps } from './types.js';

/**
 * Builds the inline client script for the style viewer page (vector via
 * MapLibre GL, or raster fallback via Leaflet for browsers without WebGL).
 * @param {ViewerProps} props Page data.
 * @returns {string} The script source.
 */
export function buildScript({
  id,
  public_url,
  leaflet_retina,
}: ViewerProps): string {
  const retinaBlock = leaflet_retina
    ? `
                // Inject {r} for Leaflet retina support without modifying TileJSON directly.
                // Make this robust by operating on the {y} token itself and avoiding duplicate {r}.
                if (leafletUrl.indexOf('{r}') === -1 && leafletUrl.indexOf('{y}') !== -1) {
                    leafletUrl = leafletUrl.replace('{y}', '{y}{r}');
                }`
    : '';

  return `
    function isWebglSupported() {
        if (window.WebGLRenderingContext) {
            const canvas = document.createElement('canvas');
            try {
                const context = canvas.getContext('webgl2') || canvas.getContext('webgl');
                if (context && typeof context.getParameter == 'function') {
                    return true;
                }
            } catch (e) {
                // WebGL is supported, but disabled
            }
            return false;
        }
        // WebGL not supported
        return false;
    }
    var q = (location.search || '').substr(1).split('&');
    var preference =
      q.indexOf('vector') >= 0 ? 'vector' :
        (q.indexOf('raster') >= 0 ? 'raster' :
          (isWebglSupported() ? 'vector' : 'raster'));

    var keyMatch = location.search.match(/[\\?\\&]key=([^&]+)/i);
    var keyParam = keyMatch ? '?key=' + keyMatch[1] : '';

    if (preference == 'vector') {
      maplibregl.setRTLTextPlugin('${public_url}mapbox-gl-rtl-text.js' + keyParam, true);
      var map = new maplibregl.Map({
        container: 'map',
        style: '${public_url}styles/${id}/style.json' + keyParam,
        hash: true,
        maxPitch: 85
      });
      map.addControl(new maplibregl.GlobeControl());
      map.addControl(new maplibregl.NavigationControl({
         visualizePitch: true,
         showZoom: true,
         showCompass: true
      }));

      //check if terrain is available, before enabling the control
      map.on('style.load', function () {
        var terrainId = null;
        Object.entries(map.getStyle().sources).some(function (source) {
          if (source[1].type == "raster-dem") {
            terrainId = source[0];
            return true;
          }
        });

        if (terrainId) {
          map.addControl(
            new maplibregl.TerrainControl({
              source: terrainId,
            })
          );
        }
      });

      map.addControl(new MaplibreInspect({
         showMapPopupOnHover: false,
         showInspectMapPopupOnHover: false,
         selectThreshold: 5
      }));
    } else {
        var map = L.map('map', { minZoom: 1, zoomControl: false });
        new L.Control.Zoom({ position: 'topright' }).addTo(map);

        var tile_urls = [], tile_attribution, tile_minzoom, tile_maxzoom;
        var url = '${public_url}styles/512/${id}.json' + keyParam;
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
                var leafletUrl = tile_urls[tile_url];${retinaBlock}
                L.tileLayer(leafletUrl, {
                    tileSize: 512,
                    zoomOffset: -1,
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
    }
  `;
}
