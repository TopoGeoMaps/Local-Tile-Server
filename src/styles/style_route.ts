'use strict';

import clone from 'clone';
import { fixUrl } from '../utils/index.js';
import { stylesState } from './state.js';

/**
 * Registers the style.json route on the given app.
 * @param {express.Application} app Express application.
 * @param {object} repo Repository object.
 * @param {object} programOpts Program options.
 * @returns {void}
 */
export function registerStyleRoute(app, repo, programOpts) {
  const { verbose, allowedHosts } = programOpts;

  /**
   * Handles requests for style.json files.
   * @param {express.Request} req - Express request object.
   * @param {express.Response} res - Express response object.
   * @param {express.NextFunction} next - Express next function.
   * @param {string} req.params.id - ID of the style.
   * @returns {Promise<void>}
   */
  app.get('/:id/style.json', (req, res, next) => {
    const { id } = req.params;
    if (verbose >= 1) {
      console.log(
        'Handling style request for: /styles/%s/style.json',
        String(id).replace(/\n|\r/g, ''),
      );
    }
    try {
      // eslint-disable-next-line security/detect-object-injection -- id is route parameter from URL
      const item = repo[id];
      if (!item) {
        return res.sendStatus(404);
      }
      const styleJSON_ = clone(item.styleJSON);
      for (const name of Object.keys(styleJSON_.sources)) {
        // eslint-disable-next-line security/detect-object-injection -- name is from Object.keys of style sources
        const source = styleJSON_.sources[name];
        source.url = fixUrl(req, source.url, item.publicUrl, allowedHosts);
        if (typeof source.data == 'string') {
          source.data = fixUrl(req, source.data, item.publicUrl, allowedHosts);
        }
      }
      if (styleJSON_.sprite) {
        if (Array.isArray(styleJSON_.sprite)) {
          styleJSON_.sprite.forEach((spriteItem) => {
            spriteItem.url = fixUrl(
              req,
              spriteItem.url,
              item.publicUrl,
              allowedHosts,
            );
          });
        } else {
          styleJSON_.sprite = fixUrl(
            req,
            styleJSON_.sprite,
            item.publicUrl,
            allowedHosts,
          );
        }
      }
      if (styleJSON_.glyphs) {
        styleJSON_.glyphs = fixUrl(
          req,
          styleJSON_.glyphs,
          item.publicUrl,
          allowedHosts,
        );
      }
      if (stylesState.metricsModule) {
        stylesState.metricsModule.tilesServedTotal.inc({
          type: 'style',
          name: id,
        });
      }
      return res.send(styleJSON_);
    } catch (e) {
      next(e);
    }
  });
}
