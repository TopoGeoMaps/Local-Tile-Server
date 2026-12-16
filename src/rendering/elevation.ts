'use strict';

import { Image, createCanvas } from 'canvas';
import sharp from 'sharp';

/**
 * Gets multiple elevation values from a single decoded tile image.
 * @param {Buffer} data - Raw tile image data
 * @param {object} param - Parameters object containing encoding, format, and tile_size
 * @param {Array<{pixelX: number, pixelY: number, index: number}>} pixels - Array of pixel coordinates to sample
 * @returns {Promise<Array<{index: number, elevation: number}>>} Promise resolving to array of elevation results
 */
export async function getBatchElevationsFromTile(data, param, pixels) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      try {
        const canvas = createCanvas(param.tile_size, param.tile_size);
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0);

        const results = [];
        for (const pixel of pixels) {
          const { pixelX, pixelY, index } = pixel;
          if (
            pixelX < 0 ||
            pixelY < 0 ||
            pixelX >= param.tile_size ||
            pixelY >= param.tile_size
          ) {
            results.push({ index, elevation: null });
            continue;
          }
          const imgdata = context.getImageData(pixelX, pixelY, 1, 1);
          const red = imgdata.data[0];
          const green = imgdata.data[1];
          const blue = imgdata.data[2];
          let elevation;
          if (param.encoding === 'mapbox') {
            elevation = -10000 + (red * 256 * 256 + green * 256 + blue) * 0.1;
          } else if (param.encoding === 'terrarium') {
            elevation = red * 256 + green + blue / 256 - 32768;
          } else {
            elevation = null;
          }
          results.push({ index, elevation });
        }
        resolve(results);
      } catch (error) {
        reject(error);
      }
    };
    image.onerror = (err) => reject(err);

    (async () => {
      try {
        if (param.format === 'webp') {
          const img = await sharp(data).toFormat('png').toBuffer();
          image.src = `data:image/png;base64,${img.toString('base64')}`;
        } else {
          image.src = data;
        }
      } catch (err) {
        reject(err);
      }
    })();
  });
}
