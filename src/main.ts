#!/usr/bin/env node

'use strict';
import os from 'os';

const envSize = parseInt(process.env.UV_THREADPOOL_SIZE || '', 10);
process.env.UV_THREADPOOL_SIZE = String(
  Math.ceil(Math.max(4, isNaN(envSize) ? os.cpus().length * 1.5 : envSize)),
);

// Dynamic import (not a static one) so the threadpool size above is set
// before any module that transitively loads sharp/mlgl's native addons.
await import('./cli/bootstrap.js');
