'use strict';

/**
 * Shared mutable state for the data module: the lazily-imported metrics
 * module, written by `index.js` (init) and read by `tile_route.js`.
 */
export const dataState = {
  metricsModule: null,
};
