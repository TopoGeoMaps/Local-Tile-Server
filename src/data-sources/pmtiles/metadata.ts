'use strict';

import { getPmtilesTileType } from './tile_type.js';

/**
 * Retrieves metadata and header information from a PMTiles archive with retry logic for rate limiting.
 * @param {PMTiles} pmtiles - The PMTiles instance.
 * @param {string} inputFile - The input file path (used for error messages).
 * @param {number} [maxRetries] - Maximum number of retry attempts for rate-limited requests.
 * @returns {Promise<object>} - A promise that resolves to a metadata object containing format, bounds, zoom levels, and center.
 * @throws {Error} - Throws an error if metadata cannot be retrieved after all retry attempts.
 */
export async function getPMtilesInfo(pmtiles, inputFile, maxRetries = 3) {
  let lastError;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const header = await pmtiles.getHeader();
      const metadata = await pmtiles.getMetadata();

      metadata['format'] = getPmtilesTileType(header.tileType).type;
      metadata['minzoom'] = header.minZoom;
      metadata['maxzoom'] = header.maxZoom;

      // Check if bounds are defined (handles null, undefined, but allows 0)
      const hasBounds =
        typeof header.minLon === 'number' &&
        typeof header.minLat === 'number' &&
        typeof header.maxLon === 'number' &&
        typeof header.maxLat === 'number' &&
        !(
          header.minLon === 0 &&
          header.minLat === 0 &&
          header.maxLon === 0 &&
          header.maxLat === 0
        );

      if (hasBounds) {
        metadata['bounds'] = [
          header.minLon,
          header.minLat,
          header.maxLon,
          header.maxLat,
        ];
      } else {
        metadata['bounds'] = [-180, -85.05112877980659, 180, 85.0511287798066];
      }

      if (header.centerZoom) {
        metadata['center'] = [
          header.centerLon,
          header.centerLat,
          header.centerZoom,
        ];
      } else {
        metadata['center'] = [
          header.centerLon,
          header.centerLat,
          parseInt(metadata['maxzoom']) / 2,
        ];
      }

      return metadata;
    } catch (error) {
      lastError = error;

      if (
        error.message &&
        error.message.includes('429') &&
        attempt < maxRetries - 1
      ) {
        const delay = Math.pow(2, attempt) * 1000;
        console.warn(
          `Rate limited fetching metadata, retrying in ${delay}ms (attempt ${attempt + 1}/${maxRetries})`,
        );
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }

      // If not a 429 or last retry, throw immediately
      if (!error.message?.includes('429') || attempt === maxRetries - 1) {
        const errorMessage = `${error.message} for file: ${inputFile}`;
        throw new Error(errorMessage, { cause: error });
      }
    }
  }

  // This should never be reached, but just in case
  throw new Error(
    `Failed to get PMTiles info after ${maxRetries} attempts: ${lastError?.message || 'Unknown error'}`,
  );
}
