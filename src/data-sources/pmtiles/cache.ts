'use strict';

import fs from 'node:fs';
import { PMTiles, FetchSource } from 'pmtiles';
import { isValidHttpUrl, isS3Url } from '../../utils/url_schemes.js';
import { S3Source } from './s3_source.js';
import { PMTilesFileSource } from './local_source.js';

// Cache for PMTiles objects to avoid creating multiple instances for the same URL
const pmtilesCache = new Map();

/**
 * Closes a PMTiles instance if it owns a closeable local file source.
 * @param {PMTiles} pmtiles - The PMTiles instance to close.
 * @returns {void}
 */
function closePMTiles(pmtiles) {
  if (!pmtiles) {
    return;
  }

  const source = pmtiles.source;
  if (source && typeof source.close === 'function') {
    source.close();
  }
}

/**
 * Opens a PMTiles file from local filesystem, HTTP URL, or S3 URL.
 * Uses caching to avoid creating multiple PMTiles instances for the same file.
 * @param {string} filePath - The path to the PMTiles file.
 * @param {string} [s3Profile] - Optional AWS credential profile name.
 * @param {boolean} [requestPayer] - Optional flag for requester pays buckets.
 * @param {string} [s3Region] - Optional AWS region.
 * @param {string} [s3UrlFormat] - Optional S3 URL format: 'aws' or 'custom'.
 * @param {number} [verbose] - Verbosity level (1-3). 1=important, 2=detailed, 3=debug/all requests.
 * @returns {PMTiles} - A PMTiles instance.
 */
export function openPMtiles(
  filePath,
  s3Profile,
  requestPayer,
  s3Region,
  s3UrlFormat,
  verbose = 0,
) {
  // Create a cache key that includes all parameters that affect the source
  const cacheKey = JSON.stringify({
    filePath,
    s3Profile,
    requestPayer,
    s3Region,
    s3UrlFormat,
  });

  // Check if we already have a PMTiles object for this configuration
  if (pmtilesCache.has(cacheKey)) {
    if (verbose >= 2) {
      console.log(`Using cached PMTiles instance for: ${filePath}`);
    }
    return pmtilesCache.get(cacheKey);
  }

  let pmtiles;

  if (isS3Url(filePath)) {
    if (verbose >= 2) {
      console.log(`Opening PMTiles from S3: ${filePath}`);
    }
    const source = new S3Source(
      filePath,
      s3Profile,
      requestPayer,
      s3Region,
      s3UrlFormat,
      verbose,
    );
    pmtiles = new PMTiles(source);
  } else if (isValidHttpUrl(filePath)) {
    if (verbose >= 2) {
      console.log(`Opening PMTiles from HTTP: ${filePath}`);
    }
    const source = new FetchSource(filePath);
    pmtiles = new PMTiles(source);
  } else {
    if (verbose >= 2) {
      console.log(`Opening PMTiles from local file: ${filePath}`);
    }

    const fd = fs.openSync(filePath, 'r');
    const source = new PMTilesFileSource(fd);
    pmtiles = new PMTiles(source);
  }

  // Cache the PMTiles object
  pmtilesCache.set(cacheKey, pmtiles);

  return pmtiles;
}

/**
 * Clears the PMTiles cache and closes any local file descriptors owned by cached sources.
 * @returns {void}
 */
export function clearPMtilesCache() {
  for (const pmtiles of pmtilesCache.values()) {
    closePMTiles(pmtiles);
  }
  pmtilesCache.clear();
}
