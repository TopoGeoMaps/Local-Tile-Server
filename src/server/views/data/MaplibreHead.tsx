'use strict';

import React from 'react';
import type { DataProps } from './types.js';

/**
 * The &lt;head&gt; for the MapLibre-based data view (vector inspector or
 * terrain/hillshade preview).
 * @param {DataProps} props Page data.
 * @returns {React.ReactElement} The head contents.
 */
export default function MaplibreHead({
  name,
  is_terrain,
  is_light,
  public_url,
  key_query,
  theme,
}: DataProps) {
  const dark = theme === 'dark';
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
      <script src={`${public_url}maplibre-gl.js${key_query}`}></script>
      <script src={`${public_url}maplibre-gl-inspect.js${key_query}`}></script>
      {!is_light && (
        <script src={`${public_url}elevation-control.js${key_query}`}></script>
      )}
      <style
        dangerouslySetInnerHTML={{
          __html: `
    body {background:${dark ? '#121212' : '#fff'};color:${dark ? '#e8e8e8' : '#333'};font-family:Arial, sans-serif;}
    ${
      is_terrain
        ? '#map { position:absolute; top:0; bottom:0; left:0; right:0; }'
        : '#map {position:absolute;top:0;left:0;right:250px;bottom:0;}'
    }
    h1 {position:absolute;top:5px;right:0;width:240px;margin:0;line-height:20px;font-size:20px;}
    #layerList {position:absolute;top:35px;right:0;bottom:0;width:240px;overflow:auto;background:${dark ? '#121212' : '#fff'};}
    #layerList div div {width:15px;height:15px;display:inline-block;}
    ${is_light ? '' : '.maplibre-ctrl-elevation { padding-left: 5px; padding-right: 5px; }'}
  `,
        }}
      />
    </head>
  );
}
