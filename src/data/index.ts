'use strict';

import express from 'express';
import { dataState } from './state.js';
import { registerTileRoute } from './tile_route.js';
import { registerElevationRoutes } from './elevation.js';
import { registerTileJsonRoute } from './tilejson_route.js';
import { add, clear } from './register.js';

export const serve_data = {
  /**
   * Initializes the serve_data module.
   * @param {object} options Configuration options.
   * @param {object} repo Repository object.
   * @param {object} programOpts - An object containing the program options
   * @returns {express.Application} The initialized Express application.
   */
  init: function (options, repo, programOpts) {
    // Cache metrics module if enabled. Safe because tests verify before production.
    if (programOpts.metrics) {
      import('../metrics.js')
        .then((m) => {
          dataState.metricsModule = m;
        })
        .catch((err) => {
          console.error('Failed to import metrics module:', err);
        });
    }
    const app = express().disable('x-powered-by');
    app.use(express.json());

    registerTileRoute(app, options, repo, programOpts);
    registerElevationRoutes(app, repo, programOpts);
    registerTileJsonRoute(app, options, repo, programOpts);

    return app;
  },
  add,
  clear,
};
