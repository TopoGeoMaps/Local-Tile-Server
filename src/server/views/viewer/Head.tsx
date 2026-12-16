'use strict';

import React from 'react';

/**
 * The viewer page's &lt;head&gt;: title, MapLibre/Leaflet assets, and the
 * inline styles for the Leaflet raster fallback (layer-toggle icons etc).
 * @param {object} props Component props.
 * @param {string} props.name Style name, used in the page title.
 * @param {string} props.public_url Public URL prefix.
 * @param {string} props.key_query Query string suffix (e.g. "?key=...").
 * @param {string} props.theme Resolved theme ("dark" or "light"), used for the loading background.
 * @returns {React.ReactElement} The head contents.
 */
export default function Head({
  name,
  public_url,
  key_query,
  theme,
}: {
  name: string;
  public_url: string;
  key_query: string;
  theme: string;
}) {
  return (
    <head>
      <meta charSet="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <title>{`${name} - TileServer GL`}</title>
      <link
        rel="stylesheet"
        type="text/css"
        href={`${public_url}maplibre-gl.css${key_query}`}
      />
      <link
        rel="stylesheet"
        type="text/css"
        href={`${public_url}maplibre-gl-inspect.css${key_query}`}
      />
      <link
        rel="stylesheet"
        type="text/css"
        href={`${public_url}leaflet.css${key_query}`}
      />
      <script src={`${public_url}maplibre-gl.js${key_query}`}></script>
      <script src={`${public_url}maplibre-gl-inspect.js${key_query}`}></script>
      <script src={`${public_url}leaflet.js${key_query}`}></script>
      <script src={`${public_url}leaflet-hash.js${key_query}`}></script>
      <style
        dangerouslySetInnerHTML={{
          __html: `
    body { margin:0; padding:0; background: ${theme === 'dark' ? '#121212' : '#fff'}; }
    #map { position:absolute; top:0; bottom:0; width:100%; }
    .leaflet-control-layers-toggle {
      background-image: url(${public_url}images/layers.png${key_query});
      width: 36px;
      height: 36px;
    }
    .leaflet-retina .leaflet-control-layers-toggle {
      background-image: url(${public_url}images/layers-2x.png${key_query});
      background-size: 26px 26px;
    }
    .leaflet-default-icon-path {
      background-image: url(${public_url}images/marker-icon.png${key_query});
    }
  `,
        }}
      />
    </head>
  );
}
