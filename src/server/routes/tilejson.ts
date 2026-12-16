'use strict';

import clone from 'clone';
import {
  allowedTileSizes,
  getTileUrls,
  getPublicUrl,
} from '../../utils/index.js';

/**
 * Registers `/styles.json`, `/data.json`, `/{tileSize}/rendered.json`, and
 * `/{tileSize}/index.json` on the given app.
 * @param {express.Application} app Express application.
 * @param {object} ctx Shared server context.
 * @param {object} ctx.serving The `serving` registry (styles/rendered/data/fonts).
 * @param {object} ctx.opts Program options.
 * @param {object} ctx.options Configuration options.
 * @returns {void}
 */
export function registerTileJsonRoutes(app, ctx) {
  const { serving, opts, options } = ctx;

  /**
   * Handles requests for a list of available styles.
   * @param {object} req - Express request object.
   * @param {object} res - Express response object.
   * @param {object} next - Express next middleware function.
   * @param {string} [req.query.key] - Optional API key.
   * @returns {void}
   */
  app.get('/styles.json', (req, res, next) => {
    const result = [];
    const query = req.query.key
      ? `?key=${encodeURIComponent(req.query.key)}`
      : '';
    for (const id of Object.keys(serving.styles)) {
      // eslint-disable-next-line security/detect-object-injection -- id is from Object.keys of serving.styles
      const styleJSON = serving.styles[id].styleJSON;
      result.push({
        version: styleJSON.version,
        name: styleJSON.name,
        id,
        url: `${getPublicUrl(
          opts.publicUrl,
          req,
          opts.allowedHosts,
        )}styles/${id}/style.json${query}`,
      });
    }
    res.send(result);
  });

  /**
   * Adds TileJSON metadata to an array.
   * @param {Array} arr - The array to add TileJSONs to
   * @param {object} req - The express request object.
   * @param {string} type - The type of resource
   * @param {number} tileSize - The tile size.
   * @returns {Array} - An array of TileJSON objects.
   */
  function addTileJSONs(arr, req, type, tileSize) {
    // eslint-disable-next-line security/detect-object-injection -- type is 'rendered' or 'data', validated by caller
    for (const id of Object.keys(serving[type])) {
      // eslint-disable-next-line security/detect-object-injection -- type is 'rendered' or 'data', id is from Object.keys
      const info = clone(serving[type][id].tileJSON);
      let path;
      if (type === 'rendered') {
        path = `styles/${id}`;
      } else {
        path = `${type}/${id}`;
      }
      info.tiles = getTileUrls(
        req,
        info.tiles,
        path,
        tileSize,
        info.format,
        opts.publicUrl,
        {
          pbf: options.pbfAlias,
        },
        opts.allowedHosts,
      );
      arr.push(info);
    }
    return arr;
  }

  /**
   * Handles requests for a rendered tilejson endpoint.
   * @param {object} req - Express request object.
   * @param {object} res - Express response object.
   * @param {object} next - Express next middleware function.
   * @param {string} req.params.tileSize - Optional tile size parameter.
   * @returns {void}
   */
  app.get('{/:tileSize}/rendered.json', (req, res, next) => {
    const tileSize = allowedTileSizes(req.params['tileSize']);
    res.send(addTileJSONs([], req, 'rendered', parseInt(tileSize, 10)));
  });

  /**
   * Handles requests for a data tilejson endpoint.
   * @param {object} req - Express request object.
   * @param {object} res - Express response object.
   * @returns {void}
   */
  app.get('/data.json', (req, res) => {
    res.send(addTileJSONs([], req, 'data', undefined));
  });

  /**
   * Handles requests for a combined rendered and data tilejson endpoint.
   * @param {object} req - Express request object.
   * @param {object} res - Express response object.
   * @param {object} next - Express next middleware function.
   * @param {string} req.params.tileSize - Optional tile size parameter.
   * @returns {void}
   */
  app.get('{/:tileSize}/index.json', (req, res, next) => {
    const tileSize = allowedTileSizes(req.params['tileSize']);
    res.send(
      addTileJSONs(
        addTileJSONs([], req, 'rendered', parseInt(tileSize, 10)),
        req,
        'data',
        undefined,
      ),
    );
  });
}
