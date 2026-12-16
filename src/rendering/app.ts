'use strict';

import express from 'express';
import clone from 'clone';
import { parse as secureParse } from 'secure-json-parse';
import { listFonts, getTileUrls } from '../utils/index.js';
import { renderState } from './state.js';
import { getSecureMergedParams } from './static_params.js';
import { handleStaticRequest } from './static_handler.js';
import { handleTileRequest } from './tile_handler.js';

/**
 * Initializes the serve_rendered module.
 * @param {object} options Configuration options.
 * @param {object} repo Repository object.
 * @param {object} programOpts - An object containing the program options.
 * @returns {Promise<express.Application>} A promise that resolves to the Express app.
 */
export async function init(options, repo, programOpts) {
  const {
    verbose,
    tileSize: defailtTileSize = 256,
    allowedHosts,
  } = programOpts;
  renderState.maxScaleFactor = Math.min(
    Math.floor(options.maxScaleFactor || 3),
    9,
  );
  const app = express().disable('x-powered-by');

  app.post(`/:id{/:p1}/:p2/:p3/:p4{@:scale}{.:format}`, (req, res, next) => {
    const { p1, p2 } = req.params;
    const requestType =
      (!p1 && p2 === 'static') || (p1 === 'static' && p2 === 'raw')
        ? 'static'
        : 'tile';

    if (requestType === 'tile') {
      return res.status(405).send('Method Not Allowed');
    }
    next();
  });
  app.use(
    express.json({
      limit: '5mb',
      verify: (req, res, buf) => {
        try {
          secureParse(buf.toString());
        } catch (err: any) {
          const error: any = new Error(
            `Invalid JSON or forbidden key detected: ${err.message}`,
          );
          error.status = 400;
          throw error;
        }
      },
    }),
  );

  app.use((req, res, next) => {
    if (req.method === 'POST' && req.body) {
      try {
        const merged = getSecureMergedParams(req.query, req.body);
        Object.defineProperty(req, 'query', {
          value: merged,
          configurable: true,
          enumerable: true,
          writable: true,
        });
      } catch (err) {
        return res.status(400).send(err.message);
      }
    }
    next();
  });

  const renderHandler = async (req, res, next) => {
    try {
      const { p1, p2, id, p3, p4, scale, format } = req.params;
      const requestType =
        (!p1 && p2 === 'static') || (p1 === 'static' && p2 === 'raw')
          ? 'static'
          : 'tile';

      if (verbose >= 3) {
        console.log(
          `Handling rendered %s request for: /styles/%s%s/%s/%s/%s%s.%s`,
          requestType,
          String(id).replace(/\n|\r/g, ''),
          p1 ? '/' + String(p1).replace(/\n|\r/g, '') : '',
          String(p2).replace(/\n|\r/g, ''),
          String(p3).replace(/\n|\r/g, ''),
          String(p4).replace(/\n|\r/g, ''),
          scale ? '@' + String(scale).replace(/\n|\r/g, '') : '',
          String(format).replace(/\n|\r/g, ''),
        );
      }

      if (requestType === 'static') {
        if (options.serveStaticMaps !== false) {
          return handleStaticRequest(
            options,
            repo,
            req,
            res,
            next,
            renderState.maxScaleFactor,
          );
        }
        return res.sendStatus(404);
      }

      return handleTileRequest(
        options,
        repo,
        req,
        res,
        next,
        renderState.maxScaleFactor,
        defailtTileSize,
      );
    } catch (e) {
      console.log(e);
      return next(e);
    }
  };

  // Bind both GET and POST to the main handler
  const routePattern = `/:id{/:p1}/:p2/:p3/:p4{@:scale}{.:format}`;
  app.get(routePattern, renderHandler);
  app.post(routePattern, renderHandler);

  /**
   * Handles requests for rendered tilejson endpoint.
   * @param {object} req - Express request object.
   * @param {object} res - Express response object.
   * @param {object} next - Express next middleware function.
   * @param {string} req.params.id - The id of the tilejson
   * @param {string} [req.params.tileSize] - The size of the tile, if specified.
   * @returns {void}
   */
  app.get('{/:tileSize}/:id.json', (req, res, next) => {
    const item = repo[req.params.id];
    if (!item) {
      return res.sendStatus(404);
    }
    const tileSize = parseInt(req.params.tileSize, 10) || undefined;
    if (verbose >= 3) {
      console.log(
        `Handling rendered tilejson request for: /styles/%s%s.json`,
        req.params.tileSize
          ? String(req.params.tileSize).replace(/\n|\r/g, '') + '/'
          : '',
        String(req.params.id).replace(/\n|\r/g, ''),
      );
    }
    const info = clone(item.tileJSON);
    info.tileSize = tileSize != undefined ? tileSize : 256;
    info.tiles = getTileUrls(
      req,
      info.tiles,
      `styles/${req.params.id}`,
      tileSize,
      info.format,
      item.publicUrl,
      undefined,
      allowedHosts,
    );
    return res.send(info);
  });

  const fonts = await listFonts(options.paths.fonts);
  Object.assign(renderState.existingFonts, fonts);
  return app;
}
