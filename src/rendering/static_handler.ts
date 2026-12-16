'use strict';

import { allowedScales } from '../utils/index.js';
import { mercator } from './mercator.js';
import { renderOverlay } from './overlay/index.js';
import { respondImage } from './respond_image.js';
import { calcZForBBox } from './bbox.js';
import {
  extractPathsFromQuery,
  extractMarkersFromQuery,
} from './static_geometry.js';

const FLOAT_PATTERN = '[+-]?(?:\\d+|\\d*\\.\\d+)';

const staticTypeRegex = new RegExp(
  `^` +
    `(?:` +
    // Format 1: {lon},{lat},{zoom}[@{bearing}[,{pitch}]]
    `(?<lon>${FLOAT_PATTERN}),(?<lat>${FLOAT_PATTERN}),(?<zoom>${FLOAT_PATTERN})` +
    `(?:@(?<bearing>${FLOAT_PATTERN})(?:,(?<pitch>${FLOAT_PATTERN}))?)?` +
    `|` +
    // Format 2: {minx},{miny},{maxx},{maxy}
    `(?<minx>${FLOAT_PATTERN}),(?<miny>${FLOAT_PATTERN}),(?<maxx>${FLOAT_PATTERN}),(?<maxy>${FLOAT_PATTERN})` +
    `|` +
    // Format 3: auto
    `(?<auto>auto)` +
    `)` +
    `$`,
);

/**
 * Handles requests for static map images.
 * @param {object} options - Configuration options for the server.
 * @param {object} repo - The repository object holding style data.
 * @param {object} req - Express request object.
 * @param {string} req.params.id - The id of the style.
 * @param {string} req.params.p2 - The raw or static parameter.
 * @param {string} req.params.p3 - The staticType parameter.
 * @param {string} req.params.p4 - The widthAndHeight parameter.
 * @param {string} req.params.scale - The scale parameter.
 * @param {string} req.params.format - The format of the image.
 * @param {object} res - Express response object.
 * @param {object} next - Express next middleware function.
 * @param {number} maxScaleFactor - The maximum scale factor allowed.
 * @returns {Promise<void>}
 */
export async function handleStaticRequest(
  options,
  repo,
  req,
  res,
  next,
  maxScaleFactor,
) {
  const {
    id,
    p2: raw,
    p3: staticType,
    p4: widthAndHeight,
    scale: scaleParam,
    format,
  } = req.params;
  // eslint-disable-next-line security/detect-object-injection -- id is route parameter, validated by Express
  const item = repo[id];

  let parsedWidth;
  let parsedHeight;
  if (widthAndHeight) {
    const sizeMatch = widthAndHeight.match(/^(\d+)x(\d+)$/);
    if (sizeMatch) {
      const width = parseInt(sizeMatch[1], 10);
      const height = parseInt(sizeMatch[2], 10);
      if (
        isNaN(width) ||
        isNaN(height) ||
        width !== parseFloat(sizeMatch[1]) ||
        height !== parseFloat(sizeMatch[2])
      ) {
        return res
          .status(400)
          .send('Invalid width or height provided in size parameter');
      }
      parsedWidth = width;
      parsedHeight = height;
    } else {
      return res
        .status(400)
        .send('Invalid width or height provided in size parameter');
    }
  } else {
    return res
      .status(400)
      .send('Invalid width or height provided in size parameter');
  }

  const scale = allowedScales(scaleParam, maxScaleFactor);
  let isRaw = raw === 'raw';

  const staticTypeMatch = staticType.match(staticTypeRegex);
  if (!item || !format || !scale || !staticTypeMatch?.groups) {
    return res.sendStatus(404);
  }

  if (staticTypeMatch.groups.lon) {
    // Center Based Static Image
    const z = parseFloat(staticTypeMatch.groups.zoom) || 0;
    let x = parseFloat(staticTypeMatch.groups.lon) || 0;
    let y = parseFloat(staticTypeMatch.groups.lat) || 0;
    const bearing = parseFloat(staticTypeMatch.groups.bearing) || 0;
    const pitch = parseInt(staticTypeMatch.groups.pitch) || 0;
    if (z < 0) {
      return res.status(404).send('Invalid zoom');
    }

    const transformer = isRaw
      ? mercator.inverse.bind(mercator)
      : item.dataProjWGStoInternalWGS;

    if (transformer) {
      const ll = transformer([x, y]);
      x = ll[0];
      y = ll[1];
    }

    const paths = extractPathsFromQuery(req.query, transformer);
    const markers = extractMarkersFromQuery(req.query, options, transformer);
    // prettier-ignore
    const overlay = await renderOverlay(
     z, x, y, bearing, pitch, parsedWidth, parsedHeight, scale, paths, markers, req.query,
   );

    // prettier-ignore
    return await respondImage(
    options, item, z, x, y, bearing, pitch, parsedWidth, parsedHeight, scale, format, res, overlay, 'static', id,
     );
  } else if (staticTypeMatch.groups.minx) {
    // Area Based Static Image
    const minx = parseFloat(staticTypeMatch.groups.minx) || 0;
    const miny = parseFloat(staticTypeMatch.groups.miny) || 0;
    const maxx = parseFloat(staticTypeMatch.groups.maxx) || 0;
    const maxy = parseFloat(staticTypeMatch.groups.maxy) || 0;
    const bbox = [minx, miny, maxx, maxy];
    let center = [(bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2];

    const transformer = isRaw
      ? mercator.inverse.bind(mercator)
      : item.dataProjWGStoInternalWGS;

    if (transformer) {
      const minCorner = transformer(bbox.slice(0, 2));
      const maxCorner = transformer(bbox.slice(2));
      bbox[0] = minCorner[0];
      bbox[1] = minCorner[1];
      bbox[2] = maxCorner[0];
      bbox[3] = maxCorner[1];
      center = transformer(center);
    }

    const z = calcZForBBox(bbox, parsedWidth, parsedHeight, req.query);
    const x = center[0];
    const y = center[1];
    const bearing = 0;
    const pitch = 0;

    const paths = extractPathsFromQuery(req.query, transformer);
    const markers = extractMarkersFromQuery(req.query, options, transformer);
    // prettier-ignore
    const overlay = await renderOverlay(
      z, x, y, bearing, pitch, parsedWidth, parsedHeight, scale, paths, markers, req.query,
      );

    // prettier-ignore
    return await respondImage(
      options, item, z, x, y, bearing, pitch, parsedWidth, parsedHeight, scale, format, res, overlay, 'static', id,
     );
  } else if (staticTypeMatch.groups.auto) {
    // Area Static Image
    const bearing = 0;
    const pitch = 0;

    const transformer = isRaw
      ? mercator.inverse.bind(mercator)
      : item.dataProjWGStoInternalWGS;

    const paths = extractPathsFromQuery(req.query, transformer);
    const markers = extractMarkersFromQuery(req.query, options, transformer);

    // Extract coordinates from markers
    const markerCoordinates = [];
    for (const marker of markers) {
      markerCoordinates.push(marker.location);
    }

    // Create array with coordinates from markers and path
    const coords = [].concat(paths.flat()).concat(markerCoordinates);

    // Check if we have at least one coordinate to calculate a bounding box
    if (coords.length < 1) {
      return res.status(400).send('No coordinates provided');
    }

    const bbox = [Infinity, Infinity, -Infinity, -Infinity];
    for (const pair of coords) {
      bbox[0] = Math.min(bbox[0], pair[0]);
      bbox[1] = Math.min(bbox[1], pair[1]);
      bbox[2] = Math.max(bbox[2], pair[0]);
      bbox[3] = Math.max(bbox[3], pair[1]);
    }

    const bbox_ = mercator.convert(
      bbox as [number, number, number, number],
      '900913',
    );
    const center = mercator.inverse([
      (bbox_[0] + bbox_[2]) / 2,
      (bbox_[1] + bbox_[3]) / 2,
    ]);

    // Calculate zoom level
    const maxZoom = parseFloat(req.query.maxzoom);
    let z = calcZForBBox(bbox, parsedWidth, parsedHeight, req.query);
    if (maxZoom > 0) {
      z = Math.min(z, maxZoom);
    }

    const x = center[0];
    const y = center[1];

    // prettier-ignore
    const overlay = await renderOverlay(
      z, x, y, bearing, pitch, parsedWidth, parsedHeight, scale, paths, markers, req.query,
    );

    // prettier-ignore
    return await respondImage(
        options, item, z, x, y, bearing, pitch, parsedWidth, parsedHeight, scale, format, res, overlay, 'static', id,
      );
  } else {
    return res.sendStatus(404);
  }
}
