'use strict';

import clone from 'clone';
import { getTileUrls } from '../utils/index.js';

/**
 * Registers the data tilejson route on the given app.
 * @param {express.Application} app Express application.
 * @param {object} options Configuration options.
 * @param {object} repo Repository object.
 * @param {object} programOpts Program options.
 * @returns {void}
 */
export function registerTileJsonRoute(app, options, repo, programOpts) {
  const { verbose, allowedHosts } = programOpts;

  /**
   * Handles requests for tilejson for the data tiles.
   * @param {object} req - Express request object.
   * @param {object} res - Express response object.
   * @param {string} req.params.id - ID of the data source.
   * @returns {Promise<void>}
   */
  app.get('/:id.json', (req, res) => {
    if (verbose >= 1) {
      console.log(
        `Handling tilejson request for: /data/%s.json`,
        String(req.params.id).replace(/\n|\r/g, ''),
      );
    }

    const item = repo[req.params.id];
    if (!item) {
      return res.sendStatus(404);
    }
    const tileSize = undefined;
    const info = clone(item.tileJSON);
    info.tiles = getTileUrls(
      req,
      info.tiles,
      `data/${req.params.id}`,
      tileSize,
      info.format,
      item.publicUrl,
      {
        pbf: options.pbfAlias,
      },
      allowedHosts,
    );
    return res.send(info);
  });
}
