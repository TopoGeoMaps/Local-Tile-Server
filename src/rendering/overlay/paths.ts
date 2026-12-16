'use strict';

import { precisePx } from './markers.js';

const CONSTANTS = {
  DEFAULT_LINE_WIDTH: 1,
  DEFAULT_BORDER_WIDTH_RATIO: 0.1, // 10% of line width
  DEFAULT_FILL_COLOR: 'rgba(255,255,255,0.4)',
  DEFAULT_STROKE_COLOR: 'rgba(0,64,255,0.7)',
  MAX_LINE_WIDTH: 500,
  MAX_BORDER_WIDTH: 250,
};

/**
 * Validates if a string is a valid color value.
 * @param {string} color - Color string to validate.
 * @returns {boolean} True if valid color.
 */
export const isValidColor = (color) => {
  if (!color || typeof color !== 'string') {
    return false;
  }

  // Allow 'none' and 'transparent' keywords
  if (color === 'none' || color === 'transparent') {
    return true;
  }

  // Basic validation for common formats
  const hexPattern = /^#([0-9A-Fa-f]{3}){1,2}$/; // 3 or 6 digits
  const hexAlphaPattern = /^#([0-9A-Fa-f]{8})$/; // 8 digits with alpha
  const rgbPattern = /^rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\)$/;
  const rgbaPattern = /^rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*[\d.]+\s*\)$/;
  const namedColors = [
    'red',
    'blue',
    'green',
    'yellow',
    'black',
    'white',
    'gray',
    'grey',
    'orange',
    'purple',
    'pink',
    'brown',
    'cyan',
    'magenta',
  ];

  return (
    hexPattern.test(color) ||
    hexAlphaPattern.test(color) ||
    rgbPattern.test(color) ||
    rgbaPattern.test(color) ||
    namedColors.includes(color.toLowerCase())
  );
};

/**
 * Safely parses a numeric value with bounds checking.
 * @param {string|number} value - Value to parse.
 * @param {number} defaultValue - Default value if parsing fails.
 * @param {number} min - Minimum allowed value.
 * @param {number} max - Maximum allowed value.
 * @returns {number} Parsed and bounded value.
 */
export const safeParseNumber = (
  value,
  defaultValue,
  min = -Infinity,
  max = Infinity,
) => {
  const parsed = Number(value);
  if (isNaN(parsed)) {
    return defaultValue;
  }
  return Math.max(min, Math.min(max, parsed));
};

/**
 * Extracts an option value from a path query string.
 * @param {Array<string>} splitPaths - Path string split by pipe character.
 * @param {string} optionName - Name of the option to extract.
 * @returns {string|undefined} Option value or undefined if not found.
 */
export const getInlineOption = (splitPaths, optionName) => {
  const found = splitPaths.find((x) => x.startsWith(`${optionName}:`));
  return found ? found.replace(`${optionName}:`, '') : undefined;
};

/**
 * Draws a list of coordinates onto a canvas and styles the resulting path.
 * @param {CanvasRenderingContext2D} ctx - Canvas context object.
 * @param {Array<Array<number>>} path - List of coordinate pairs.
 * @param {object} query - Request query parameters.
 * @param {string} pathQuery - Path query parameter string.
 * @param {number} z - Map zoom level.
 * @returns {void}
 */
export const drawPath = (ctx, path, query, pathQuery, z) => {
  if (!path || path.length < 2) {
    return;
  }

  const splitPaths = pathQuery.split('|');

  // Start the path - transform coordinates to pixels on canvas and draw lines between points
  ctx.beginPath();

  for (const [i, pair] of path.entries()) {
    const px = precisePx(pair, z);
    if (i === 0) {
      ctx.moveTo(px[0], px[1]);
    } else {
      ctx.lineTo(px[0], px[1]);
    }
  }

  // Check if first coordinate matches last coordinate (closed path)
  if (
    path[0][0] === path[path.length - 1][0] &&
    path[0][1] === path[path.length - 1][1]
  ) {
    ctx.closePath();
  }

  // --- FILL Logic ---
  const inlineFill = getInlineOption(splitPaths, 'fill');
  const pathHasFill = inlineFill !== undefined;

  if (query.fill !== undefined || pathHasFill) {
    let fillColor;

    if (pathHasFill) {
      fillColor = inlineFill;
    } else if ('fill' in query) {
      fillColor = query.fill || CONSTANTS.DEFAULT_FILL_COLOR;
    } else {
      fillColor = CONSTANTS.DEFAULT_FILL_COLOR;
    }

    // Validate color before using
    if (isValidColor(fillColor)) {
      ctx.fillStyle = fillColor;
      ctx.fill();
    } else {
      console.warn(`Invalid fill color: ${fillColor}, using default`);
      ctx.fillStyle = CONSTANTS.DEFAULT_FILL_COLOR;
      ctx.fill();
    }
  }

  // --- WIDTH & BORDER Logic ---
  const inlineWidth = getInlineOption(splitPaths, 'width');
  const pathHasWidth = inlineWidth !== undefined;
  const inlineBorder = getInlineOption(splitPaths, 'border');
  const inlineBorderWidth = getInlineOption(splitPaths, 'borderwidth');
  const pathHasBorder = inlineBorder !== undefined;

  // Parse line width with validation
  let lineWidth = CONSTANTS.DEFAULT_LINE_WIDTH;
  if (pathHasWidth) {
    lineWidth = safeParseNumber(
      inlineWidth,
      CONSTANTS.DEFAULT_LINE_WIDTH,
      0,
      CONSTANTS.MAX_LINE_WIDTH,
    );
  } else if ('width' in query) {
    lineWidth = safeParseNumber(
      query.width,
      CONSTANTS.DEFAULT_LINE_WIDTH,
      0,
      CONSTANTS.MAX_LINE_WIDTH,
    );
  }

  // Get border width with validation
  // Default: 10% of line width
  let borderWidth = lineWidth * CONSTANTS.DEFAULT_BORDER_WIDTH_RATIO;
  if (pathHasBorder && inlineBorderWidth) {
    borderWidth = safeParseNumber(
      inlineBorderWidth,
      borderWidth,
      0,
      CONSTANTS.MAX_BORDER_WIDTH,
    );
  } else if (query.borderwidth !== undefined) {
    borderWidth = safeParseNumber(
      query.borderwidth,
      borderWidth,
      0,
      CONSTANTS.MAX_BORDER_WIDTH,
    );
  }

  // Set rendering style for the start and end points of the path
  // https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/lineCap
  const validLineCaps = ['butt', 'round', 'square'];
  ctx.lineCap = validLineCaps.includes(query.linecap) ? query.linecap : 'butt';

  // Set rendering style for overlapping segments of the path with differing directions
  // https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/lineJoin
  const validLineJoins = ['miter', 'round', 'bevel'];
  ctx.lineJoin = validLineJoins.includes(query.linejoin)
    ? query.linejoin
    : 'miter';

  // The final border color, prioritized by inline over global query
  const finalBorder = pathHasBorder ? inlineBorder : query.border;

  // In order to simulate a border we draw the path two times with the first
  // being the wider border part.
  if (finalBorder !== undefined && borderWidth > 0) {
    // Validate border color
    if (isValidColor(finalBorder)) {
      // We need to double the desired border width and add it to the line width
      // in order to get the desired border on each side of the line.
      ctx.lineWidth = lineWidth + borderWidth * 2;
      ctx.strokeStyle = finalBorder;
      ctx.stroke();
    } else {
      console.warn(`Invalid border color: ${finalBorder}, skipping border`);
    }
  }

  // Set line width for the main stroke
  ctx.lineWidth = lineWidth;

  // --- STROKE Logic ---
  const inlineStroke = getInlineOption(splitPaths, 'stroke');
  const pathHasStroke = inlineStroke !== undefined;

  let strokeColor;
  if (pathHasStroke) {
    strokeColor = inlineStroke;
  } else if ('stroke' in query) {
    strokeColor = query.stroke;
  } else {
    strokeColor = CONSTANTS.DEFAULT_STROKE_COLOR;
  }

  // Validate stroke color
  if (isValidColor(strokeColor)) {
    ctx.strokeStyle = strokeColor;
  } else {
    console.warn(`Invalid stroke color: ${strokeColor}, using default`);
    ctx.strokeStyle = CONSTANTS.DEFAULT_STROKE_COLOR;
  }

  ctx.stroke();
};
