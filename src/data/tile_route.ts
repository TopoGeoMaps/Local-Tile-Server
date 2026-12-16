'use strict';

import { PbfReader } from 'pbf';
import { VectorTile } from '@mapbox/vector-tile';
import { fetchTileData } from '../utils/index.js';
import { gunzipP, gzipP } from '../promises.js';
import { dataState } from './state.js';

/**
 * Registers the tile data route on the given app.
 * @param {express.Application} app Express application.
 * @param {object} options Configuration options.
 * @param {object} repo Repository object.
 * @param {object} programOpts Program options.
 * @returns {void}
 */
export function registerTileRoute(app, options, repo, programOpts) {
  const { verbose } = programOpts;

  /**
   * Handles requests for tile data, responding with the tile image.
   * @param {object} req - Express request object.
   * @param {object} res - Express response object.
   * @param {string} req.params.id - ID of the tile.
   * @param {string} req.params.z - Z coordinate of the tile.
   * @param {string} req.params.x - X coordinate of the tile.
   * @param {string} req.params.y - Y coordinate of the tile.
   * @param {string} req.params.format - Format of the tile.
   * @returns {Promise<void>}
   */
  app.get('/:id/:z/:x/:y.:format', async (req, res) => {
    if (verbose >= 1) {
      console.log(
        `Handling tile request for: /data/%s/%s/%s/%s.%s`,
        String(req.params.id).replace(/\n|\r/g, ''),
        String(req.params.z).replace(/\n|\r/g, ''),
        String(req.params.x).replace(/\n|\r/g, ''),
        String(req.params.y).replace(/\n|\r/g, ''),
        String(req.params.format).replace(/\n|\r/g, ''),
      );
    }

    const item = repo[req.params.id];
    if (!item) {
      return res.sendStatus(404);
    }
    const tileJSONFormat = item.tileJSON.format;
    const z = parseInt(req.params.z, 10);
    const x = parseInt(req.params.x, 10);
    const y = parseInt(req.params.y, 10);
    if (isNaN(z) || isNaN(x) || isNaN(y)) {
      return res.status(404).send('Invalid Tile');
    }

    let format = req.params.format;
    if (format === options.pbfAlias) {
      format = 'pbf';
    }
    if (
      format !== tileJSONFormat &&
      !(format === 'geojson' && tileJSONFormat === 'pbf')
    ) {
      return res.status(404).send('Invalid format');
    }
    if (
      z < item.tileJSON.minzoom ||
      x < 0 ||
      y < 0 ||
      z > item.tileJSON.maxzoom ||
      x >= Math.pow(2, z) ||
      y >= Math.pow(2, z)
    ) {
      return res.status(404).send('Out of bounds');
    }

    const fetchTile = await fetchTileData(
      item.source,
      item.sourceType,
      z,
      x,
      y,
    );
    if (fetchTile == null) {
      // sparse=true (default) -> 404 (allows overzoom)
      // sparse=false -> 204 (empty tile, no overzoom)
      return res.status(item.sparse ? 404 : 204).send();
    }

    let data = fetchTile.data;
    let headers = fetchTile.headers;
    let isGzipped = data.slice(0, 2).indexOf(Buffer.from([0x1f, 0x8b])) === 0;

    if (isGzipped) {
      data = await gunzipP(data);
    }

    if (tileJSONFormat === 'pbf') {
      if (options.dataDecoratorFunc) {
        data = options.dataDecoratorFunc(req.params.id, 'data', data, z, x, y);
      }
    }

    if (format === 'pbf') {
      headers['Content-Type'] = 'application/x-protobuf';
    } else if (format === 'geojson') {
      headers['Content-Type'] = 'application/json';
      const tile = new VectorTile(new PbfReader(data));
      const geojson = {
        type: 'FeatureCollection',
        features: [],
      };
      for (const layerName in tile.layers) {
        // eslint-disable-next-line security/detect-object-injection -- layerName from VectorTile library internal data structure
        const layer = tile.layers[layerName];
        for (let i = 0; i < layer.length; i++) {
          const feature = layer.feature(i);
          const featureGeoJSON = feature.toGeoJSON(x, y, z);
          featureGeoJSON.properties.layer = layerName;
          geojson.features.push(featureGeoJSON);
        }
      }
      data = JSON.stringify(geojson);
    }
    if (headers) {
      delete headers['ETag'];
    }
    headers['Content-Encoding'] = 'gzip';
    res.set(headers);

    data = await gzipP(data);

    if (dataState.metricsModule) {
      dataState.metricsModule.tilesServedTotal.inc({
        type: 'vector',
        name: req.params.id,
      });
    }
    return res.status(200).send(data);
  });
}
