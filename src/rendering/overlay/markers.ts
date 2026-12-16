'use strict';

import { Image } from 'canvas';
import { SphericalMercator } from '@mapbox/sphericalmercator';

const mercator = new SphericalMercator();

const MARKER_LOAD_TIMEOUT = 5000;

/**
 * Transforms coordinates to pixels.
 * @param {Array<number>} ll - Longitude/Latitude coordinate pair.
 * @param {number} zoom - Map zoom level.
 * @returns {Array<number>} Pixel coordinates as [x, y].
 */
export const precisePx = (ll, zoom) => {
  const px = mercator.px(ll, 20);
  const scale = Math.pow(2, zoom - 20);
  return [px[0] * scale, px[1] * scale];
};

/**
 * Draws a marker in canvas context.
 * @param {CanvasRenderingContext2D} ctx - Canvas context object.
 * @param {object} marker - Marker object parsed by extractMarkersFromQuery.
 * @param {number} z - Map zoom level.
 * @returns {Promise<void>} A promise that resolves when the marker is drawn.
 */
export const drawMarker = (ctx: any, marker: any, z: number) => {
  return new Promise<void>((resolve, reject) => {
    const img = new Image();
    const pixelCoords = precisePx(marker.location, z);

    // Add timeout to prevent hanging on slow/failed image loads
    const timeout = setTimeout(() => {
      reject(new Error(`Marker image load timeout: ${marker.icon}`));
    }, MARKER_LOAD_TIMEOUT);

    const getMarkerCoordinates = (imageWidth, imageHeight, scale) => {
      // Images are placed with their top-left corner at the provided location
      // within the canvas but we expect icons to be centered and above it.

      // Subtract half of the image's width from the x-coordinate to center
      // the image in relation to the provided location
      let xCoordinate = pixelCoords[0] - imageWidth / 2;

      // Subtract the image's height from the y-coordinate to place it above
      // the provided location
      let yCoordinate = pixelCoords[1] - imageHeight;

      // Since image placement is dependent on the size, offsets have to be
      // scaled as well. Additionally offsets are provided as either positive or
      // negative values so we always add them
      if (marker.offsetX) {
        xCoordinate = xCoordinate + marker.offsetX * scale;
      }
      if (marker.offsetY) {
        yCoordinate = yCoordinate + marker.offsetY * scale;
      }

      return {
        x: xCoordinate,
        y: yCoordinate,
      };
    };

    const drawOnCanvas = () => {
      clearTimeout(timeout);

      try {
        // Check if the image should be resized before being drawn
        const defaultScale = 1;
        const scale = marker.scale ? marker.scale : defaultScale;

        // Calculate scaled image sizes
        const imageWidth = img.width * scale;
        const imageHeight = img.height * scale;

        // Pass the desired sizes to get correlating coordinates
        const coords = getMarkerCoordinates(imageWidth, imageHeight, scale);

        // Draw the image on canvas
        if (scale !== defaultScale) {
          ctx.drawImage(img, coords.x, coords.y, imageWidth, imageHeight);
        } else {
          ctx.drawImage(img, coords.x, coords.y);
        }

        // Resolve the promise when image has been drawn
        resolve();
      } catch (error) {
        reject(new Error(`Failed to draw marker: ${error.message}`));
      }
    };

    img.onload = drawOnCanvas;
    img.onerror = () => {
      clearTimeout(timeout);
      reject(new Error(`Failed to load marker image: ${marker.icon}`));
    };
    img.src = marker.icon;
  });
};

/**
 * Draws a list of markers onto a canvas.
 * Wraps drawing of markers into list of promises and awaits them.
 * It's required because images are expected to load asynchronously in canvas js
 * even when provided from a local disk.
 * @param {CanvasRenderingContext2D} ctx - Canvas context object.
 * @param {Array<object>} markers - Marker objects parsed by extractMarkersFromQuery.
 * @param {number} z - Map zoom level.
 * @returns {Promise<void>} A promise that resolves when all markers are drawn.
 */
export const drawMarkers = async (ctx, markers, z) => {
  const markerPromises = [];

  for (const marker of markers) {
    // Begin drawing marker
    markerPromises.push(drawMarker(ctx, marker, z));
  }

  // Await marker drawings before continuing
  // Use Promise.allSettled to continue even if some markers fail
  const results = await Promise.allSettled(markerPromises);

  // Log any failures
  results.forEach((result, index) => {
    if (result.status === 'rejected') {
      console.warn(`Marker ${index} failed to render:`, result.reason);
    }
  });
};
