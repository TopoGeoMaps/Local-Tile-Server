'use strict';

import path from 'path';
import { spawn } from 'child_process';
import livereload from 'livereload';
import connectLivereload from 'connect-livereload';

/**
 * Spawns `sass --watch` for the SCSS source so saved changes get recompiled
 * to `public/resources/index.css` automatically, which LiveReload then
 * picks up. Dev-only, mirrors `npm run watch:scss`.
 * @param {string} __dirname Directory of the server module (for resolving public/ assets).
 * @returns {void}
 */
function watchScss(__dirname) {
  const root = path.join(__dirname, '../..');
  const scssEntry = path.join(root, 'public/scss/index.scss');
  const cssOut = path.join(root, 'public/resources/index.css');

  const sassBin = path.join(root, 'node_modules/sass/sass.js');
  const child = spawn(
    process.execPath,
    [sassBin, '--watch', `${scssEntry}:${cssOut}`, '--no-source-map'],
    { stdio: 'inherit' },
  );
  child.on('error', (err) => {
    console.warn(`[dev] Failed to start SCSS watcher: ${err.message}`);
  });
}

/**
 * Wires up browser live-reload for local development: injects the
 * LiveReload client script into every HTML response and watches
 * `public/resources` (CSS, JS, images) so saved changes apply instantly -
 * CSS is hot-swapped without a full page reload, everything else reloads
 * the page. No-op unless NODE_ENV=development (set by `npm run dev`).
 * @param {express.Application} app Express application.
 * @param {string} __dirname Directory of the server module (for resolving public/ assets).
 * @returns {void}
 */
export function setupDevLiveReload(app, __dirname) {
  if (process.env.NODE_ENV !== 'development') {
    return;
  }

  const publicDir = path.join(__dirname, '../../public/resources');

  app.use(connectLivereload());

  const server = livereload.createServer({
    exts: ['css', 'js', 'png', 'jpg', 'svg'],
    delay: 100,
  });
  server.watch(publicDir);
  console.log(`[dev] Live reload watching: ${publicDir}`);

  watchScss(__dirname);
}
