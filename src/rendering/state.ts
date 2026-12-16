'use strict';

/**
 * Shared mutable state for the rendering module, populated by `app.js` (init)
 * and `style_registration.js` (add), and read by `renderer_pool.js` and
 * `respond_image.js`. Kept as a single object so all importers share the
 * same live reference.
 */
export const renderState = {
  existingFonts: {},
  metricsModule: null,
  maxScaleFactor: 2,
};
