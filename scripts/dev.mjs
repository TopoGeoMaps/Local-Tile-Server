'use strict';

// Same port-override handling as scripts/start.mjs, but for `npm run dev`
// (spawns `tsx watch` instead of running the compiled dist/main.js directly).
// Defaults to port 6010 when no --port override is given.

import { spawnSync } from 'node:child_process';

const DEFAULT_DEV_PORT = '6010';

const fromEnv = process.env.npm_config_port;
const fromArgv = process.argv.slice(2).find((a) => /^\d+$/.test(a));
const port =
  (fromEnv && /^\d+$/.test(fromEnv) ? fromEnv : fromArgv) ?? DEFAULT_DEV_PORT;

const result = spawnSync(
  process.execPath,
  ['node_modules/tsx/dist/cli.mjs', 'watch', 'src/main.ts', '-p', port],
  {
    stdio: 'inherit',
    env: { ...process.env, NODE_ENV: 'development' },
  },
);
process.exit(result.status ?? 1);
