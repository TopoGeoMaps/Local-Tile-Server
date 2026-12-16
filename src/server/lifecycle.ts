'use strict';

import { serve_data } from '../serve_data.js';
import { clearPMtilesCache } from '../data-sources/pmtiles/index.js';
import { isLight, serve_rendered } from './variant_loader.js';
import { start } from './app.js';

/**
 * Stop the server gracefully
 * @param {string} signal Name of the received signal
 * @returns {void}
 */
function stopGracefully(signal) {
  console.log(`Caught signal ${signal}, stopping gracefully`);
  process.exit();
}

/**
 * Registers a process signal handler once.
 * @param {string} signal Name of the process signal.
 * @returns {void}
 */
function registerSignalHandler(signal) {
  if (!process.listeners(signal).includes(stopGracefully)) {
    process.on(signal, stopGracefully);
  }
}

/**
 * Starts and manages the server
 * @param {object} opts - Configuration options for the server.
 * @returns {Promise<object>} - A promise that resolves to the running server
 */
export async function server(opts) {
  const running = await start(opts);
  let reloading = false;
  let pendingReload = false;

  running.startupPromise.catch((err) => {
    console.error(err.message);
    process.exit(1);
  });

  registerSignalHandler('SIGINT');
  registerSignalHandler('SIGTERM');

  const reload = async () => {
    if (reloading) {
      pendingReload = true;
      console.log('Reload already in progress, queueing another refresh');
      return;
    }

    reloading = true;
    let reloadAgain = true;

    try {
      while (reloadAgain) {
        reloadAgain = false;
        pendingReload = false;
        await new Promise<void>((resolve, reject) => {
          (running.server as any).shutdown((err: any) => {
            if (err) {
              reject(err);
              return;
            }
            resolve();
          });
        });
        if (running.metricsServer) {
          await new Promise<void>((resolve) =>
            running.metricsServer.close(() => resolve()),
          );
        }
        await running.cleanup();
        await serve_data.clear(running.serving.data);
        if (!isLight) {
          await serve_rendered.clear(running.serving.rendered);
        }
        clearPMtilesCache();

        const restarted = await start(opts);
        running.server = restarted.server;
        running.app = restarted.app;
        running.startupPromise = restarted.startupPromise;
        running.serving = restarted.serving;
        running.cleanup = restarted.cleanup;
        running.metricsServer = restarted.metricsServer;
        await running.startupPromise;
        reloadAgain = pendingReload;
      }
    } finally {
      reloading = false;
    }
  };

  process.on('SIGHUP', (signal) => {
    console.log(`Caught signal ${signal}, refreshing`);
    console.log('Stopping server and reloading config');

    reload().catch((err) => {
      console.error(err.message);
      process.exit(1);
    });
  });
  return running;
}
