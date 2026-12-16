'use strict';

import path from 'path';
import clone from 'clone';
import proj4 from 'proj4';
import fsp from 'node:fs/promises';
import {
  isValidHttpUrl,
  isValidRemoteUrl,
  fixTileJSONCenter,
} from '../utils/index.js';
import { openPMtiles, getPMtilesInfo } from '../data-sources/pmtiles/index.js';
import { openMbTilesWrapper } from '../mbtiles_wrapper.js';
import { renderState } from './state.js';
import { createPool } from './renderer_pool.js';
import { startPoolMetricsReporting } from './pool_metrics.js';

/**
 * Adds a new item to the repository.
 * @param {object} options Configuration options.
 * @param {object} repo Repository object.
 * @param {object} params Parameters object.
 * @param {string} id ID of the item.
 * @param {object} programOpts - An object containing the program options
 * @param {object} style pre-fetched/read StyleJSON object.
 * @param {(dataId: string) => object} dataResolver Function to resolve data.
 * @returns {Promise<void>}
 */
export async function add(
  options,
  repo,
  params,
  id,
  programOpts,
  style,
  dataResolver,
) {
  const map = {
    renderers: [],
    renderersStatic: [],
    sources: {},
    sourceTypes: {},
    sparseFlags: {},
  };

  const { publicUrl, verbose, fetchTimeout } = programOpts;

  // Cache metrics module if enabled (avoids per-request dynamic imports).
  // Guard prevents re-importing per style added. Safe because tests verify before production.
  if (programOpts.metrics && !renderState.metricsModule) {
    const m = await import('../metrics.js');
    renderState.metricsModule = m;
  }

  const styleJSON = clone(style);

  // Global sparse flag for HTTP/remote sources (from config options)
  const globalSparse = options.sparse ?? true;

  const styleFile = params.style;
  const styleJSONPath = path.resolve(options.paths.styles, styleFile);

  if (styleJSON.sprite) {
    if (!Array.isArray(styleJSON.sprite)) {
      styleJSON.sprite = [{ id: 'default', url: styleJSON.sprite }];
    }
    styleJSON.sprite.forEach((spriteItem) => {
      // Sprites should only be HTTP/HTTPS, not S3
      if (!isValidHttpUrl(spriteItem.url)) {
        spriteItem.url =
          'sprites://' +
          spriteItem.url
            .replace('{style}', path.basename(styleFile, '.json'))
            .replace(
              '{styleJsonFolder}',
              path.relative(options.paths.sprites, path.dirname(styleJSONPath)),
            );
      }
    });
  }

  // Glyphs should only be HTTP/HTTPS, not S3
  if (styleJSON.glyphs && !isValidHttpUrl(styleJSON.glyphs)) {
    styleJSON.glyphs = `fonts://${styleJSON.glyphs}`;
  }

  for (const layer of styleJSON.layers || []) {
    if (layer && layer.paint) {
      const layerIdForWarning = layer.id || 'unnamed-layer';

      // Remove (flatten) 3D buildings
      if (layer.paint['fill-extrusion-height']) {
        if (verbose >= 1) {
          console.warn(
            `Warning: Layer '${layerIdForWarning}' in style '${id}' has property 'fill-extrusion-height'. ` +
              `3D extrusion may appear distorted or misleading when rendered as a static image due to camera angle limitations. ` +
              `It will be flattened (set to 0) in rendered images. ` +
              `Note: This property will still work with MapLibre GL JS vector maps.`,
          );
        }
        layer.paint['fill-extrusion-height'] = 0;
      }
      if (layer.paint['fill-extrusion-base']) {
        if (verbose >= 1) {
          console.warn(
            `Warning: Layer '${layerIdForWarning}' in style '${id}' has property 'fill-extrusion-base'. ` +
              `3D extrusion may appear distorted or misleading when rendered as a static image due to camera angle limitations. ` +
              `It will be flattened (set to 0) in rendered images. ` +
              `Note: This property will still work with MapLibre GL JS vector maps.`,
          );
        }
        layer.paint['fill-extrusion-base'] = 0;
      }
    }
  }

  const tileJSON: any = {
    tilejson: '2.0.0',
    name: styleJSON.name,
    attribution: '',
    minzoom: 0,
    maxzoom: 20,
    bounds: [-180, -85.0511, 180, 85.0511],
    format: 'png',
    type: 'baselayer',
  };
  const attributionOverride = params.tilejson && params.tilejson.attribution;
  if (styleJSON.center && styleJSON.zoom) {
    tileJSON.center = styleJSON.center.concat(Math.round(styleJSON.zoom));
  }
  Object.assign(tileJSON, params.tilejson || {});
  tileJSON.tiles = params.domains || options.domains;
  fixTileJSONCenter(tileJSON);

  const repoobj = {
    tileJSON,
    publicUrl,
    map,
    dataProjWGStoInternalWGS: null,
    lastModified: new Date().toUTCString(),
    watermark: params.watermark || options.watermark,
    staticAttributionText:
      params.staticAttributionText || options.staticAttributionText,
  };
  // eslint-disable-next-line security/detect-object-injection -- id is from config file style names
  repo[id] = repoobj;

  for (const name of Object.keys(styleJSON.sources)) {
    let sourceType;
    // eslint-disable-next-line security/detect-object-injection -- name is from style sources object keys
    let source = styleJSON.sources[name];
    let url = source.url;
    if (url && (url.startsWith('pmtiles://') || url.startsWith('mbtiles://'))) {
      // found pmtiles or mbtiles source, replace with info from local file
      delete source.url;

      let dataId = url.replace('pmtiles://', '').replace('mbtiles://', '');
      if (dataId.startsWith('{') && dataId.endsWith('}')) {
        dataId = dataId.slice(1, -1);
      }

      // eslint-disable-next-line security/detect-object-injection -- dataId is from style source URL, used for mapping lookup
      const mapsTo = (params.mapping || {})[dataId];
      if (mapsTo) {
        dataId = mapsTo;
      }

      let inputFile;
      let s3Profile;
      let requestPayer;
      let s3Region;
      let s3UrlFormat;
      const dataInfo = dataResolver(dataId);
      if (dataInfo.inputFile) {
        inputFile = dataInfo.inputFile;
        sourceType = dataInfo.fileType;
        s3Profile = dataInfo.s3Profile;
        requestPayer = dataInfo.requestPayer;
        s3Region = dataInfo.s3Region;
        s3UrlFormat = dataInfo.s3UrlFormat;
      } else {
        console.error(`ERROR: data "${inputFile}" not found!`);
        process.exit(1);
      }

      // PMTiles supports remote URLs (HTTP and S3), skip file check for those
      if (!isValidRemoteUrl(inputFile)) {
        const inputFileStats = await fsp.stat(inputFile);
        if (!inputFileStats.isFile() || inputFileStats.size === 0) {
          throw Error(`Not valid PMTiles file: "${inputFile}"`);
        }
      }

      if (sourceType === 'pmtiles') {
        // eslint-disable-next-line security/detect-object-injection -- name is from style sources object keys
        map.sources[name] = openPMtiles(
          inputFile,
          s3Profile,
          requestPayer,
          s3Region,
          s3UrlFormat,
          verbose,
        );
        // eslint-disable-next-line security/detect-object-injection -- name is from style sources object keys
        map.sourceTypes[name] = 'pmtiles';
        // eslint-disable-next-line security/detect-object-injection -- name is from style sources object keys
        const metadata = await getPMtilesInfo(map.sources[name], inputFile);

        if (!repoobj.dataProjWGStoInternalWGS && metadata.proj4) {
          // how to do this for multiple sources with different proj4 defs?
          const to3857 = proj4('EPSG:3857');
          const toDataProj = proj4(metadata.proj4);
          repoobj.dataProjWGStoInternalWGS = (xy) =>
            to3857.inverse(toDataProj.forward(xy));
        }

        const type = source.type;
        Object.assign(source, metadata);
        source.type = type;
        source.tiles = [
          // meta url which will be detected when requested
          `pmtiles://${name}/{z}/{x}/{y}.${metadata.format || 'pbf'}`,
        ];
        delete source.scheme;

        if (
          !attributionOverride &&
          source.attribution &&
          source.attribution.length > 0
        ) {
          if (!tileJSON.attribution.includes(source.attribution)) {
            if (tileJSON.attribution.length > 0) {
              tileJSON.attribution += ' | ';
            }
            tileJSON.attribution += source.attribution;
          }
        }

        // Set sparse flag: user config overrides format-based default
        // Vector tiles (pbf) default to false (204), raster tiles default to true (404)
        const isVector = metadata.format === 'pbf';
        // eslint-disable-next-line security/detect-object-injection -- name is from style sources object keys
        map.sparseFlags[name] = dataInfo.sparse ?? options.sparse ?? !isVector;
      } else {
        // MBTiles does not support remote URLs

        const inputFileStats = await fsp.stat(inputFile);
        if (!inputFileStats.isFile() || inputFileStats.size === 0) {
          throw Error(`Not valid MBTiles file: "${inputFile}"`);
        }
        const mbw = await openMbTilesWrapper(inputFile);
        const info = await mbw.getInfo();
        // eslint-disable-next-line security/detect-object-injection -- name is from style sources object keys
        map.sources[name] = mbw.getMbTiles();
        // eslint-disable-next-line security/detect-object-injection -- name is from style sources object keys
        map.sourceTypes[name] = 'mbtiles';

        if (!repoobj.dataProjWGStoInternalWGS && info.proj4) {
          // how to do this for multiple sources with different proj4 defs?
          const to3857 = proj4('EPSG:3857');
          const toDataProj = proj4(info.proj4);
          repoobj.dataProjWGStoInternalWGS = (xy) =>
            to3857.inverse(toDataProj.forward(xy));
        }

        const type = source.type;
        Object.assign(source, info);
        source.type = type;
        source.tiles = [
          // meta url which will be detected when requested
          `mbtiles://${name}/{z}/{x}/{y}.${info.format || 'pbf'}`,
        ];
        delete source.scheme;

        if (options.dataDecoratorFunc) {
          source = options.dataDecoratorFunc(name, 'tilejson', source);
        }

        if (
          !attributionOverride &&
          source.attribution &&
          source.attribution.length > 0
        ) {
          if (!tileJSON.attribution.includes(source.attribution)) {
            if (tileJSON.attribution.length > 0) {
              tileJSON.attribution += ' | ';
            }
            tileJSON.attribution += source.attribution;
          }
        }

        // Set sparse flag: user config overrides format-based default
        // Vector tiles (pbf) default to false (204), raster tiles default to true (404)
        const isVector = info.format === 'pbf';
        // eslint-disable-next-line security/detect-object-injection -- name is from style sources object keys
        map.sparseFlags[name] = dataInfo.sparse ?? options.sparse ?? !isVector;
      }
    }
  }

  // standard and @2x tiles are much more usual -> default to larger pools
  const minPoolSizes = options.minRendererPoolSizes || [8, 4, 2];
  const maxPoolSizes = options.maxRendererPoolSizes || [16, 8, 4];
  const poolCtx = {
    options,
    styleJSON,
    map,
    verbose,
    fetchTimeout,
    globalSparse,
  };
  const maxScaleFactor = renderState.maxScaleFactor;
  for (let s = 1; s <= maxScaleFactor; s++) {
    const i = Math.min(minPoolSizes.length - 1, s - 1);
    const j = Math.min(maxPoolSizes.length - 1, s - 1);
    // eslint-disable-next-line security/detect-object-injection -- i and j are calculated indices bounded by array length
    const minPoolSize = minPoolSizes[i];
    // eslint-disable-next-line security/detect-object-injection -- i and j are calculated indices bounded by array length
    const maxPoolSize = Math.max(minPoolSize, maxPoolSizes[j]);
    // eslint-disable-next-line security/detect-object-injection -- s is loop counter from 1 to maxScaleFactor
    map.renderers[s] = createPool(poolCtx, s, 'tile', minPoolSize, maxPoolSize);
    // eslint-disable-next-line security/detect-object-injection -- s is loop counter from 1 to maxScaleFactor
    map.renderersStatic[s] = createPool(
      poolCtx,
      s,
      'static',
      minPoolSize,
      maxPoolSize,
    );
  }

  startPoolMetricsReporting(map, id);
}
