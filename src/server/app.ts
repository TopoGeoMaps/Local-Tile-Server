'use strict';

import fs from 'node:fs';
import clone from 'clone';
import cors from 'cors';
import enableShutdown from 'http-shutdown';
import express from 'express';
import morgan from 'morgan';
import { serve_data } from '../serve_data.js';
import { serve_style } from '../serve_style.js';
import { serve_font } from '../serve_font.js';
import {
  __dirname,
  packageJson,
  isLight,
  serve_rendered,
} from './variant_loader.js';
import {
  loadConfig,
  resolveOptions,
  loadAvailableIcons,
  loadDataDecorator,
} from './config.js';
import { createAddStyle } from './add_style.js';
import { watchStyles } from './style_watcher.js';
import { registerTileJsonRoutes } from './routes/tilejson.js';
import { registerTemplateRoutes } from './routes/templates.js';
import { registerHealthRoute } from './routes/health.js';
import { startMetricsServer } from './metrics_server.js';
import { setupDevLiveReload } from './dev_live_reload.js';

/**
 *  Starts the server.
 * @param {object} opts - Configuration options for the server.
 * @returns {Promise<object>} - A promise that resolves to the server object.
 */
export async function start(opts) {
  let metricsModule = null;
  console.log('Starting server');

  const app = express().disable('x-powered-by');
  setupDevLiveReload(app, __dirname);
  const serving = {
    styles: {},
    rendered: {},
    data: {},
    fonts: {},
  };
  let cleanup = async () => {};

  app.enable('trust proxy');

  // Import metrics module early if enabled, so middleware doesn't miss requests
  if (opts.metrics) {
    try {
      const m = await import('../metrics.js');
      metricsModule = m;
    } catch (err) {
      console.warn(`[metrics] Failed to import metrics module: ${err.message}`);
    }
  }

  // Prometheus HTTP metrics middleware (only register if metrics enabled)
  if (opts.metrics) {
    app.use((req, res, next) => {
      const start = process.hrtime.bigint();
      res.on('finish', () => {
        const route = req.route?.path ?? '<unknown>';
        const durationSec = Number(process.hrtime.bigint() - start) / 1e9;
        metricsModule.httpRequestsTotal.inc({
          method: req.method,
          route,
          status_code: String(res.statusCode),
        });
        metricsModule.httpRequestDuration.observe(
          { method: req.method, route, status_code: String(res.statusCode) },
          durationSec,
        );
      });
      next();
    });
  }

  if (process.env.NODE_ENV !== 'test') {
    const defaultLogFormat =
      process.env.NODE_ENV === 'production' ? 'tiny' : 'dev';
    const logFormat = opts.logFormat || defaultLogFormat;
    app.use(
      morgan(logFormat, {
        stream: opts.logFile
          ? fs.createWriteStream(opts.logFile, { flags: 'a' })
          : process.stdout,
        skip: (req, res) =>
          opts.silent && (res.statusCode === 200 || res.statusCode === 304),
      }),
    );
  }

  const { config, configPath } = loadConfig(opts);
  const { options, paths } = resolveOptions(config, configPath, __dirname);

  const startupPromises = [];

  // Load all available icons into a settings object
  startupPromises.push(loadAvailableIcons(paths));

  await loadDataDecorator(options, paths);

  const data = clone(config.data || {});

  if (opts.cors) {
    app.use(cors());
  }

  app.use('/data/', serve_data.init(options, serving.data, opts));
  app.use('/files/', express.static(paths.files));
  app.use('/styles/', serve_style.init(options, serving.styles, opts));
  if (!isLight) {
    startupPromises.push(
      serve_rendered.init(options, serving.rendered, opts).then((sub) => {
        app.use('/styles/', sub);
      }),
    );
  }

  const addStyle = createAddStyle({
    options,
    serving,
    data,
    opts,
    isLight,
    serve_rendered,
    startupPromises,
  });

  // Collect style loading promises separately
  const stylePromises = [];
  for (const id of Object.keys(config.styles || {})) {
    // eslint-disable-next-line security/detect-object-injection -- id is from Object.keys of config.styles
    const item = config.styles[id];
    if (!item.style || item.style.length === 0) {
      console.log(`Missing "style" property for ${id}`);
      continue;
    }
    stylePromises.push(addStyle(id, item, true, true));
    // Pre-initialize error counter for this style so metric appears in output
    if (metricsModule) {
      metricsModule.tileErrorsTotal.inc({ type: 'rendered', name: id }, 0);
    }
  }

  // Wait for styles to finish loading, then load data sources
  // This ensures data sources added by styles are included
  startupPromises.push(
    Promise.all(stylePromises).then(() => {
      const dataLoadPromises = [];
      for (const id of Object.keys(data)) {
        // eslint-disable-next-line security/detect-object-injection -- id is from Object.keys of data config
        const item = data[id];

        if (!item.pmtiles && !item.mbtiles) {
          console.log(
            `Missing "pmtiles" or "mbtiles" property for ${id} data source`,
          );
          continue;
        }

        dataLoadPromises.push(
          serve_data.add(options, serving.data, item, id, opts),
        );
      }
      return Promise.all(dataLoadPromises);
    }),
  );

  startupPromises.push(
    serve_font(options, serving.fonts, opts).then((sub) => {
      app.use('/', sub);
    }),
  );

  const watcherCleanup = watchStyles({
    options,
    serving,
    isLight,
    serve_rendered,
    addStyle,
  });
  if (watcherCleanup) {
    cleanup = watcherCleanup;
  }

  registerTileJsonRoutes(app, { serving, opts, options });
  registerTemplateRoutes(app, {
    options,
    paths,
    opts,
    packageJson,
    isLight,
    serving,
    __dirname,
  });

  const startupPromise = registerHealthRoute(app, startupPromises);

  const server = app.listen(
    process.env.PORT || opts.port,
    process.env.BIND || opts.bind,
    function () {
      const addressInfo = this.address();

      if (!addressInfo) {
        console.error('Failed to bind to port');
        return;
      }

      let address = addressInfo.address;
      if (address.indexOf('::') === 0) {
        address = `[${address}]`; // literal IPv6 address
      }
      console.log(`Listening at http://${address}:${addressInfo.port}/`);
    },
  );

  // Handle server errors
  server.on('error', (err: NodeJS.ErrnoException) => {
    const port = process.env.PORT || opts.port;
    if (err.code === 'EADDRINUSE') {
      console.error(`ERROR: Port ${port} is already in use.`);
      console.error(`Please choose a different port with -p or --port option.`);
      process.exit(1);
    } else if (err.code === 'EACCES') {
      console.error(`ERROR: Permission denied to bind to port ${port}.`);
      console.error(
        `Try using a port number above 1024 or run with appropriate permissions.`,
      );
      process.exit(1);
    } else {
      console.error('Server error:', err.message);
      process.exit(1);
    }
  });

  // add server.shutdown() to gracefully stop serving
  enableShutdown(server);

  // Prometheus metrics server (separate port, opt-in)
  const metricsServer = await startMetricsServer(opts, metricsModule);

  return {
    app,
    server,
    startupPromise,
    serving,
    cleanup,
    metricsServer,
  };
}
