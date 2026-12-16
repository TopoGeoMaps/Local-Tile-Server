'use strict';

import type { DataProps } from './types.js';

/**
 * Builds the inline client script for the MapLibre GL branch (vector
 * inspector, or terrain/hillshade preview).
 * @param {DataProps} props Page data.
 * @returns {string} The script source.
 */
export function buildMaplibreScript(props: DataProps): string {
  const {
    id,
    is_terrain,
    is_terrainrgb,
    terrain_encoding,
    is_light,
    public_url,
  } = props;

  const styleBlock = is_terrain
    ? `
    var style = {
      version: 8,
      sources: {
        "terrain": {
          "type": "raster-dem",
          "url": "${public_url}data/${id}.json",
          "encoding": "${terrain_encoding}"
        },
        "hillshade": {
          "type": "raster-dem",
          "url": "${public_url}data/${id}.json",
          "encoding": "${terrain_encoding}"
        }
      },
      "terrain": {
        "source": "terrain"
      },
      "layers": [
        {
          "id": "background",
          "paint": {
            "background-color": "${is_terrainrgb ? 'hsl(190, 99%, 63%)' : 'hsl(0, 100%, 25%)'}"
          },
          "type": "background"
        },
        {
          "id": "hillshade",
          "source": "hillshade",
          "type": "hillshade",
          "paint": {
            "hillshade-shadow-color": "hsl(39, 21%, 33%)",
            "hillshade-illumination-direction": 315,
            "hillshade-exaggeration": 0.8
          }
        }
      ]
    };`
    : `
    var style = {
      version: 8,
      sources: {
        'vector_layer_': {
          type: 'vector',
          url: '${public_url}data/${id}.json' + keyParam
        }
      },
      layers: []
    };`;

  const postMapBlock = is_terrain
    ? `
    map.addControl(
      new maplibregl.TerrainControl({
        source: "terrain",
      })
    );
${
  is_light
    ? ''
    : `
    map.addControl(
      new ElevationInfoControl({
        url: "${public_url}data/${id}/elevation/{z}/{x}/{y}"
      })
    );`
}`
    : `
    var inspect = new MaplibreInspect({
      showInspectMap: true,
      showInspectButton: false
    });
    map.addControl(inspect);

    map.on('styledata', function() {
      var layerList = document.getElementById('layerList');
      layerList.innerHTML = '';
      Object.keys(inspect.sources).forEach(function(sourceId) {
        var layerIds = inspect.sources[sourceId];
        layerIds.forEach(function(layerId) {
          var item = document.createElement('div');
          item.innerHTML = '<div style="' +
            'background:' + inspect.assignLayerColor(layerId) + ';' +
          '"></div> ' + layerId;
          layerList.appendChild(item);
        });
      })
    });`;

  return `
    var keyMatch = location.search.match(/[\\?\\&]key=([^&]+)/i);
    var keyParam = keyMatch ? '?key=' + keyMatch[1] : '';
${styleBlock}

    var map = new maplibregl.Map({
      container: 'map',
      hash: true,
      maxPitch: 85,
      style: style
    });

    map.addControl(new maplibregl.GlobeControl());

    map.addControl(new maplibregl.NavigationControl({
      visualizePitch: true,
      showZoom: true,
      showCompass: true
    }));
${postMapBlock}
  `;
}
