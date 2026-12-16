'use strict';

import path from 'path';
import sanitize from 'sanitize-filename';
import polyline from '@mapbox/polyline';
import { isValidHttpUrl } from '../utils/index.js';

const PATH_PATTERN =
  /^((fill|stroke|width|border|borderwidth):[^|]+\|)*(enc:.+|-?\d+(\.\d*)?,-?\d+(\.\d*)?(\|-?\d+(\.\d*)?,-?\d+(\.\d*)?)+)/;

/**
 * Parses coordinate pair provided to pair of floats and ensures the resulting
 * pair is a longitude/latitude combination depending on lnglat query parameter.
 * @param {Array<string>} coordinates Coordinate pair.
 * @param {object} query Request query parameters.
 * @returns {Array<number>|null} Parsed coordinate pair as [longitude, latitude] or null if invalid
 */
function parseCoordinatePair(coordinates, query) {
  const firstCoordinate = parseFloat(coordinates[0]);
  const secondCoordinate = parseFloat(coordinates[1]);

  // Ensure provided coordinates could be parsed and abort if not
  if (isNaN(firstCoordinate) || isNaN(secondCoordinate)) {
    return null;
  }

  // Check if coordinates have been provided as lat/lng pair instead of the
  // usual lng/lat pair and ensure resulting pair is lng/lat
  if (query.latlng === '1' || query.latlng === 'true') {
    return [secondCoordinate, firstCoordinate];
  }

  return [firstCoordinate, secondCoordinate];
}

/**
 * Parses a coordinate pair from query arguments and optionally transforms it.
 * @param {Array<string>} coordinatePair Coordinate pair.
 * @param {object} query Request query parameters.
 * @param {((coords: Array<number>) => Array<number>)|null} transformer Optional transform function.
 * @returns {Array<number>|null} Transformed coordinate pair or null if invalid.
 */
export function parseCoordinates(coordinatePair, query, transformer) {
  const parsedCoordinates = parseCoordinatePair(coordinatePair, query);

  if (!parsedCoordinates) {
    return null;
  }

  // Transform coordinates
  if (transformer) {
    try {
      return transformer(parsedCoordinates);
    } catch (error) {
      console.error('Error transforming coordinates:', error);
      return null;
    }
  }

  return parsedCoordinates;
}

/**
 * Parses paths provided via query into a list of path objects.
 * @param {object} query Request query parameters.
 * @param {((coords: Array<number>) => Array<number>)|null} transformer Optional transform function.
 * @returns {Array<Array<Array<number>>>} Array of paths.
 */
export function extractPathsFromQuery(query, transformer) {
  // Initiate paths array
  const paths = [];
  // Return an empty list if no paths have been provided
  if ('path' in query && !query.path) {
    return paths;
  }
  // Parse paths provided via path query argument
  if ('path' in query) {
    const providedPaths = Array.isArray(query.path) ? query.path : [query.path];
    // Iterate through paths, parse and validate them
    for (const providedPath of providedPaths) {
      let geometryString = providedPath;

      // Logic to strip style options (like stroke:red) from the front
      const parts = providedPath.split('|');
      let firstGeometryIndex = 0;
      for (const [index, part] of parts.entries()) {
        // A part is considered a style option if it contains ':' but is NOT an 'enc:' string or a coordinate
        if (part.includes(':') && !part.startsWith('enc:')) {
          // This is a style option, continue
          continue;
        } else {
          // This is the start of the geometry (enc: or coordinate)
          firstGeometryIndex = index;
          break;
        }
      }

      // If we found a geometry, set the geometryString to the rest of the path
      if (firstGeometryIndex > 0) {
        geometryString = parts.slice(firstGeometryIndex).join('|');
      }

      // Logic for pushing coords to path when path includes google polyline
      if (
        geometryString.includes('enc:') &&
        PATH_PATTERN.test(geometryString)
      ) {
        // +4 because 'enc:' is 4 characters, everything after 'enc:' is considered to be part of the polyline
        const encIndex = geometryString.indexOf('enc:') + 4;
        const coords = polyline
          .decode(geometryString.substring(encIndex))
          .map(([lat, lng]) => [lng, lat]);
        paths.push(coords);
      } else {
        // Iterate through paths, parse and validate them
        const currentPath = [];

        // Extract coordinate-list from path
        const pathParts = (geometryString || '').split('|');

        // Iterate through coordinate-list, parse the coordinates and validate them
        for (const pair of pathParts) {
          // Extract coordinates from coordinate pair
          const pairParts = pair.split(',');
          // Ensure we have two coordinates
          if (pairParts.length === 2) {
            const pair = parseCoordinates(pairParts, query, transformer);

            // Ensure coordinates could be parsed and skip them if not
            if (pair === null) {
              continue;
            }

            // Add the coordinate-pair to the current path if they are valid
            currentPath.push(pair);
          }
        }
        // Extend list of paths with current path if it contains coordinates
        if (currentPath.length) {
          paths.push(currentPath);
        }
      }
    }
  }
  return paths;
}

/**
 * Parses marker options provided via query and sets corresponding attributes
 * on marker object.
 * Options adhere to the following format
 * [optionName]:[optionValue]
 * @param {Array<string>} optionsList List of option strings.
 * @param {object} marker Marker object to configure.
 * @returns {void}
 */
function parseMarkerOptions(optionsList, marker) {
  for (const options of optionsList) {
    const optionParts = options.split(':');
    // Ensure we got an option name and value
    if (optionParts.length < 2) {
      continue;
    }

    switch (optionParts[0]) {
      // Scale factor to up- or downscale icon
      case 'scale': {
        // Scale factors must not be negative and should have reasonable bounds
        const scale = parseFloat(optionParts[1]);
        if (!isNaN(scale) && scale > 0 && scale < 10) {
          marker.scale = scale;
        } else {
          console.warn(`Invalid marker scale: ${optionParts[1]}`);
        }
        break;
      }
      // Icon offset as positive or negative pixel value in the following
      // format [offsetX],[offsetY] where [offsetY] is optional
      case 'offset': {
        const providedOffset = optionParts[1].split(',');
        const offsetX = parseFloat(providedOffset[0]);

        // Set X-axis offset
        if (!isNaN(offsetX) && Math.abs(offsetX) < 1000) {
          marker.offsetX = offsetX;
        }

        // Check if an offset has been provided for Y-axis
        if (providedOffset.length > 1) {
          const offsetY = parseFloat(providedOffset[1]);
          if (!isNaN(offsetY) && Math.abs(offsetY) < 1000) {
            marker.offsetY = offsetY;
          }
        }
        break;
      }
      default:
        console.warn(`Unknown marker option: ${optionParts[0]}`);
    }
  }
}

/**
 * Parses markers provided via query into a list of marker objects.
 * @param {object} query Request query parameters.
 * @param {object} options Configuration options.
 * @param {((coords: Array<number>) => Array<number>)|null} transformer Optional transform function.
 * @returns {Array<object>} An array of marker objects.
 */
export function extractMarkersFromQuery(query, options, transformer) {
  // Return an empty list if no markers have been provided
  if (!query.marker) {
    return [];
  }

  const markers = [];

  // Check if multiple markers have been provided and mimic a list if it's a
  // single marker.
  const providedMarkers = Array.isArray(query.marker)
    ? query.marker
    : [query.marker];

  // Iterate through provided markers which can have one of the following formats:
  // [location]|[pathToFileRelativeToConfiguredIconPath]
  // [location]|[pathToFile...]|[option]|[option]|...
  for (const providedMarker of providedMarkers) {
    if (typeof providedMarker !== 'string') {
      continue;
    }

    const markerParts = providedMarker.split('|');

    // Ensure we got at least a location and an icon uri
    if (markerParts.length < 2) {
      console.warn('Marker requires at least location and icon path');
      continue;
    }

    const locationParts = markerParts[0].split(',');

    // Ensure the locationParts contains two items
    if (locationParts.length !== 2) {
      console.warn('Marker location must have exactly 2 coordinates');
      continue;
    }

    let iconURI = markerParts[1];
    // Check if icon is served via http otherwise marker icons are expected to
    // be provided as filepaths relative to configured icon path
    const isRemoteURL = isValidHttpUrl(iconURI);
    const isDataURL = iconURI.startsWith('data:');
    if (!(isRemoteURL || isDataURL)) {
      // Sanitize URI with sanitize-filename
      // https://www.npmjs.com/package/sanitize-filename#details
      iconURI = sanitize(iconURI);

      // If the selected icon is not part of available icons skip it
      if (!options.paths.availableIcons.includes(iconURI)) {
        console.warn(`Icon not in available icons: ${iconURI}`);
        continue;
      }

      iconURI = path.resolve(options.paths.icons, iconURI);

      // When we encounter a remote icon check if the configuration explicitly allows them.
    } else if (isRemoteURL && options.allowRemoteMarkerIcons !== true) {
      console.warn('Remote marker icons not allowed');
      continue;
    } else if (isDataURL && options.allowInlineMarkerImages !== true) {
      console.warn('Inline marker images not allowed');
      continue;
    }

    // Ensure marker location could be parsed
    const location = parseCoordinates(locationParts, query, transformer);
    if (location === null) {
      console.warn('Failed to parse marker location');
      continue;
    }

    const marker = {
      location,
      icon: iconURI,
    };

    // Check if options have been provided
    if (markerParts.length > 2) {
      parseMarkerOptions(markerParts.slice(2), marker);
    }

    // Add marker to list
    markers.push(marker);
  }
  return markers;
}
