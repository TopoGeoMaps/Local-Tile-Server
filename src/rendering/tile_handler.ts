'use strict';

import { allowedScales, allowedTileSizes } from '../utils/index.js';
import { mercator } from './mercator.js';
import { respondImage } from './respond_image.js';

/**
 * Handles requests for tile images.
 * @param {object} options - Configuration options for the server.
 * @param {object} repo - The repository object holding style data.
 * @param {object} req - Express request object.
 * @param {string} req.params.id - The id of the style.
 * @param {string} req.params.p1 - The tile size parameter, if available.
 * @param {string} req.params.p2 - The z parameter.
 * @param {string} req.params.p3 - The x parameter.
 * @param {string} req.params.p4 - The y parameter.
 * @param {string} req.params.scale - The scale parameter.
 * @param {string} req.params.format - The format of the image.
 * @param {object} res - Express response object.
 * @param {object} next - Express next middleware function.
 * @param {number} maxScaleFactor - The maximum scale factor allowed.
 * @param {number} defailtTileSize - Default tile size.
 * @returns {Promise<void>}
 */
export async function handleTileRequest(
  options,
  repo,
  req,
  res,
  next,
  maxScaleFactor,
  defailtTileSize,
) {
  const {
    id,
    p1: tileSize,
    p2: zParam,
    p3: xParam,
    p4: yParam,
    scale: scaleParam,
    format,
  } = req.params;
  // eslint-disable-next-line security/detect-object-injection -- id is route parameter, validated by Express
  const item = repo[id];
  if (!item) {
    return res.sendStatus(404);
  }

  const modifiedSince = req.get('if-modified-since');
  const cc = req.get('cache-control');
  if (modifiedSince && (!cc || cc.indexOf('no-cache') === -1)) {
    if (
      new Date(item.lastModified).getTime() ===
      new Date(modifiedSince).getTime()
    ) {
      return res.sendStatus(304);
    }
  }
  const z = parseFloat(zParam) | 0;
  const x = parseFloat(xParam) | 0;
  const y = parseFloat(yParam) | 0;
  const scale = allowedScales(scaleParam, maxScaleFactor);

  let parsedTileSize = parseInt(defailtTileSize, 10);
  if (tileSize) {
    parsedTileSize = parseInt(allowedTileSizes(tileSize), 10);

    if (parsedTileSize == null) {
      return res.status(400).send('Invalid Tile Size');
    }
  }

  if (
    scale == null ||
    z < 0 ||
    x < 0 ||
    y < 0 ||
    z > 22 ||
    x >= Math.pow(2, z) ||
    y >= Math.pow(2, z)
  ) {
    return res.status(400).send('Out of bounds');
  }

  const tileCenter = mercator.ll(
    [((x + 0.5) / (1 << z)) * (256 << z), ((y + 0.5) / (1 << z)) * (256 << z)],
    z,
  );

  // prettier-ignore
  return await respondImage(
    options, item, z, tileCenter[0], tileCenter[1], 0, 0, parsedTileSize, parsedTileSize, scale, format, res, null, 'tile', id,
  );
}
