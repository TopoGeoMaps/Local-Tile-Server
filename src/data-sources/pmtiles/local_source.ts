'use strict';

import fs from 'node:fs';

/**
 * Local file source for PMTiles using Node.js file descriptors.
 */
export class PMTilesFileSource {
  fd: number | null;

  /**
   * Creates a PMTilesFileSource instance.
   * @param {number} fd - The file descriptor for the opened PMTiles file.
   */
  constructor(fd: number) {
    this.fd = fd;
  }

  /**
   * Returns the unique key for this file source.
   * @returns {string} - The file descriptor, as a string.
   */
  getKey() {
    return String(this.fd);
  }

  /**
   * Reads a byte range from the local file.
   * @param {number} offset - The starting byte offset.
   * @param {number} length - The number of bytes to read.
   * @returns {Promise<object>} - A promise that resolves to an object containing the data as an ArrayBuffer.
   */
  async getBytes(offset: number, length: number) {
    const buffer = Buffer.alloc(length);
    await readFileBytes(this.fd as number, buffer, offset);
    const ab = buffer.buffer.slice(
      buffer.byteOffset,
      buffer.byteOffset + buffer.byteLength,
    );
    return { data: ab };
  }

  /**
   * Closes the underlying file descriptor for local PMTiles sources.
   * @returns {void}
   */
  close() {
    if (typeof this.fd === 'number') {
      const fd = this.fd;
      try {
        fs.closeSync(fd);
      } catch (err) {
        console.warn(`Failed to close PMTiles file descriptor ${fd}:`, err);
      } finally {
        this.fd = null;
      }
    }
  }
}

/**
 * Reads bytes from a file descriptor into a buffer.
 * @param {number} fd - The file descriptor.
 * @param {Buffer} buffer - The buffer to read data into.
 * @param {number} offset - The file offset to start reading from.
 * @returns {Promise<void>} - A promise that resolves when the read operation completes.
 */
async function readFileBytes(
  fd: number,
  buffer: Buffer,
  offset: number,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    fs.read(fd, buffer, 0, buffer.length, offset, (err) => {
      if (err) {
        return reject(err);
      }
      resolve();
    });
  });
}
