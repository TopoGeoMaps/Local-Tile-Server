'use strict';

import advancedPool from 'advanced-pool';
import path from 'path';
import url from 'url';
import mlgl from '@maplibre/maplibre-gl-native';
import { getFontsPbf, fetchTileData, readFile } from '../utils/index.js';
import { existsP, gunzipP } from '../promises.js';
import {
  createEmptyResponse,
  extensionToFormat,
} from './empty_response_cache.js';
import { renderState } from './state.js';
import fsp from 'node:fs/promises';

(mlgl as any).on('message', (e: any) => {
  if (e.severity === 'WARNING' || e.severity === 'ERROR') {
    console.log('mlgl:', e);
  }
});

/**
 * Creates a pool of renderers.
 * @param {object} ctx Shared context for the style being rendered.
 * @param {object} ctx.options Configuration options.
 * @param {object} ctx.styleJSON The (mutable, resolved) style JSON being rendered.
 * @param {object} ctx.map The map registry entry (sources/sourceTypes/sparseFlags).
 * @param {number} ctx.verbose Verbosity level.
 * @param {number} ctx.fetchTimeout Fetch timeout for remote tile/http sources, in ms.
 * @param {boolean} ctx.globalSparse Default sparse flag for HTTP/remote sources.
 * @param {number} ratio Pixel ratio
 * @param {string} mode Rendering mode ('tile' or 'static').
 * @param {number} min Minimum pool size.
 * @param {number} max Maximum pool size.
 * @returns {object} The created pool
 */
export function createPool(
  ctx: any,
  ratio: number,
  mode: any,
  min: number,
  max: number,
) {
  const { options, styleJSON, map, verbose, fetchTimeout, globalSparse } = ctx;

  /**
   * Creates a renderer
   * @param {number} ratio Pixel ratio
   * @param {(err: Error|null, renderer: object) => void} createCallback Function that returns the renderer when created
   * @returns {void}
   */
  const createRenderer = (ratio: number, createCallback: any) => {
    const renderer = new mlgl.Map({
      mode,
      ratio,
      request: async (req: any, callback: any) => {
        const protocol = req.url.split(':')[0];
        if (verbose >= 3) {
          console.log('Handling request:', req);
        }
        if (protocol === 'sprites') {
          // eslint-disable-next-line security/detect-object-injection -- protocol is 'sprites', validated above
          const dir = options.paths[protocol];
          const file = decodeURIComponent(req.url).substring(
            protocol.length + 3,
          );
          readFile(path.join(dir, file))
            .then((data) => {
              callback(null, { data: data });
            })
            .catch((err) => {
              callback(err, null);
            });
        } else if (protocol === 'fonts') {
          const parts = req.url.split('/');
          const fontstack = decodeURIComponent(parts[2]);
          const range = parts[3].split('.')[0];

          try {
            const concatenated = await getFontsPbf(
              null,
              // eslint-disable-next-line security/detect-object-injection -- protocol is 'fonts', validated above
              options.paths[protocol],
              fontstack,
              range,
              renderState.existingFonts,
            );
            callback(null, { data: concatenated });
          } catch (err) {
            callback(err, { data: null });
          }
        } else if (protocol === 'mbtiles' || protocol === 'pmtiles') {
          const parts = req.url.split('/');
          const sourceId = parts[2];
          // eslint-disable-next-line security/detect-object-injection -- sourceId from internal style source names
          const source = map.sources[sourceId];
          // eslint-disable-next-line security/detect-object-injection -- sourceId from internal style source names
          const sourceType = map.sourceTypes[sourceId];
          // eslint-disable-next-line security/detect-object-injection -- sourceId from internal style source names
          const sourceInfo = styleJSON.sources[sourceId];

          const z = parts[3] | 0;
          const x = parts[4] | 0;
          const y = parts[5].split('.')[0] | 0;
          const format = parts[5].split('.')[1];

          const fetchTile = await fetchTileData(source, sourceType, z, x, y);
          if (fetchTile == null) {
            if (verbose >= 2) {
              console.log('fetchTile null on %s', req.url);
            }
            // eslint-disable-next-line security/detect-object-injection -- sourceId from internal style source names
            const sparse = map.sparseFlags[sourceId] ?? true;
            // sparse=true (default) -> return empty callback so MapLibre can overzoom
            if (sparse) {
              callback();
              return;
            }
            // sparse=false -> 204 (empty tile, no overzoom) - create blank response
            createEmptyResponse(sourceInfo.format, sourceInfo.color, callback);
            return;
          }

          const response: any = {};
          response.data = fetchTile.data;
          let headers = fetchTile.headers;

          if (headers['Last-Modified']) {
            response.modified = new Date(headers['Last-Modified']);
          }

          if (format === 'pbf') {
            let isGzipped =
              response.data.slice(0, 2).indexOf(Buffer.from([0x1f, 0x8b])) ===
              0;
            if (isGzipped) {
              response.data = await gunzipP(response.data);
            }
            if (options.dataDecoratorFunc) {
              response.data = options.dataDecoratorFunc(
                sourceId,
                'data',
                response.data,
                z,
                x,
                y,
              );
            }
          }

          callback(null, response);
        } else if (protocol === 'http' || protocol === 'https') {
          const controller = new AbortController();
          const timeoutMs = (fetchTimeout && Number(fetchTimeout)) || 15000;
          let timeoutId;

          try {
            timeoutId = setTimeout(() => controller.abort(), timeoutMs);
            const response = await fetch(req.url, {
              signal: controller.signal,
            });
            clearTimeout(timeoutId);

            // HTTP 204 No Content means "empty tile" - generate a blank tile
            if (response.status === 204) {
              const parts = url.parse(req.url);
              const extension = path.extname(parts.pathname).toLowerCase();
              // eslint-disable-next-line security/detect-object-injection -- extension is from path.extname, limited set
              const format = extensionToFormat[extension] || '';
              createEmptyResponse(format, '', callback);
              return;
            }

            if (!response.ok) {
              if (verbose >= 2) {
                console.log(
                  'fetchTile HTTP %d on %s, %s',
                  response.status,
                  req.url,
                  globalSparse ? 'allowing overzoom' : 'creating empty tile',
                );
              }

              if (globalSparse) {
                // sparse=true -> allow overzoom
                callback();
                return;
              }

              // sparse=false (default) -> create empty tile
              const parts = url.parse(req.url);
              const extension = path.extname(parts.pathname).toLowerCase();
              // eslint-disable-next-line security/detect-object-injection -- extension is from path.extname, limited set
              const format = extensionToFormat[extension] || '';
              createEmptyResponse(format, '', callback);
              return;
            }

            const responseHeaders = response.headers;
            const responseData = await response.arrayBuffer();
            const parsedResponse: any = {};

            if (responseHeaders.get('last-modified')) {
              parsedResponse.modified = new Date(
                responseHeaders.get('last-modified'),
              );
            }
            if (responseHeaders.get('expires')) {
              parsedResponse.expires = new Date(responseHeaders.get('expires'));
            }
            if (responseHeaders.get('etag')) {
              parsedResponse.etag = responseHeaders.get('etag');
            }

            parsedResponse.data = Buffer.from(responseData);
            callback(null, parsedResponse);
          } catch (error) {
            // Log DNS failures
            if (error.cause?.code === 'ENOTFOUND') {
              console.error(
                `DNS RESOLUTION FAILED for ${req.url}. ` +
                  `This domain may be unreachable or misconfigured in your style. ` +
                  `Consider removing it or fixing the DNS.`,
              );
            }

            // Log timeout
            if (error.name === 'AbortError') {
              console.error(
                `FETCH TIMEOUT for ${req.url}. ` +
                  `The request took longer than ${timeoutMs} ms to complete.`,
              );
            }

            // Log all other errors
            console.error(
              `Error fetching remote URL ${req.url}:`,
              error.message || error,
            );

            if (globalSparse) {
              // sparse=true -> allow overzoom
              callback();
              return;
            }

            // sparse=false (default) -> create empty tile
            const parts = url.parse(req.url);
            const extension = path.extname(parts.pathname).toLowerCase();
            // eslint-disable-next-line security/detect-object-injection -- extension is from path.extname, limited set
            const format = extensionToFormat[extension] || '';
            createEmptyResponse(format, '', callback);
          }
        } else if (protocol === 'file') {
          const name = decodeURI(req.url).substring(protocol.length + 3);
          const file = path.join(options.paths['files'], name);
          if (await existsP(file)) {
            const inputFileStats = await fsp.stat(file);
            if (!inputFileStats.isFile() || inputFileStats.size === 0) {
              throw Error(
                `File is not valid: "${req.url}" - resolved to "${file}"`,
              );
            }

            readFile(file)
              .then((data) => {
                callback(null, { data: data });
              })
              .catch((err) => {
                callback(err, null);
              });
          } else {
            throw Error(
              `File does not exist: "${req.url}" - resolved to "${file}"`,
            );
          }
        }
      },
    });
    renderer.load(styleJSON);
    createCallback(null, renderer);
  };
  return new advancedPool.Pool({
    min,
    max,
    create: createRenderer.bind(null, ratio),
    destroy: (renderer) => {
      renderer.release();
    },
  });
}
