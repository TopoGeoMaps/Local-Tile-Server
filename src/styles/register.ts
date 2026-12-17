'use strict';

import path from 'path';
import clone from 'clone';
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { isValidHttpUrl } from '../utils/index.js';

/**
 * Removes an item from the repository.
 * @param {object} repo Repository object.
 * @param {string} id ID of the item to remove.
 * @returns {void}
 */
export function remove(repo, id) {
  // eslint-disable-next-line security/detect-object-injection -- id is function parameter for removal
  delete repo[id];
}

/**
 * Adds a new style to the repository.
 * @param {object} options Configuration options.
 * @param {object} repo Repository object.
 * @param {object} params Parameters object containing style path
 * @param {string} id ID of the style.
 * @param {object} programOpts - An object containing the program options
 * @param {object} style pre-fetched/read StyleJSON object.
 * @param {(dataId: string, protocol: string) => string|undefined} reportTiles Function for reporting tile sources.
 * @param {(font: string) => void} reportFont Function for reporting font usage
 * @returns {boolean} true if add is successful
 */
export function add(
  options,
  repo,
  params,
  id,
  programOpts,
  style,
  reportTiles,
  reportFont,
) {
  const { publicUrl, ignoreMissingFiles } = programOpts;
  const styleFile = path.resolve(options.paths.styles, params.style);
  const styleJSON = clone(style);

  // Sanitize style for validation: remove non-spec properties (e.g., 'sparse')
  // so that validateStyleMin doesn't reject valid styles containing our custom flags.
  const styleForValidation = clone(styleJSON);
  if (styleForValidation.sources) {
    for (const name of Object.keys(styleForValidation.sources)) {
      if (
        // eslint-disable-next-line security/detect-object-injection -- name is from Object.keys of styleForValidation.sources
        styleForValidation.sources[name] &&
        // eslint-disable-next-line security/detect-object-injection -- name is from Object.keys of styleForValidation.sources
        typeof styleForValidation.sources[name] === 'object' &&
        // eslint-disable-next-line security/detect-object-injection -- name is from Object.keys of styleForValidation.sources
        'sparse' in styleForValidation.sources[name]
      ) {
        try {
          // eslint-disable-next-line security/detect-object-injection -- name is from Object.keys of styleForValidation.sources
          delete styleForValidation.sources[name].sparse;
        } catch (_err) {
          // ignore any deletion errors and continue validation
        }
      }
    }
  }

  const validationErrors = validateStyleMin(styleForValidation);
  if (validationErrors.length > 0) {
    console.log(`The file "${params.style}" is not a valid style file:`);
    for (const err of validationErrors) {
      console.log(`${err.line}: ${err.message}`);
    }
    return false;
  }

  // Track missing sources
  const missingSources = [];

  for (const name of Object.keys(styleJSON.sources)) {
    // eslint-disable-next-line security/detect-object-injection -- name is from Object.keys of style sources
    const source = styleJSON.sources[name];
    let url = source.url;
    if (url && (url.startsWith('pmtiles://') || url.startsWith('mbtiles://'))) {
      const protocol = url.split(':')[0];

      let dataId = url.replace('pmtiles://', '').replace('mbtiles://', '');
      if (dataId.startsWith('{') && dataId.endsWith('}')) {
        dataId = dataId.slice(1, -1);
      }

      // eslint-disable-next-line security/detect-object-injection -- dataId is from style source URL, used for mapping lookup
      const mapsTo = (params.mapping || {})[dataId];
      if (mapsTo) {
        dataId = mapsTo;
      }

      const identifier = reportTiles(dataId, protocol);
      if (!identifier) {
        // This datasource is missing or invalid in some way
        missingSources.push(name);
        continue;
      }
      source.url = `local://data/${identifier}.json`;
    }

    let data = source.data;
    if (data && typeof data == 'string' && data.startsWith('file://')) {
      source.data =
        'local://files' +
        path.resolve(
          '/',
          data.replace('file://', '').replace(options.paths.files, ''),
        );
    }
  }

  // Check if any sources are missing after processing all of them
  if (missingSources.length > 0) {
    if (ignoreMissingFiles) {
      console.log(
        `WARN: Style '${id}' references ${missingSources.length} missing data source(s): [${missingSources.join(', ')}] - not adding style`,
      );
    } else {
      console.log(
        `ERROR: Style '${id}' references missing data source(s): [${missingSources.join(', ')}]`,
      );
    }
    return false;
  }

  for (const obj of styleJSON.layers) {
    if (obj['type'] === 'symbol') {
      const fonts = (obj['layout'] || {})['text-font'];
      if (fonts && fonts.length) {
        fonts.forEach(reportFont);
      } else {
        reportFont('Open Sans Regular');
        reportFont('Arial Unicode MS Regular');
      }
    }
  }

  let spritePaths = [];
  if (styleJSON.sprite) {
    if (!Array.isArray(styleJSON.sprite)) {
      if (!isValidHttpUrl(styleJSON.sprite)) {
        let spritePath = path.join(
          options.paths.sprites,
          styleJSON.sprite
            .replace('{style}', path.basename(styleFile, '.json'))
            .replace(
              '{styleJsonFolder}',
              path.relative(options.paths.sprites, path.dirname(styleFile)),
            ),
        );
        styleJSON.sprite = `local://styles/${id}/sprite`;
        spritePaths.push({ id: 'default', path: spritePath });
      }
    } else {
      for (let spriteItem of styleJSON.sprite) {
        if (!isValidHttpUrl(spriteItem.url)) {
          let spritePath = path.join(
            options.paths.sprites,
            spriteItem.url
              .replace('{style}', path.basename(styleFile, '.json'))
              .replace(
                '{styleJsonFolder}',
                path.relative(options.paths.sprites, path.dirname(styleFile)),
              ),
          );
          spriteItem.url = `local://styles/${id}/sprite/` + spriteItem.id;
          spritePaths.push({ id: spriteItem.id, path: spritePath });
        }
      }
    }
  }

  if (styleJSON.glyphs && !isValidHttpUrl(styleJSON.glyphs)) {
    styleJSON.glyphs = 'local://fonts/{fontstack}/{range}.pbf';
  }

  // eslint-disable-next-line security/detect-object-injection -- id is from config file style names
  repo[id] = {
    styleJSON,
    spritePaths,
    publicUrl,
    name: styleJSON.name,
    lastModified: new Date().toUTCString(),
  };

  return true;
}
