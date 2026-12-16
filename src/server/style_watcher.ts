'use strict';

import fs from 'node:fs';
import path from 'path';
import chokidar from 'chokidar';
import { serve_style } from '../serve_style.js';

/**
 * Scans `options.paths.styles` for style JSON files, loads them all as styles,
 * and watches the directory for changes, reloading styles as they change.
 * Only active when `options.serveAllStyles` is set.
 * @param {object} ctx Shared server context.
 * @param {object} ctx.options Configuration options.
 * @param {object} ctx.serving The `serving` registry (styles/rendered/data/fonts).
 * @param {boolean} ctx.isLight Whether running the "-light" variant.
 * @param {object} ctx.serve_rendered The serve_rendered module (real or light stub).
 * @param {(id: string, item: object, allowMoreData: boolean, reportFonts: boolean) => Promise<boolean>} ctx.addStyle The addStyle function created by `add_style.js`.
 * @returns {(() => Promise<void>)|undefined} A cleanup function to close the watcher, if `serveAllStyles` is enabled.
 */
export function watchStyles(ctx) {
  const { options, serving, isLight, serve_rendered, addStyle } = ctx;

  if (!options.serveAllStyles) {
    return undefined;
  }

  fs.readdir(options.paths.styles, { withFileTypes: true }, (err, files) => {
    if (err) {
      return;
    }
    for (const file of files) {
      if (file.isFile() && path.extname(file.name).toLowerCase() == '.json') {
        const id = path.basename(file.name, '.json');
        const item = {
          style: file.name,
        };
        addStyle(id, item, false, false);
      }
    }
  });

  const watcher = chokidar.watch(path.join(options.paths.styles, '*.json'), {});
  const cleanup = async () => {
    await watcher.close();
  };
  watcher.on('all', (eventType, filename) => {
    if (filename) {
      const id = path.basename(filename, '.json');
      console.log(`Style "${id}" changed, updating...`);

      serve_style.remove(serving.styles, id);
      if (!isLight) {
        serve_rendered.remove(serving.rendered, id);
      }

      if (eventType == 'add' || eventType == 'change') {
        const item = {
          style: filename,
        };
        addStyle(id, item, false, false);
      }
    }
  });

  return cleanup;
}
