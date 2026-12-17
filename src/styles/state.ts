'use strict';

/**
 * Shared mutable state for the styles module: the lazily-imported metrics
 * module, written by `index.js` (init) and read by `style_route.js`.
 */
export const stylesState = {
  metricsModule: null,
};
