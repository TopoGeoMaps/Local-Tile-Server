'use strict';

export const httpTester = /^https?:\/\//i;
export const s3Tester = /^s3:\/\//i; // Plain AWS S3 format
export const s3HttpTester = /^s3\+https?:\/\//i; // S3-compatible with custom endpoint
export const pmtilesTester = /^pmtiles:\/\//i;
export const mbtilesTester = /^mbtiles:\/\//i;

/**
 * Checks if a string is a valid HTTP/HTTPS URL.
 * @param {string} string - The string to check.
 * @returns {boolean} - True if the string is a valid HTTP/HTTPS URL.
 */
export function isValidHttpUrl(string) {
  try {
    return httpTester.test(string);
  } catch {
    return false;
  }
}

/**
 * Checks if a string is a valid S3 URL.
 * @param {string} string - The string to check.
 * @returns {boolean} - True if the string is a valid S3 URL.
 */
export function isS3Url(string) {
  try {
    return s3Tester.test(string) || s3HttpTester.test(string);
  } catch {
    return false;
  }
}

/**
 * Checks if a string is a valid remote URL (HTTP, HTTPS, or S3).
 * @param {string} string - The string to check.
 * @returns {boolean} - True if the string is a valid remote URL.
 */
export function isValidRemoteUrl(string) {
  try {
    return (
      httpTester.test(string) ||
      s3Tester.test(string) ||
      s3HttpTester.test(string)
    );
  } catch {
    return false;
  }
}

/**
 * Checks if a string uses the pmtiles:// protocol.
 * @param {string} string - The string to check.
 * @returns {boolean} - True if the string uses pmtiles:// protocol.
 */
export function isPMTilesProtocol(string) {
  try {
    return pmtilesTester.test(string);
  } catch {
    return false;
  }
}

/**
 * Checks if a string uses the mbtiles:// protocol.
 * @param {string} string - The string to check.
 * @returns {boolean} - True if the string uses mbtiles:// protocol.
 */
export function isMBTilesProtocol(string) {
  try {
    return mbtilesTester.test(string);
  } catch {
    return false;
  }
}
