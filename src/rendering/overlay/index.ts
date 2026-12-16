'use strict';

import { createCanvas } from 'canvas';
import { precisePx, drawMarkers } from './markers.js';
import { drawPath } from './paths.js';

/**
 * Renders an overlay with paths and markers on a map tile.
 * @param {number} z - Map zoom level.
 * @param {number} x - Longitude of center point.
 * @param {number} y - Latitude of center point.
 * @param {number} bearing - Map bearing in degrees.
 * @param {number} pitch - Map pitch in degrees.
 * @param {number} w - Width of the canvas.
 * @param {number} h - Height of the canvas.
 * @param {number} scale - Scale factor for rendering.
 * @param {Array<Array<Array<number>>>} paths - Array of path coordinate arrays.
 * @param {Array<object>} markers - Array of marker objects.
 * @param {object} query - Request query parameters.
 * @returns {Promise<Buffer|null>} A promise that resolves with the canvas buffer or null if no overlay is needed.
 */
export const renderOverlay = async (
  z,
  x,
  y,
  bearing,
  pitch,
  w,
  h,
  scale,
  paths,
  markers,
  query,
) => {
  if ((!paths || paths.length === 0) && (!markers || markers.length === 0)) {
    return null;
  }

  const center = precisePx([x, y], z);

  const mapHeight = 512 * (1 << z);
  const maxEdge = center[1] + h / 2;
  const minEdge = center[1] - h / 2;
  if (maxEdge > mapHeight) {
    center[1] -= maxEdge - mapHeight;
  } else if (minEdge < 0) {
    center[1] -= minEdge;
  }

  const canvas = createCanvas(scale * w, scale * h);
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);

  if (bearing) {
    ctx.translate(w / 2, h / 2);
    ctx.rotate((-bearing / 180) * Math.PI);
    ctx.translate(-center[0], -center[1]);
  } else {
    // Optimized path
    ctx.translate(-center[0] + w / 2, -center[1] + h / 2);
  }

  // Draw provided paths if any
  paths.forEach((path, i) => {
    const pathQuery = Array.isArray(query.path) ? query.path.at(i) : query.path;
    try {
      drawPath(ctx, path, query, pathQuery, z);
    } catch (error) {
      console.error(`Error drawing path ${i}:`, error);
    }
  });

  // Await drawing of markers before rendering the canvas
  try {
    await drawMarkers(ctx, markers, z);
  } catch (error) {
    console.error('Error drawing markers:', error);
  }

  return canvas.toBuffer();
};

/**
 * Renders a watermark on a canvas.
 * @param {number} width - Width of the canvas.
 * @param {number} height - Height of the canvas.
 * @param {number} scale - Scale factor for rendering.
 * @param {string} text - Watermark text to render.
 * @returns {object} The canvas with the rendered attribution.
 */
export const renderWatermark = (width, height, scale, text) => {
  const canvas = createCanvas(scale * width, scale * height);
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);

  ctx.font = '10px sans-serif';
  (ctx as any).strokeWidth = '1px';
  ctx.strokeStyle = 'rgba(255,255,255,.4)';
  ctx.strokeText(text, 5, height - 5);
  ctx.fillStyle = 'rgba(0,0,0,.4)';
  ctx.fillText(text, 5, height - 5);

  return canvas;
};

/**
 * Renders an attribution box on a canvas.
 * @param {number} width - Width of the canvas.
 * @param {number} height - Height of the canvas.
 * @param {number} scale - Scale factor for rendering.
 * @param {string} text - Attribution text to render.
 * @returns {object} The canvas with the rendered attribution.
 */
export const renderAttribution = (width, height, scale, text) => {
  const canvas = createCanvas(scale * width, scale * height);
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);

  ctx.font = '10px sans-serif';
  const textMetrics = ctx.measureText(text);
  const textWidth = textMetrics.width;
  const textHeight = 14;

  const padding = 6;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.fillRect(
    width - textWidth - padding,
    height - textHeight - padding,
    textWidth + padding,
    textHeight + padding,
  );
  ctx.fillStyle = 'rgba(0,0,0,.8)';
  ctx.fillText(text, width - textWidth - padding / 2, height - textHeight + 8);

  return canvas;
};
