'use strict';

import {
  allowedSpriteScales,
  allowedSpriteFormats,
  readFile,
} from '../utils/index.js';

/**
 * Registers the sprite serving route on the given app.
 * @param {express.Application} app Express application.
 * @param {object} repo Repository object.
 * @param {object} programOpts Program options.
 * @returns {void}
 */
export function registerSpriteRoute(app, repo, programOpts) {
  const { verbose } = programOpts;

  /**
   * Handles GET requests for sprite images and JSON files.
   * @param {express.Request} req - Express request object.
   * @param {express.Response} res - Express response object.
   * @param {express.NextFunction} next - Express next function.
   * @param {string} req.params.id - ID of the sprite.
   * @param {string} [req.params.spriteID='default'] - ID of the specific sprite image, defaults to 'default'.
   * @param {string} [req.params.scale] - Scale of the sprite image, defaults to ''.
   * @param {string} req.params.format - Format of the sprite file, 'png' or 'json'.
   * @returns {Promise<void>}
   */
  app.get(
    `/:id/sprite{/:spriteID}{@:scale}{.:format}`,
    async (req, res, next) => {
      const { spriteID = 'default', id, format, scale } = req.params;
      const sanitizedId = String(id).replace(/\n|\r/g, '');
      const sanitizedScale = scale ? String(scale).replace(/\n|\r/g, '') : '';
      const sanitizedSpriteID = String(spriteID).replace(/\n|\r/g, '');
      const sanitizedFormat = format
        ? '.' + String(format).replace(/\n|\r/g, '')
        : '';
      if (verbose >= 1) {
        console.log(
          `Handling sprite request for: /styles/%s/sprite/%s%s%s`,
          sanitizedId,
          sanitizedSpriteID,
          sanitizedScale,
          sanitizedFormat,
        );
      }
      // eslint-disable-next-line security/detect-object-injection -- id is route parameter from URL
      const item = repo[id];
      const validatedFormat = allowedSpriteFormats(format);
      if (!item || !validatedFormat) {
        if (verbose >= 1)
          console.error(
            `Sprite item or format not found for: /styles/%s/sprite/%s%s%s`,
            sanitizedId,
            sanitizedSpriteID,
            sanitizedScale,
            sanitizedFormat,
          );
        return res.sendStatus(404);
      }
      const sprite = item.spritePaths.find((sprite) => sprite.id === spriteID);
      const spriteScale = allowedSpriteScales(scale);
      if (!sprite || spriteScale === null) {
        if (verbose >= 1)
          console.error(
            `Bad Sprite ID or Scale for: /styles/%s/sprite/%s%s%s`,
            sanitizedId,
            sanitizedSpriteID,
            sanitizedScale,
            sanitizedFormat,
          );
        return res.status(400).send('Bad Sprite ID or Scale');
      }

      const modifiedSince = req.get('if-modified-since');
      const cc = req.get('cache-control');
      if (modifiedSince && (!cc || cc.indexOf('no-cache') === -1)) {
        if (
          new Date(item.lastModified).getTime() ===
          new Date(modifiedSince).getTime()
        ) {
          return res.sendStatus(304);
        }
      }

      const sanitizedSpritePath = sprite.path.replace(/^(\.\.\/)+/, '');
      const filename = `${sanitizedSpritePath}${spriteScale}.${validatedFormat}`;
      if (verbose >= 1) console.log(`Loading sprite from: %s`, filename);
      try {
        const data = await readFile(filename);

        if (validatedFormat === 'json') {
          res.header('Content-type', 'application/json');
        } else if (validatedFormat === 'png') {
          res.header('Content-type', 'image/png');
        }
        if (verbose >= 1)
          console.log(
            `Responding with sprite data for /styles/%s/sprite/%s%s%s`,
            sanitizedId,
            sanitizedSpriteID,
            sanitizedScale,
            sanitizedFormat,
          );
        res.set({ 'Last-Modified': item.lastModified });
        return res.send(data);
      } catch (err) {
        if (verbose >= 1) {
          console.error(
            'Sprite load error: %s, Error: %s',
            filename,
            String(err),
          );
        }
        return res.sendStatus(404);
      }
    },
  );
}
