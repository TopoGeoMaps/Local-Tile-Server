'use strict';

import { getPMtilesTile } from '../data-sources/pmtiles/tile_fetch.js';

/**
 * Fetches tile data from either PMTiles or MBTiles source.
 * @param {object} source - The source object, which may contain a mbtiles object, or pmtiles object.
 * @param {string} sourceType - The source type, which should be `pmtiles` or `mbtiles`
 * @param {number} z - The zoom level.
 * @param {number} x - The x coordinate of the tile.
 * @param {number} y - The y coordinate of the tile.
 * @returns {Promise<object | null>} - A promise that resolves to an object with data and headers or null if no data is found.
 */
export async function fetchTileData(
  source: any,
  sourceType: string,
  z: number,
  x: number,
  y: number,
): Promise<{ data: any; headers: any } | null> {
  if (sourceType === 'pmtiles') {
    try {
      const tileinfo = await getPMtilesTile(source, z, x, y);
      if (!tileinfo?.data) return null;
      return { data: tileinfo.data, headers: tileinfo.header };
    } catch (error) {
      console.error('Error fetching PMTiles tile:', error);
      return null;
    }
  } else if (sourceType === 'mbtiles') {
    return new Promise((resolve) => {
      source.getTile(z, x, y, (err: any, tileData: any, tileHeader: any) => {
        if (err || tileData == null) {
          return resolve(null);
        }
        resolve({ data: tileData, headers: tileHeader });
      });
    });
  }
  return null;
}
