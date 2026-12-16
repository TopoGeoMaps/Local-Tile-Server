'use strict';

import fs from 'node:fs';
import path from 'path';
import fnv1a from '@sindresorhus/fnv1a';
import { serve_style } from '../serve_style.js';
import { isValidHttpUrl, isValidRemoteUrl } from '../utils/index.js';

/**
 * Creates the `addStyle` function used to load a single style (and, unless
 * disabled, register it with serve_style/serve_rendered).
 * @param {object} ctx Shared server context.
 * @param {object} ctx.options Configuration options.
 * @param {object} ctx.serving The `serving` registry (styles/rendered/data/fonts).
 * @param {object} ctx.data The mutable (cloned) `config.data` object; may gain entries for styles that reference data inline.
 * @param {object} ctx.opts Program options.
 * @param {boolean} ctx.isLight Whether running the "-light" variant (serve_rendered is a no-op stub in that case).
 * @param {object} ctx.serve_rendered The serve_rendered module (real or light stub).
 * @param {Array<Promise>} ctx.startupPromises Shared array of startup promises; `serve_rendered.add()` promises are pushed here.
 * @returns {(id: string, item: object, allowMoreData: boolean, reportFonts: boolean) => Promise<boolean>} The addStyle function.
 */
export function createAddStyle(ctx) {
  const {
    options,
    serving,
    data,
    opts,
    isLight,
    serve_rendered,
    startupPromises,
  } = ctx;

  /**
   * Adds a style to the server.
   * @param {string} id - The ID of the style.
   * @param {object} item - The style configuration object.
   * @param {boolean} allowMoreData - Whether to allow adding more data sources.
   * @param {boolean} reportFonts - Whether to report fonts.
   * @returns {Promise<boolean>} - Returns true if successful, false otherwise.
   */
  return async function addStyle(id, item, allowMoreData, reportFonts) {
    let success = true;

    let styleJSON;
    try {
      // Style files should only be HTTP/HTTPS, not S3
      if (isValidHttpUrl(item.style)) {
        const res = await fetch(item.style);
        if (!res.ok) {
          throw new Error(`fetch error ${res.status}`);
        }
        styleJSON = await res.json();
      } else {
        const styleFile = path.resolve(options.paths.styles, item.style);

        const styleFileData = await fs.promises.readFile(styleFile);
        styleJSON = JSON.parse(styleFileData.toString());
      }
    } catch (err) {
      console.log(`Error getting style file "${item.style}"`);
      console.error(err && err.stack ? err.stack : err);
      return false;
    }

    if (item.serve_data !== false) {
      success = serve_style.add(
        options,
        serving.styles,
        item,
        id,
        opts,
        styleJSON,
        (styleSourceId, protocol) => {
          let dataItemId;
          for (const id of Object.keys(data)) {
            if (id === styleSourceId) {
              // Style id was found in data ids, return that id
              dataItemId = id;
              break;
            } else {
              // eslint-disable-next-line security/detect-object-injection -- id is from Object.keys of data config
              const sourceData = data[id];

              if (
                (sourceData.pmtiles && sourceData.pmtiles === styleSourceId) ||
                (sourceData.mbtiles && sourceData.mbtiles === styleSourceId)
              ) {
                dataItemId = id;
                break;
              }
            }
          }
          if (dataItemId) {
            // Data source exists in config, now validate file exists
            // eslint-disable-next-line security/detect-object-injection -- dataItemId is validated above
            const dataSource = data[dataItemId];
            const fileType = dataSource.pmtiles ? 'pmtiles' : 'mbtiles';
            // eslint-disable-next-line security/detect-object-injection -- fileType is either 'pmtiles' or 'mbtiles'
            const fileName = dataSource[fileType];

            // Skip validation for remote URLs
            if (fileName && !isValidRemoteUrl(fileName)) {
              // eslint-disable-next-line security/detect-object-injection -- fileType is either 'pmtiles' or 'mbtiles'
              const filePath = path.resolve(options.paths[fileType], fileName);
              try {
                const stats = fs.statSync(filePath);
                if (!stats.isFile() || stats.size === 0) {
                  if (opts.ignoreMissingFiles) {
                    // File doesn't exist or is empty - return undefined to skip
                    return undefined;
                  }
                  // File missing but flag not set - let it fail later
                  return dataItemId;
                }
              } catch (_err) {
                // File doesn't exist
                if (opts.ignoreMissingFiles) {
                  return undefined;
                }
                // File missing but flag not set - let it fail later
                return dataItemId;
              }
            }

            // File exists or is remote URL, return the id
            return dataItemId;
          } else {
            if (!allowMoreData) {
              console.log(
                `ERROR: style "${item.style}" using unknown file "${styleSourceId}"! Skipping...`,
              );
              return undefined;
            } else {
              let id =
                styleSourceId.substr(0, styleSourceId.lastIndexOf('.')) ||
                styleSourceId;
              // PMTiles can be remote URLs (HTTP or S3), generate unique ID for remote sources
              if (isValidRemoteUrl(styleSourceId)) {
                id =
                  fnv1a(styleSourceId) + '_' + id.replace(/^.*\/(.*)$/, '$1');
              } else {
                try {
                  const stats = fs.statSync(styleSourceId);
                  if (!stats.isFile() || stats.size === 0) {
                    if (opts.ignoreMissingFiles) {
                      // File doesn't exist or is empty - return undefined to skip
                      return undefined;
                    }
                  }
                } catch (_err) {
                  // File doesn't exist
                  if (opts.ignoreMissingFiles) {
                    return undefined;
                  }
                }
              }
              // eslint-disable-next-line security/detect-object-injection -- id is being checked for existence before modification
              while (data[id]) id += '_'; //if the data source id already exists, add a "_" untill it doesn't
              //Add the new data source to the data array.
              // eslint-disable-next-line security/detect-object-injection -- id is constructed above to be unique
              data[id] = {
                [protocol]: styleSourceId,
              };

              return id;
            }
          }
        },
        (font) => {
          if (reportFonts) {
            // eslint-disable-next-line security/detect-object-injection -- font is font name from style
            serving.fonts[font] = true;
          }
        },
      );
    }
    if (success && item.serve_rendered !== false) {
      if (!isLight) {
        startupPromises.push(
          serve_rendered.add(
            options,
            serving.rendered,
            item,
            id,
            opts,
            styleJSON,
            function dataResolver(styleSourceId) {
              let resolvedFileType;
              let resolvedInputFile;
              let resolvedS3Profile;
              let resolvedRequestPayer;
              let resolvedS3Region;
              let resolvedS3UrlFormat;
              let resolvedSparse;

              // Debug logging to see what we're trying to match
              if (opts.verbose >= 3) {
                console.log(
                  `[dataResolver] Looking for styleSourceId: ${styleSourceId}`,
                );
                console.log(
                  `[dataResolver] Available data keys: ${Object.keys(data).join(', ')}`,
                );
              }

              for (const id of Object.keys(data)) {
                // eslint-disable-next-line security/detect-object-injection -- id is from Object.keys of data config
                const sourceData = data[id];
                let currentFileType;
                let currentInputFileValue;

                // Check for recognized file type keys
                if (Object.hasOwn(sourceData, 'pmtiles')) {
                  currentFileType = 'pmtiles';
                  currentInputFileValue = sourceData.pmtiles;
                } else if (Object.hasOwn(sourceData, 'mbtiles')) {
                  currentFileType = 'mbtiles';
                  currentInputFileValue = sourceData.mbtiles;
                }

                if (currentFileType && currentInputFileValue) {
                  // Debug logging
                  if (opts.verbose >= 3) {
                    console.log(
                      `[dataResolver] Checking id="${id}", file="${currentInputFileValue}"`,
                    );
                  }

                  // Check if this source matches the styleSourceId
                  // Match by ID, by file path, or by base filename
                  const matchById = styleSourceId === id;
                  const matchByFile = styleSourceId === currentInputFileValue;
                  const matchByBasename =
                    styleSourceId.includes(currentInputFileValue) ||
                    currentInputFileValue.includes(styleSourceId);

                  if (matchById || matchByFile || matchByBasename) {
                    if (opts.verbose >= 2) {
                      console.log(
                        `[dataResolver] Match found for styleSourceId: ${styleSourceId}. (byId=${matchById}, byFile=${matchByFile}, byBasename=${matchByBasename})`,
                      );
                    }

                    resolvedFileType = currentFileType;
                    resolvedInputFile = currentInputFileValue;

                    // Get s3Profile if present
                    if (Object.hasOwn(sourceData, 's3Profile')) {
                      resolvedS3Profile = sourceData.s3Profile;
                    }

                    // Get s3UrlFormat if present
                    if (Object.hasOwn(sourceData, 's3UrlFormat')) {
                      resolvedS3UrlFormat = sourceData.s3UrlFormat;
                    }

                    // Get requestPayer if present
                    if (Object.hasOwn(sourceData, 'requestPayer')) {
                      resolvedRequestPayer = !!sourceData.requestPayer;
                    }

                    // Get s3Region if present
                    if (Object.hasOwn(sourceData, 's3Region')) {
                      resolvedS3Region = sourceData.s3Region;
                    }

                    // Get sparse: per-source overrides global, default to true
                    resolvedSparse =
                      sourceData.sparse ?? options.sparse ?? true;

                    break; // Found our match, exit the outer loop
                  }
                }
              }

              // If no match was found
              if (!resolvedInputFile || !resolvedFileType) {
                console.warn(
                  `Data source not found for styleSourceId: ${styleSourceId}`,
                );
                console.warn(
                  `Available data sources: ${Object.keys(data)
                    .map((id) => {
                      // eslint-disable-next-line security/detect-object-injection
                      const src = data[id];
                      return `${id} -> ${src.pmtiles || src.mbtiles || 'unknown'}`;
                    })
                    .join(', ')}`,
                );
                return {
                  inputFile: undefined,
                  fileType: undefined,
                  s3Profile: undefined,
                  requestPayer: false,
                  s3Region: undefined,
                  s3UrlFormat: undefined,
                  sparse: true,
                };
              }

              // PMTiles supports remote URLs (HTTP and S3), skip path resolution for those
              if (!isValidRemoteUrl(resolvedInputFile)) {
                // Ensure options.paths and options.paths[resolvedFileType] exist before trying to use them
                if (
                  options &&
                  options.paths &&
                  // eslint-disable-next-line security/detect-object-injection -- resolvedFileType is either 'pmtiles' or 'mbtiles'
                  options.paths[resolvedFileType]
                ) {
                  resolvedInputFile = path.resolve(
                    // eslint-disable-next-line security/detect-object-injection -- resolvedFileType is either 'pmtiles' or 'mbtiles'
                    options.paths[resolvedFileType],
                    resolvedInputFile,
                  );
                } else {
                  console.warn(
                    `Path configuration missing for fileType: ${resolvedFileType}. Using relative path for: ${resolvedInputFile}`,
                  );
                }
              }

              return {
                inputFile: resolvedInputFile,
                fileType: resolvedFileType,
                s3Profile: resolvedS3Profile,
                requestPayer: resolvedRequestPayer,
                s3Region: resolvedS3Region,
                s3UrlFormat: resolvedS3UrlFormat,
                sparse: resolvedSparse,
              };
            },
          ),
        );
      } else {
        item.serve_rendered = false;
      }
    }
    return success;
  };
}
