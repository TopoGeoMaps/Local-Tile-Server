'use strict';

import path from 'path';
import fsPromises from 'fs/promises';
import fs from 'node:fs';
import clone from 'clone';
import { combine } from '@jsse/pbfont';
import { existsP } from '../promises.js';

/**
 * Reads a file and returns a Promise with the file data.
 * @param {string} filename - Path to the file to read.
 * @returns {Promise<Buffer>} - A Promise that resolves with the file data as a Buffer or rejects with an error.
 */
export function readFile(filename) {
  return new Promise((resolve, reject) => {
    const sanitizedFilename = path.normalize(filename); // Normalize path, remove ..

    fs.readFile(String(sanitizedFilename), (err, data) => {
      if (err) {
        reject(err);
      } else {
        resolve(data);
      }
    });
  });
}

/**
 * Retrieves font data for a given font and range.
 * @param {object} allowedFonts - An object of allowed fonts.
 * @param {string} fontPath - The path to the font directory.
 * @param {string} name - The name of the font.
 * @param {string} range - The range (e.g., '0-255') of the font to load.
 * @param {object} [fallbacks] - Optional fallback font list.
 * @returns {Promise<Buffer>} A promise that resolves with the font data Buffer or rejects with an error.
 */
async function getFontPbf(allowedFonts, fontPath, name, range, fallbacks) {
  // eslint-disable-next-line security/detect-object-injection -- name is validated font name from sanitizedName check
  if (!allowedFonts || (allowedFonts[name] && fallbacks)) {
    const fontMatch = name?.match(/^[\p{L}\p{N} \-_.~!*'()@&=+,#$[\]]+$/u);
    const sanitizedName = fontMatch?.[0] || 'invalid';
    if (!name || typeof name !== 'string' || name.trim() === '' || !fontMatch) {
      console.error(
        'ERROR: Invalid font name: %s',
        sanitizedName.replace(/\n|\r/g, ''),
      );
      throw new Error('Invalid font name');
    }

    const rangeMatch = range?.match(/^[\d-]+$/);
    const sanitizedRange = rangeMatch?.[0] || 'invalid';
    if (!/^\d+-\d+$/.test(range)) {
      console.error(
        'ERROR: Invalid range: %s',
        sanitizedRange.replace(/\n|\r/g, ''),
      );
      throw new Error('Invalid range');
    }
    const filename = path.join(
      fontPath,
      sanitizedName,
      `${sanitizedRange}.pbf`,
    );

    if (!fallbacks) {
      fallbacks = clone(allowedFonts || {});
    }
    // eslint-disable-next-line security/detect-object-injection -- name is validated font name
    delete fallbacks[name];

    try {
      const data = await readFile(filename);
      return data;
    } catch (err) {
      console.error(
        'ERROR: Font not found: %s, Error: %s',
        filename.replace(/\n|\r/g, ''),
        String(err),
      );
      if (fallbacks && Object.keys(fallbacks).length) {
        let fallbackName;

        let fontStyle = name.split(' ').pop();
        if (['Regular', 'Bold', 'Italic'].indexOf(fontStyle) < 0) {
          fontStyle = 'Regular';
        }
        fallbackName = `Noto Sans ${fontStyle}`;
        // eslint-disable-next-line security/detect-object-injection -- fallbackName is constructed from validated font style
        if (!fallbacks[fallbackName]) {
          fallbackName = `Open Sans ${fontStyle}`;
          // eslint-disable-next-line security/detect-object-injection -- fallbackName is constructed from validated font style
          if (!fallbacks[fallbackName]) {
            fallbackName = Object.keys(fallbacks)[0];
          }
        }
        console.error(
          `ERROR: Trying to use %s as a fallback for: %s`,
          fallbackName,
          sanitizedName,
        );
        // eslint-disable-next-line security/detect-object-injection -- fallbackName is constructed from validated font style
        delete fallbacks[fallbackName];
        return getFontPbf(null, fontPath, fallbackName, range, fallbacks);
      } else {
        throw new Error('Font load error', { cause: err });
      }
    }
  } else {
    throw new Error('Font not allowed');
  }
}
/**
 * Combines multiple font pbf buffers into one.
 * @param {object} allowedFonts - An object of allowed fonts.
 * @param {string} fontPath - The path to the font directory.
 * @param {string} names - Comma-separated font names.
 * @param {string} range - The range of the font (e.g., '0-255').
 * @param {object} [fallbacks] - Fallback font list.
 * @returns {Promise<Buffer>} - A promise that resolves to the combined font data buffer.
 */
export async function getFontsPbf(
  allowedFonts,
  fontPath,
  names,
  range,
  fallbacks,
) {
  const fonts = names.split(',');
  const queue = [];
  for (const font of fonts) {
    queue.push(
      getFontPbf(
        allowedFonts,
        fontPath,
        font,
        range,
        clone(allowedFonts || fallbacks),
      ),
    );
  }

  const combined = combine(await Promise.all(queue), names);
  return Buffer.from(combined.buffer, 0, combined.buffer.byteLength);
}

/**
 * Lists available fonts in a given font directory.
 * @param {string} fontPath - The path to the font directory.
 * @returns {Promise<object>} - Promise that resolves with an object where keys are the font names.
 */
export async function listFonts(fontPath) {
  const existingFonts = {};

  const files = await fsPromises.readdir(fontPath);
  for (const file of files) {
    const stats = await fsPromises.stat(path.join(fontPath, file));
    if (
      stats.isDirectory() &&
      (await existsP(path.join(fontPath, file, '0-255.pbf')))
    ) {
      existingFonts[path.basename(file)] = true;
    }
  }

  return existingFonts;
}
