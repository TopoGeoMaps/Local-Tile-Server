'use strict';

import { getPmtilesTileType } from './tile_type.js';

/**
 * Fetches a tile from a PMTiles archive with retry logic for rate limiting and error handling.
 * @param {PMTiles} pmtiles - The PMTiles instance.
 * @param {number} z - The zoom level.
 * @param {number} x - The x coordinate of the tile.
 * @param {number} y - The y coordinate of the tile.
 * @param {number} [maxRetries] - Maximum number of retry attempts for rate-limited requests.
 * @returns {Promise<object>} - A promise that resolves to an object with data (Buffer or undefined) and header (content-type).
 */
export async function getPMtilesTile(pmtiles, z, x, y, maxRetries = 3) {
  const header = await pmtiles.getHeader();
  const tileType = getPmtilesTileType(header.tileType);

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      let zxyTile = await pmtiles.getZxy(z, x, y);

      if (zxyTile && zxyTile.data) {
        zxyTile = Buffer.from(zxyTile.data);
      } else {
        zxyTile = undefined;
      }

      return { data: zxyTile, header: tileType.header };
    } catch (error) {
      if (
        error.message &&
        error.message.includes('429') &&
        attempt < maxRetries - 1
      ) {
        const delay = Math.pow(2, attempt) * 1000;
        console.warn(
          `Rate limited for tile ${z}/${x}/${y}, retrying in ${delay}ms (attempt ${attempt + 1}/${maxRetries})`,
        );
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }

      if (error.message && error.message.includes('Bad response code:')) {
        console.error(`HTTP error for tile ${z}/${x}/${y}: ${error.message}`);
        return { data: undefined, header: tileType.header };
      }

      throw error;
    }
  }

  console.error(
    `Failed to fetch tile ${z}/${x}/${y} after ${maxRetries} attempts`,
  );
  return { data: undefined, header: tileType.header };
}
