'use strict';

import { server } from '../server.js';
import { opts } from './options.js';

/**
 * Starts the server with the given config path or inline config object.
 * @param {string|null} configPath Path to the config.json file, or null if using an inline config.
 * @param {object|null} config Inline config object, or null if using configPath.
 * @returns {Promise<object>} A promise that resolves to the running server.
 */
export function startServer(configPath, config) {
  let publicUrl = opts.public_url;
  if (publicUrl && publicUrl.lastIndexOf('/') !== publicUrl.length - 1) {
    publicUrl += '/';
  }
  // Determine allowedHosts: config > env > default '*'
  let allowedHosts = '*';
  if (
    config &&
    config.options &&
    typeof config.options.allowedHosts !== 'undefined'
  ) {
    allowedHosts = String(config.options.allowedHosts).trim();
  } else if (process.env.TILESERVER_GL_ALLOWED_HOSTS) {
    allowedHosts = String(process.env.TILESERVER_GL_ALLOWED_HOSTS).trim();
  }
  // Log warning if insecure defaults
  if (
    (allowedHosts === '*' ||
      allowedHosts === '' ||
      typeof allowedHosts === 'undefined') &&
    !publicUrl
  ) {
    console.warn(
      '[SECURITY WARNING] Host header poisoning mitigation is NOT enabled.',
    );
    console.warn(
      '  Response URLs may be built from untrusted Host/X-Forwarded-* headers.',
    );
    console.warn(
      '  For production, set --public_url or allowedHosts in config/options or TILESERVER_GL_ALLOWED_HOSTS env.',
    );
  }
  return server({
    configPath,
    config,
    bind: opts.bind,
    port: opts.port,
    cors: opts.cors,
    verbose: opts.verbose,
    silent: opts.silent,
    logFile: opts.log_file,
    logFormat: opts.log_format,
    fetchTimeout: opts.fetchTimeout,
    publicUrl,
    allowedHosts,
    ignoreMissingFiles: opts.ignoreMissingFiles,
    metrics: opts.metrics || process.env.TILESERVER_GL_METRICS === 'true',
    metricsPort: (() => {
      const port = parseInt(process.env.METRICS_PORT, 10);
      return !isNaN(port) && port > 0 ? port : 9090;
    })(),
  });
}
