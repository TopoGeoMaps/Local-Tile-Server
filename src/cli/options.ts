'use strict';

import fs from 'node:fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { program } from 'commander';

export const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const packageJson = JSON.parse(
  fs.readFileSync(__dirname + '/../../package.json', 'utf8'),
);

// Legacy-arg shim: `tileserver-gl some.mbtiles` -> `tileserver-gl --mbtiles some.mbtiles`
const args = process.argv;
if (args.length >= 3 && args[2][0] !== '-') {
  args.splice(2, 0, '--mbtiles');
}

program
  .description('tileserver-gl startup options')
  .usage('tileserver-gl [mbtiles] [options]')
  .option(
    '--file <file>',
    'MBTiles or PMTiles file (local path, http(s)://, or s3:// URL)\n' +
      '\t                  ignored if the configuration file is also specified',
  )
  .option(
    '--mbtiles <file>',
    '(DEPRECIATED) MBTiles file\n' +
      '\t                  ignored if file is also specified' +
      '\t                  ignored if the configuration file is also specified',
  )
  .option(
    '-c, --config <file>',
    'Configuration file [config.json]',
    'config.json',
  )
  .option('-b, --bind <address>', 'Bind address')
  .option(
    '-p, --port <port>',
    'Port [8080]',
    (value) => parseInt(value, 10),
    8080,
  )
  .option('-C|--no-cors', 'Disable Cross-origin resource sharing headers')
  .option(
    '-u|--public_url <url>',
    'Enable exposing the server on subpaths, not necessarily the root of the domain',
  )
  .option(
    '-V, --verbose [level]',
    'More verbose output (level 1-3)\n' +
      '\t-V, --verbose, -V 1, or --verbose 1: Important operations\n' +
      '\t-V 2 or --verbose 2: Detailed operations\n' +
      '\t-V 3 or --verbose 3: All requests and debug info',
    (value: string | boolean) => {
      // If no value provided, return 1 (boolean true case)
      if (typeof value !== 'string') return 1;
      // Parse the numeric value
      const level = parseInt(value, 10);
      // Validate level is between 1-3
      return isNaN(level) ? 1 : Math.min(Math.max(level, 1), 3);
    },
  )
  .option(
    '--fetch-timeout <ms>',
    'External fetch timeout in milliseconds for renderer HTTP requests (default 15000)',
    (value) => {
      const v = parseInt(value, 10);
      return isNaN(v) ? 15000 : v;
    },
  )
  .option('-s, --silent', 'Less verbose output')
  .option('-l|--log_file <file>', 'output log file (defaults to standard out)')
  .option(
    '-f|--log_format <format>',
    'define the log format:  https://github.com/expressjs/morgan#morganformat-options',
  )
  .option(
    '--ignore-missing-files',
    'Continue startup even if configured mbtiles/pmtiles files are missing',
  )
  .option(
    '--metrics',
    'Enable Prometheus metrics endpoint (env: TILESERVER_GL_METRICS)',
  )
  .version(packageJson.version, '-v, --version');
program.parse(process.argv);

export const opts = program.opts();
