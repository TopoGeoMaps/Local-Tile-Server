'use strict';

import sharp from 'sharp';
import { mercator } from './mercator.js';
import { renderState } from './state.js';
import { renderWatermark, renderAttribution } from './overlay/index.js';

/**
 * Responds with an image.
 * @param {object} options Configuration options.
 * @param {object} item Item object containing map and other information.
 * @param {number} z Zoom level.
 * @param {number} lon Longitude of the center.
 * @param {number} lat Latitude of the center.
 * @param {number} bearing Map bearing.
 * @param {number} pitch Map pitch.
 * @param {number} width Width of the image.
 * @param {number} height Height of the image.
 * @param {number} scale Scale factor.
 * @param {string} format Image format.
 * @param {object} res Express response object.
 * @param {Buffer|null} overlay Optional overlay image.
 * @param {string} mode Rendering mode ('tile' or 'static').
 * @param {string|null} id Style or dataset ID for metrics labeling.
 * @returns {Promise<void>}
 */
export async function respondImage(
  options,
  item,
  z,
  lon,
  lat,
  bearing,
  pitch,
  width,
  height,
  scale,
  format,
  res,
  overlay = null,
  mode = 'tile',
  id = null,
) {
  if (
    Math.abs(lon) > 180 ||
    Math.abs(lat) > 85.06 ||
    lon !== lon ||
    lat !== lat
  ) {
    return res.status(400).send('Invalid center');
  }

  if (
    Math.min(width, height) <= 0 ||
    Math.max(width, height) * scale > (options.maxSize || 2048) ||
    width !== width ||
    height !== height
  ) {
    return res.status(400).send('Invalid size');
  }

  if (format === 'png' || format === 'webp') {
    /* empty */
  } else if (format === 'jpg' || format === 'jpeg') {
    format = 'jpeg';
  } else {
    return res.status(400).send('Invalid format');
  }

  const tileMargin = Math.max(options.tileMargin || 0, 0);
  let pool;
  if (mode === 'tile' && tileMargin === 0) {
    // eslint-disable-next-line security/detect-object-injection -- scale is validated by allowedScales
    pool = item.map.renderers[scale];
  } else {
    // eslint-disable-next-line security/detect-object-injection -- scale is validated by allowedScales
    pool = item.map.renderersStatic[scale];
  }

  if (!pool) {
    console.error(`Pool not found for scale ${scale}, mode ${mode}`);
    return res.status(500).send('Renderer pool not configured');
  }

  pool.acquire(async (err, renderer) => {
    const renderStart = process.hrtime.bigint();
    const metricsModule = renderState.metricsModule;
    // Check if pool.acquire failed or returned null/invalid renderer
    if (err) {
      console.error('Failed to acquire renderer from pool:', err);
      if (!res.headersSent) {
        if (metricsModule) {
          metricsModule.tileErrorsTotal.inc({ type: 'rendered', name: id });
        }
        return res.status(503).send('Renderer pool error');
      }
      return;
    }

    if (!renderer) {
      console.error(
        'Renderer is null - likely crashed or failed to initialize',
      );
      if (!res.headersSent) {
        if (metricsModule) {
          metricsModule.tileErrorsTotal.inc({ type: 'rendered', name: id });
        }
        return res.status(503).send('Renderer unavailable');
      }
      return;
    }

    // Validate renderer has required methods (basic health check)
    if (typeof renderer.render !== 'function') {
      console.error('Renderer is invalid - missing render method');
      try {
        pool.removeBadObject(renderer);
      } catch (e) {
        console.error('Error removing bad renderer:', e);
      }
      if (!res.headersSent) {
        if (metricsModule) {
          metricsModule.tileErrorsTotal.inc({ type: 'rendered', name: id });
        }
        return res.status(503).send('Renderer invalid');
      }
      return;
    }

    // For 512px tiles, use the actual maplibre-native zoom. For 256px tiles, use zoom - 1
    let mlglZ;
    if (width === 512) {
      mlglZ = Math.max(0, z);
    } else {
      mlglZ = Math.max(0, z - 1);
    }

    const params = {
      zoom: mlglZ,
      center: [lon, lat],
      bearing,
      pitch,
      width,
      height,
    };

    // HACK(Part 1) 256px tiles are a zoom level lower than maplibre-native default tiles. this hack allows tileserver-gl to support zoom 0 256px tiles, which would actually be zoom -1 in maplibre-native. Since zoom -1 isn't supported, a double sized zoom 0 tile is requested and resized in Part 2.
    if (z === 0 && width === 256) {
      params.width *= 2;
      params.height *= 2;
    }
    // END HACK(Part 1)

    if (z > 0 && tileMargin > 0) {
      params.width += tileMargin * 2;
      params.height += tileMargin * 2;
    }

    // Set a timeout for the render operation to detect hung renderers
    const renderTimeout = setTimeout(() => {
      console.error('Renderer timeout - destroying hung renderer');

      try {
        pool.removeBadObject(renderer);
      } catch (e) {
        console.error('Error removing timed-out renderer:', e);
      }

      if (!res.headersSent) {
        res.status(503).send('Renderer timeout');
      }
    }, 30000); // 30 second timeout

    try {
      renderer.render(params, (err, data) => {
        clearTimeout(renderTimeout);

        if (res.headersSent) {
          // Timeout already fired and sent response, don't process
          return;
        }

        if (err) {
          console.error('Render error:', err);
          try {
            pool.removeBadObject(renderer);
          } catch (e) {
            console.error('Error removing failed renderer:', e);
          }
          if (!res.headersSent) {
            if (metricsModule) {
              metricsModule.tileErrorsTotal.inc({ type: 'rendered', name: id });
            }
            return res
              .status(500)
              .header('Content-Type', 'text/plain')
              .send(err);
          }
          return;
        }

        // Only release if render was successful
        pool.release(renderer);

        const image = sharp(data, {
          raw: {
            premultiplied: true,
            width: params.width * scale,
            height: params.height * scale,
            channels: 4,
          },
        });

        if (z > 0 && tileMargin > 0) {
          const y = mercator.px(params.center as [number, number], z)[1];
          const yoffset = Math.max(
            Math.min(0, y - 128 - tileMargin),
            y + 128 + tileMargin - Math.pow(2, z + 8),
          );
          image.extract({
            left: tileMargin * scale,
            top: (tileMargin + yoffset) * scale,
            width: width * scale,
            height: height * scale,
          });
        }

        // HACK(Part 2) 256px tiles are a zoom level lower than maplibre-native default tiles. this hack allows tileserver-gl to support zoom 0 256px tiles, which would actually be zoom -1 in maplibre-native. Since zoom -1 isn't supported, a double sized zoom 0 tile is requested and resized here.
        if (z === 0 && width === 256) {
          image.resize(width * scale, height * scale);
        }

        const composites = [];
        if (overlay) {
          composites.push({ input: overlay });
        }
        if (item.watermark) {
          const canvas = renderWatermark(width, height, scale, item.watermark);
          composites.push({ input: canvas.toBuffer() });
        }

        if (mode === 'static' && item.staticAttributionText) {
          const canvas = renderAttribution(
            width,
            height,
            scale,
            item.staticAttributionText,
          );
          composites.push({ input: canvas.toBuffer() });
        }

        if (composites.length > 0) {
          image.composite(composites);
        }

        // Legacy formatQuality is deprecated but still works
        const formatQualities = options.formatQuality || {};
        if (Object.keys(formatQualities).length !== 0) {
          console.log(
            'WARNING: The formatQuality option is deprecated and has been replaced with formatOptions. Please see the documentation. The values from formatQuality will be used if a quality setting is not provided via formatOptions.',
          );
        }
        // eslint-disable-next-line security/detect-object-injection -- format is validated above
        const formatQuality = formatQualities[format];
        // eslint-disable-next-line security/detect-object-injection -- format is validated above
        const formatOptions = (options.formatOptions || {})[format] || {};

        if (format === 'png') {
          image.png({
            progressive: formatOptions.progressive,
            compressionLevel: formatOptions.compressionLevel,
            adaptiveFiltering: formatOptions.adaptiveFiltering,
            palette: formatOptions.palette,
            quality: formatOptions.quality,
            effort: formatOptions.effort,
            colors: formatOptions.colors,
            dither: formatOptions.dither,
          });
        } else if (format === 'jpeg') {
          image.jpeg({
            quality: formatOptions.quality || formatQuality || 80,
            progressive: formatOptions.progressive,
          });
        } else if (format === 'webp') {
          image.webp({ quality: formatOptions.quality || formatQuality || 90 });
        }

        image.toBuffer((err, buffer, info) => {
          if (err || !buffer) {
            console.error('Sharp error:', err);
            if (!res.headersSent) {
              if (metricsModule) {
                metricsModule.tileErrorsTotal.inc({
                  type: 'rendered',
                  name: id,
                });
              }
              return res.status(500).send('Image processing failed');
            }
            return;
          }

          if (!res.headersSent) {
            if (metricsModule) {
              const renderDurationSec =
                Number(process.hrtime.bigint() - renderStart) / 1e9;
              metricsModule.tilesServedTotal.inc({
                type: 'rendered',
                name: id,
              });
              const zoomLabel =
                process.env.TILESERVER_GL_METRICS_ZOOM === 'true'
                  ? String(z)
                  : 'all';
              metricsModule.tileRenderDuration.observe(
                { name: id, zoom: zoomLabel },
                renderDurationSec,
              );
            }
            res.set({
              'Last-Modified': item.lastModified,
              'Content-Type': `image/${format}`,
            });
            return res.status(200).send(buffer);
          }
        });
      });
    } catch (error) {
      clearTimeout(renderTimeout);
      console.error('Unexpected error during render:', error);
      try {
        pool.removeBadObject(renderer);
      } catch (e) {
        console.error('Error removing renderer after error:', e);
      }
      if (!res.headersSent) {
        if (metricsModule) {
          metricsModule.tileErrorsTotal.inc({ type: 'rendered', name: id });
        }
        return res.status(500).send('Render failed');
      }
    }
  });
}
