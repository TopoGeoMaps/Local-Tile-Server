'use strict';

import sharp from 'sharp';
import Color from 'color';

/**
 * Lookup of sharp output formats by file extension.
 */
export const extensionToFormat = {
  '.jpg': 'jpeg',
  '.jpeg': 'jpeg',
  '.png': 'png',
  '.webp': 'webp',
};

/**
 * Cache of response data by sharp output format and color.  Entry for empty
 * string is for unknown or unsupported formats.
 */
const cachedEmptyResponses = {
  '': Buffer.alloc(0),
};

/**
 * Create an appropriate mlgl response for http errors.
 * @param {string} format The format (a sharp format or 'pbf').
 * @param {string} color The background color (or empty string for transparent).
 * @param {(err: Error|null, data: object|null) => void} callback The mlgl callback.
 * @returns {void}
 */
export function createEmptyResponse(format, color, callback) {
  if (!format || format === 'pbf') {
    callback(null, { data: cachedEmptyResponses[''] });
    return;
  }

  if (format === 'jpg') {
    format = 'jpeg';
  }
  if (!color) {
    color = 'rgba(255,255,255,0)';
  }

  const cacheKey = `${format},${color}`;
  // eslint-disable-next-line security/detect-object-injection -- cacheKey is constructed from validated format and color
  const data = cachedEmptyResponses[cacheKey];
  if (data) {
    callback(null, { data: data });
    return;
  }

  // create an "empty" response image
  try {
    color = new Color(color);
    const array = color.array();
    const channels = array.length === 4 && format !== 'jpeg' ? 4 : 3;
    sharp(Buffer.from(array), {
      raw: {
        width: 1,
        height: 1,
        channels,
      },
    })
      .toFormat(format)
      .toBuffer((err, buffer, info) => {
        if (err) {
          console.error('Error creating image with Sharp:', err);
          callback(err, null);
          return;
        }
        // eslint-disable-next-line security/detect-object-injection -- cacheKey is constructed from validated format and color
        cachedEmptyResponses[cacheKey] = buffer;
        callback(null, { data: buffer });
      });
  } catch (error) {
    console.error('Error during image processing setup:', error);
    callback(error, null);
  }
}
