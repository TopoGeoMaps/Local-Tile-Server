'use strict';

import fs from 'node:fs';
import path from 'path';
import { fileURLToPath } from 'url';

const packageJson = JSON.parse(
  fs.readFileSync(
    path.dirname(fileURLToPath(import.meta.url)) + '/../../package.json',
    'utf8',
  ),
);

const isLight = packageJson.name.slice(-6) === '-light';

export const { serve_rendered } = await import(
  `${!isLight ? `../serve_rendered.js` : `../serve_light.js`}`
);
