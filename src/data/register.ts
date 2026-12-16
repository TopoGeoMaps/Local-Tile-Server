'use strict';

import fsp from 'node:fs/promises';
import path from 'path';
import { fixTileJSONCenter, isValidRemoteUrl } from '../utils/index.js';
import { getPMtilesInfo, openPMtiles } from '../data-sources/pmtiles/index.js';
import { openMbTilesWrapper } from '../mbtiles_wrapper.js';

/**
 * Adds a new data source to the repository.
 * @param {object} options Configuration options.
 * @param {object} repo Repository object.
 * @param {object} params Parameters object.
 * @param {string} id ID of the data source.
 * @param {object} programOpts - An object containing the program options
 * @param {string} programOpts.publicUrl Public URL for the data.
 * @param {number} programOpts.verbose Verbosity level (1-3). 1=important, 2=detailed, 3=debug/all requests.
 * @returns {Promise<void>}
 */
export async function add(
  options: any,
  repo: any,
  params: any,
  id: any,
  programOpts: any,
) {
  const { publicUrl, verbose, ignoreMissingFiles } = programOpts;
  let inputFile;
  let inputType;
  if (params.pmtiles) {
    inputType = 'pmtiles';
    // PMTiles supports HTTP, HTTPS, and S3 URLs
    if (isValidRemoteUrl(params.pmtiles)) {
      inputFile = params.pmtiles;
    } else {
      inputFile = path.resolve(options.paths.pmtiles, params.pmtiles);
    }
  } else if (params.mbtiles) {
    inputType = 'mbtiles';
    // MBTiles does not support remote URLs
    if (isValidRemoteUrl(params.mbtiles)) {
      console.log(
        `ERROR: MBTiles does not support remote files. "${params.mbtiles}" is not a valid data file.`,
      );
      process.exit(1);
    } else {
      inputFile = path.resolve(options.paths.mbtiles, params.mbtiles);
    }
  }

  if (verbose >= 1) {
    console.log(`[INFO] Loading data source '${id}' from: ${inputFile}`);
  }

  let tileJSON: any = {
    tiles: params.domains || options.domains,
  };

  // Only check file stats for local files, not remote URLs
  if (!isValidRemoteUrl(inputFile)) {
    try {
      const inputFileStats = await fsp.stat(inputFile);
      if (!inputFileStats.isFile() || inputFileStats.size === 0) {
        throw Error(`Not valid input file: "${inputFile}"`);
      }
    } catch (_err) {
      if (ignoreMissingFiles) {
        console.log(
          `WARN: Data source '${id}' file not found: "${inputFile}" - skipping`,
        );
        return;
      }
      throw Error(`Not valid input file: "${inputFile}"`, { cause: _err });
    }
  }

  let source;
  let sourceType;
  tileJSON['name'] = id;
  tileJSON['format'] = 'pbf';
  tileJSON['encoding'] = params['encoding'];
  tileJSON['tileSize'] = params['tileSize'];

  try {
    if (inputType === 'pmtiles') {
      source = openPMtiles(
        inputFile,
        params.s3Profile,
        params.requestPayer,
        params.s3Region,
        params.s3UrlFormat,
        verbose,
      );
      sourceType = 'pmtiles';
      const metadata = await getPMtilesInfo(source, inputFile);
      Object.assign(tileJSON, metadata);
    } else if (inputType === 'mbtiles') {
      sourceType = 'mbtiles';
      const mbw = await openMbTilesWrapper(inputFile);
      const info = await mbw.getInfo();
      source = mbw.getMbTiles();
      Object.assign(tileJSON, info);
    }
  } catch (err) {
    if (ignoreMissingFiles) {
      console.log(
        `WARN: Unable to open data source '${id}' from "${inputFile}": ${err.message} - skipping (requests will return 404)`,
      );
      return;
    }
    throw err;
  }

  delete tileJSON['filesize'];
  delete tileJSON['mtime'];
  delete tileJSON['scheme'];
  tileJSON['tilejson'] = '3.0.0';

  Object.assign(tileJSON, params.tilejson || {});
  fixTileJSONCenter(tileJSON);

  if (options.dataDecoratorFunc) {
    tileJSON = options.dataDecoratorFunc(id, 'tilejson', tileJSON);
  }

  // Determine sparse: per-source overrides global, then format-based default
  // sparse=true -> 404 (allows overzoom)
  // sparse=false -> 204 (empty tile, no overzoom)
  // Default: vector tiles (pbf) -> false, raster tiles -> true
  const isVector = tileJSON.format === 'pbf';
  const sparse = params.sparse ?? options.sparse ?? !isVector;

  // eslint-disable-next-line security/detect-object-injection -- id is from config file data source names
  repo[id] = {
    tileJSON,
    publicUrl,
    source,
    sourceType,
    sparse,
  };
}

/**
 * Removes all items from the repository and closes owned local data sources.
 * @param {object} repo Repository object.
 * @returns {Promise<void>}
 */
export async function clear(repo: any) {
  await Promise.all(
    Object.keys(repo).map(async (id) => {
      // eslint-disable-next-line security/detect-object-injection -- id is from Object.keys() iteration
      const item = repo[id];
      try {
        if (item && item.sourceType === 'mbtiles' && item.source) {
          await new Promise<void>((resolve, reject) => {
            item.source.close((err: any) => (err ? reject(err) : resolve()));
          });
        }
      } catch (err) {
        console.warn(`Failed to close data source "${id}":`, err);
      } finally {
        // eslint-disable-next-line security/detect-object-injection -- id is from Object.keys() iteration
        delete repo[id];
      }
    }),
  );
}
