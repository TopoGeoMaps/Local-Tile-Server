'use strict';

// Thin wrapper so `npm run start --port 6010` works cross-platform: npm turns
// `--port 6010` into the env var `npm_config_port`, which we forward to the
// server as `-p`. Falls back to the server's own default (6010) when unset.

import { spawnSync } from 'node:child_process';

// npm only reliably sets npm_config_port from `--port=6500` (equals sign).
// With the space-separated form (`--port 6500`), npm treats `--port` as a
// boolean flag and leaves "6500" as a stray positional arg instead - so we
// also fall back to scanning argv for a bare numeric token.
const fromEnv = process.env.npm_config_port;
const fromArgv = process.argv.slice(2).find((a) => /^\d+$/.test(a));
const port = fromEnv && /^\d+$/.test(fromEnv) ? fromEnv : fromArgv;

const args = ['dist/main.js', ...(port ? ['-p', port] : [])];

const result = spawnSync(process.execPath, args, { stdio: 'inherit' });
process.exit(result.status ?? 1);
