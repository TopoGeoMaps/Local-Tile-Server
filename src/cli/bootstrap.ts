'use strict';

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'path';
import { opts, packageJson } from './options.js';
import { startServer } from './start_server.js';
import { startWithInputFile } from './auto_config.js';

// ============================================================================
// Global Error Handlers - Prevent server crashes from unhandled errors
// ============================================================================

// Prevent unhandled promise rejections from crashing the server
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Promise Rejection at:', promise);
  console.error('Reason:', reason);
  // Don't exit - keep server running
});

// Prevent uncaught exceptions from crashing the server
process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  console.error('Stack:', error.stack);
  // Don't exit - keep server running
});

// ============================================================================
// Continue with normal startup
// ============================================================================

console.log(`Starting ${packageJson.name} v${packageJson.version}`);

fs.stat(path.resolve(opts.config), async (err, stats) => {
  if (err || !stats.isFile() || stats.size === 0) {
    let inputFile;
    if (opts.file) {
      inputFile = opts.file;
    } else if (opts.mbtiles) {
      inputFile = opts.mbtiles;
    }

    if (inputFile) {
      return startWithInputFile(inputFile);
    } else {
      // try to find in the cwd
      const files = await fsp.readdir(process.cwd());
      for (const filename of files) {
        if (filename.endsWith('.mbtiles') || filename.endsWith('.pmtiles')) {
          const inputFilesStats = await fsp.stat(filename);
          if (inputFilesStats.isFile() && inputFilesStats.size > 0) {
            inputFile = filename;
            break;
          }
        }
      }
      if (inputFile) {
        console.log(`No input file specified, using ${inputFile}`);
        return startWithInputFile(inputFile);
      } else {
        console.error(
          'ERROR: No .mbtiles or .pmtiles file found. Specify one with --file/--mbtiles or place it in the current working directory.',
        );
        process.exit(1);
      }
    }
  } else {
    console.log(`Using specified config file from ${opts.config}`);
    return startServer(opts.config, null);
  }
});
