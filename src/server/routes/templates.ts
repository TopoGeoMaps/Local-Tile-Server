'use strict';

import fs from 'node:fs';
import path from 'path';
import clone from 'clone';
import express from 'express';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SphericalMercator } from '@mapbox/sphericalmercator';
import { getTileUrls, getPublicUrl } from '../../utils/index.js';
import Index from '../views/Index.js';
import Viewer from '../views/Viewer.js';
import Data from '../views/Data.js';
import { renderWmtsXml } from '../views/wmts.js';
import {
  getTranslator,
  resolveLanguage,
  SUPPORTED_LANGUAGES,
} from '../i18n/index.js';
import { resolveTheme, SUPPORTED_THEMES } from '../theme.js';

const mercator = new SphericalMercator();

/**
 * Registers the static resource mount and the React-SSR-rendered routes
 * (index page, style viewer, WMTS XML, data view) on the given app.
 * @param {express.Application} app Express application.
 * @param {object} ctx Shared server context.
 * @param {object} ctx.options Configuration options.
 * @param {object} ctx.paths Resolved paths.
 * @param {object} ctx.opts Program options.
 * @param {object} ctx.packageJson Parsed package.json.
 * @param {boolean} ctx.isLight Whether running the "-light" variant.
 * @param {object} ctx.serving The `serving` registry (styles/rendered/data/fonts).
 * @param {string} ctx.__dirname Directory of the server module (for resolving public/ assets).
 * @returns {void}
 */
export function registerTemplateRoutes(app, ctx) {
  const { options, paths, opts, packageJson, isLight, serving, __dirname } =
    ctx;

  // ------------------------------------
  // serve web presentations
  app.use('/', express.static(path.join(__dirname, '../../public/resources')));

  /**
   * Reads the raw `Cookie` request header into a plain object. Avoids
   * pulling in the `cookie-parser` dependency for a single lookup.
   * @param {object} req Express request object.
   * @returns {Record<string, string>} Parsed cookie name/value pairs.
   */
  function parseCookies(req): Record<string, string> {
    const header = req.headers.cookie;
    const cookies: Record<string, string> = {};
    if (!header) {
      return cookies;
    }
    for (const part of header.split(';')) {
      const index = part.indexOf('=');
      if (index === -1) {
        continue;
      }
      const name = part.slice(0, index).trim();
      const value = part.slice(index + 1).trim();
      // eslint-disable-next-line security/detect-object-injection -- name comes from a fixed, small cookie header, not attacker-controlled property paths
      cookies[name] = decodeURIComponent(value);
    }
    return cookies;
  }

  /**
   * Builds the href for switching the current page to another language or
   * theme, preserving the current path and every other query parameter.
   * @param {object} req Express request object.
   * @param {string} param Query parameter to set (e.g. "lang" or "theme").
   * @param {string} value Target value for that parameter.
   * @returns {string} A relative URL (path + query string).
   */
  function buildQueryHref(req, param, value) {
    const url = new URL(req.originalUrl, 'http://localhost');
    url.searchParams.set(param, value);
    return `${url.pathname}${url.search}`;
  }

  /**
   * Adds the fields every page needs (version banner, public url, key query
   * string, language, etc) that previously lived in the shared Handlebars
   * context.
   * @param {object} data Page-specific data from a route's dataGetter.
   * @param {object} req Express request object.
   * @param {object} res Express response object.
   * @returns {Promise<object>} The same data object, with common fields added.
   */
  async function withCommonFields(data, req, res) {
    data['server_version'] = `${packageJson.name} v${packageJson.version}`;
    data['public_url'] = opts.publicUrl || '/';
    data['is_light'] = isLight;
    data['leaflet_retina'] = options.leafletRetina === true;
    data['key_query'] = req.query.key
      ? `?key=${encodeURIComponent(req.query.key)}`
      : '';
    // Note: plain "&" here, not "&amp;" - React/renderToStaticMarkup does its
    // own HTML-attribute escaping when this is interpolated into a JSX href.
    data['key_query_part'] = req.query.key
      ? `key=${encodeURIComponent(req.query.key)}&`
      : '';

    const queryLang = Array.isArray(req.query.lang)
      ? req.query.lang[0]
      : req.query.lang;
    const lang = resolveLanguage(queryLang || parseCookies(req).lang);
    if (queryLang) {
      res.cookie('lang', lang, {
        maxAge: 365 * 24 * 60 * 60 * 1000,
        sameSite: 'lax',
      });
    }
    data['lang'] = lang;
    data['t'] = await getTranslator(lang);
    data['languages'] = SUPPORTED_LANGUAGES.map((code) => ({
      code,
      active: code === lang,
      href: buildQueryHref(req, 'lang', code),
    }));

    const queryTheme = Array.isArray(req.query.theme)
      ? req.query.theme[0]
      : req.query.theme;
    const theme = resolveTheme(queryTheme || parseCookies(req).theme);
    if (queryTheme) {
      res.cookie('theme', theme, {
        maxAge: 365 * 24 * 60 * 60 * 1000,
        sameSite: 'lax',
      });
    }
    data['theme'] = theme;
    data['themes'] = SUPPORTED_THEMES.map((code) => ({
      code,
      active: code === theme,
      href: buildQueryHref(req, 'theme', code),
    }));

    return data;
  }

  /**
   * Registers a React-SSR-rendered HTML page.
   * @param {string} urlPath The URL path to serve the page at.
   * @param {(props: object) => React.ReactElement} Component The page component.
   * @param {(req: object) => object|null} dataGetter Builds the component's props, or returns null for a 404/next('route').
   * @returns {void}
   */
  function serveHtmlPage(urlPath, Component, dataGetter) {
    app.get(urlPath, async (req, res, next) => {
      if (opts.verbose >= 1) {
        console.log(`Serving page at path: ${urlPath}`);
      }
      const data = dataGetter(req);
      if (!data) {
        if (opts.verbose >= 1) {
          console.log(`Forwarding request for: ${urlPath} to next route`);
        }
        return next('route');
      }
      await withCommonFields(data, req, res);
      const html =
        '<!DOCTYPE html>' +
        renderToStaticMarkup(React.createElement(Component, data));
      return res.status(200).send(html);
    });
  }

  /**
   * Registers an XML page (currently only the WMTS capabilities document).
   * @param {string} urlPath The URL path to serve the page at.
   * @param {(props: object) => string} renderFn Builds the XML string from the page's data.
   * @param {(req: object) => object|null} dataGetter Builds the page's data, or returns null for a 404/next('route').
   * @returns {void}
   */
  function serveXmlPage(urlPath, renderFn, dataGetter) {
    app.get(urlPath, async (req, res, next) => {
      if (opts.verbose >= 1) {
        console.log(`Serving page at path: ${urlPath}`);
      }
      const data = dataGetter(req);
      if (!data) {
        if (opts.verbose >= 1) {
          console.log(`Forwarding request for: ${urlPath} to next route`);
        }
        return next('route');
      }
      await withCommonFields(data, req, res);
      res.set('Content-Type', 'text/xml');
      return res.status(200).send(renderFn(data));
    });
  }

  // ------------------------------------
  // index page (front page) - supports options.frontPage: false (disabled),
  // a custom html file path, or the default (list of styles/data).
  if (options.frontPage === false) {
    // disabled - no route registered, falls through to 404
  } else if (options.frontPage && options.frontPage.constructor === String) {
    const customFile = path.resolve(paths.root, options.frontPage);
    let customContent;
    try {
      customContent = fs.readFileSync(customFile);
    } catch (err) {
      console.error(`Error reading front page file: ${customFile}`, err);
      throw new Error(`Front page file not found: ${err.message}`, {
        cause: err,
      });
    }
    app.get('/', (req, res) => {
      if (opts.verbose >= 1) {
        console.log(`Serving custom front page: ${customFile}`);
      }
      res.status(200).send(customContent);
    });
  } else {
    /**
     * Handles requests for the index page, providing a list of available styles and data.
     * @param {object} req - Express request object.
     * @returns {object|null} Page props or null.
     */
    serveHtmlPage('/', Index, (req) => {
      let styles = {};
      for (const id of Object.keys(serving.styles || {})) {
        let style = {
          // eslint-disable-next-line security/detect-object-injection -- id is from Object.keys of serving.styles
          ...serving.styles[id],
          // eslint-disable-next-line security/detect-object-injection -- id is from Object.keys of serving.styles
          serving_data: serving.styles[id],
          // eslint-disable-next-line security/detect-object-injection -- id is from Object.keys of serving.styles
          serving_rendered: serving.rendered[id],
        };

        if (style.serving_rendered) {
          const { center } = style.serving_rendered.tileJSON;
          if (center) {
            style.viewer_hash = `#${center[2]}/${center[1].toFixed(
              5,
            )}/${center[0].toFixed(5)}`;

            const centerPx = mercator.px([center[0], center[1]], center[2]);
            // Set thumbnail default size to be 256px x 256px
            style.thumbnail = `${Math.floor(center[2])}/${Math.floor(
              centerPx[0] / 256,
            )}/${Math.floor(centerPx[1] / 256)}.png`;
          }

          const tileSize = 512;
          style.xyz_link = getTileUrls(
            req,
            style.serving_rendered.tileJSON.tiles,
            `styles/${id}`,
            tileSize,
            style.serving_rendered.tileJSON.format,
            opts.publicUrl,
            undefined,
            opts.allowedHosts,
          )[0];
        }

        // eslint-disable-next-line security/detect-object-injection -- id is from Object.keys of serving.styles
        styles[id] = style;
      }
      let datas = {};
      for (const id of Object.keys(serving.data || {})) {
        // eslint-disable-next-line security/detect-object-injection -- id is from Object.keys of serving.data
        let data = Object.assign({}, serving.data[id]);

        // eslint-disable-next-line security/detect-object-injection -- id is from Object.keys of serving.data
        const { tileJSON } = serving.data[id];
        const { center } = tileJSON;

        if (center) {
          data.viewer_hash = `#${center[2]}/${center[1].toFixed(
            5,
          )}/${center[0].toFixed(5)}`;
        }

        const tileSize = undefined;
        data.xyz_link = getTileUrls(
          req,
          tileJSON.tiles,
          `data/${id}`,
          tileSize,
          tileJSON.format,
          opts.publicUrl,
          {
            pbf: options.pbfAlias,
          },
          opts.allowedHosts,
        )[0];

        data.is_vector = tileJSON.format === 'pbf';
        if (!data.is_vector) {
          if (
            tileJSON.encoding === 'terrarium' ||
            tileJSON.encoding === 'mapbox'
          ) {
            if (!isLight) {
              data.elevation_link = getTileUrls(
                req,
                tileJSON.tiles,
                `data/${id}/elevation`,
                undefined,
                undefined,
                opts.publicUrl,
                undefined,
                opts.allowedHosts,
              )[0];
            }
            data.is_terrain = true;
          }
          if (center) {
            const centerPx = mercator.px([center[0], center[1]], center[2]);
            data.thumbnail = `${Math.floor(center[2])}/${Math.floor(
              centerPx[0] / 256,
            )}/${Math.floor(centerPx[1] / 256)}.${tileJSON.format}`;
          }
        }

        if (data.filesize) {
          let suffix = 'kB';
          let size = parseInt(tileJSON.filesize, 10) / 1024;
          if (size > 1024) {
            suffix = 'MB';
            size /= 1024;
          }
          if (size > 1024) {
            suffix = 'GB';
            size /= 1024;
          }
          data.formatted_filesize = `${size.toFixed(2)} ${suffix}`;
        }
        // eslint-disable-next-line security/detect-object-injection -- id is from Object.keys of serving.data
        datas[id] = data;
      }
      return {
        styles: Object.keys(styles).length ? styles : null,
        data: Object.keys(datas).length ? datas : null,
      };
    });
  }

  /**
   * Handles requests for a map viewer template for a specific style.
   * @param {object} req - Express request object.
   * @returns {object|null} Page props or null.
   */
  serveHtmlPage('/styles/:id/', Viewer, (req) => {
    const { id } = req.params;
    // eslint-disable-next-line security/detect-object-injection -- id is route parameter from URL
    const style = clone(((serving.styles || {})[id] || {}).styleJSON);

    if (!style) {
      return null;
    }
    return {
      ...style,
      id,
      // eslint-disable-next-line security/detect-object-injection -- id is route parameter from URL
      name: (serving.styles[id] || serving.rendered[id]).name,
      // eslint-disable-next-line security/detect-object-injection -- id is route parameter from URL
      serving_data: serving.styles[id],
      // eslint-disable-next-line security/detect-object-injection -- id is route parameter from URL
      serving_rendered: serving.rendered[id],
    };
  });

  /**
   * Handles requests for a Web Map Tile Service (WMTS) XML document.
   * @param {object} req - Express request object.
   * @returns {object|null} Page props or null.
   */
  serveXmlPage('/styles/:id/wmts.xml', renderWmtsXml, (req) => {
    const { id } = req.params;
    // eslint-disable-next-line security/detect-object-injection -- id is route parameter from URL
    const wmts = clone((serving.styles || {})[id]);

    if (!wmts) {
      return null;
    }

    if (Object.hasOwn(wmts, 'serve_rendered') && !wmts.serve_rendered) {
      return null;
    }

    return {
      ...wmts,
      id,
      // eslint-disable-next-line security/detect-object-injection -- id is route parameter from URL
      name: (serving.styles[id] || serving.rendered[id]).name,
      baseUrl: getPublicUrl(opts.publicUrl, req, opts.allowedHosts),
    };
  });

  /**
   * Handles requests for a data view template for a specific data source.
   * @param {object} req - Express request object.
   * @returns {object|null} Page props or null.
   */
  serveHtmlPage('/data{/:view}/:id/', Data, (req) => {
    const { id, view } = req.params;
    // eslint-disable-next-line security/detect-object-injection -- id is route parameter from URL
    const data = serving.data[id];

    if (!data) {
      return null;
    }
    const is_terrain =
      (data.tileJSON.encoding === 'terrarium' ||
        data.tileJSON.encoding === 'mapbox') &&
      view === 'preview';

    return {
      ...data,
      id,
      name: data.tileJSON.name,
      use_maplibre: data.tileJSON.format === 'pbf' || is_terrain,
      is_terrain: is_terrain,
      is_terrainrgb: data.tileJSON.encoding === 'mapbox',
      terrain_encoding: data.tileJSON.encoding,
      is_light: isLight,
    };
  });
}
