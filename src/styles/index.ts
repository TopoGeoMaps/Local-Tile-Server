'use strict';

import express from 'express';
import { stylesState } from './state.js';
import { registerStyleRoute } from './style_route.js';
import { registerSpriteRoute } from './sprite_route.js';
import { remove, add } from './register.js';

export const serve_style = {
  /**
   * Initializes the serve_style module.
   * @param {object} options Configuration options.
   * @param {object} repo Repository object.
   * @param {object} programOpts - An object containing the program options.
   * @returns {express.Application} The initialized Express application.
   */
  init: function (options, repo, programOpts) {
    // Cache metrics module if enabled. Safe because tests verify before production.
    if (programOpts.metrics) {
      import('../metrics.js')
        .then((m) => {
          stylesState.metricsModule = m;
        })
        .catch((err) => {
          console.error('Failed to import metrics module:', err);
        });
    }
    const app = express().disable('x-powered-by');

    registerStyleRoute(app, repo, programOpts);
    registerSpriteRoute(app, repo, programOpts);

    return app;
  },
  remove,
  add,
};
