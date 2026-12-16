'use strict';

import express from 'express';

/**
 * Starts the optional, opt-in Prometheus metrics server on a separate port.
 * @param {object} opts Program options.
 * @param {object|null} metricsModule The loaded metrics module, or null if metrics are disabled/failed to load.
 * @returns {Promise<object|null>} The metrics server instance, or null if not started.
 */
export async function startMetricsServer(opts: any, metricsModule: any) {
  if (!opts.metrics || !metricsModule) {
    return null;
  }

  let metricsServer: any = null;
  try {
    const metricsApp = express();
    metricsApp.get('/metrics', async (_req, res) => {
      res.set('Content-Type', metricsModule.registry.contentType);
      res.end(await metricsModule.registry.metrics());
    });
    await new Promise<void>((resolve) => {
      metricsServer = metricsApp.listen(opts.metricsPort, '127.0.0.1');
      metricsServer.once('error', (err: any) => {
        console.warn(
          `[metrics] Failed to start metrics server: ${err.message}`,
        );
        resolve(); // don't crash — metrics are non-critical
      });
      metricsServer.once('listening', resolve);
    });
    console.log(
      `Prometheus metrics available at http://localhost:${opts.metricsPort}/metrics`,
    );
  } catch (err) {
    console.warn(`[metrics] Failed to initialize metrics: ${err.message}`);
  }

  return metricsServer;
}
