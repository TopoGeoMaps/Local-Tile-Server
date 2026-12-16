'use strict';

import { mercator } from './mercator.js';

/**
 * Calculates the zoom level for a given bounding box.
 * @param {Array<number>} bbox Bounding box as [minx, miny, maxx, maxy].
 * @param {number} w Width of the image.
 * @param {number} h Height of the image.
 * @param {object} query Request query parameters.
 * @returns {number} Calculated zoom level.
 */
export function calcZForBBox(bbox, w, h, query) {
  let z = 25;

  const padding = query.padding !== undefined ? parseFloat(query.padding) : 0.1;

  const minCorner = mercator.px([bbox[0], bbox[3]], z);
  const maxCorner = mercator.px([bbox[2], bbox[1]], z);
  const w_ = w / (1 + 2 * padding);
  const h_ = h / (1 + 2 * padding);

  z -=
    Math.max(
      Math.log((maxCorner[0] - minCorner[0]) / w_),
      Math.log((maxCorner[1] - minCorner[1]) / h_),
    ) / Math.LN2;

  z = Math.max(Math.log(Math.max(w, h) / 256) / Math.LN2, Math.min(25, z));

  return z;
}
