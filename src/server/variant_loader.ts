'use strict';

import fs from 'node:fs';
import path from 'path';
import { fileURLToPath } from 'url';

export const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const packageJson = JSON.parse(
  fs.readFileSync(__dirname + '/../../package.json', 'utf8'),
);

export const isLight = packageJson.name.slice(-6) === '-light';

export const { serve_rendered } = await import(
  `${!isLight ? `../serve_rendered.js` : `../serve_light.js`}`
);
