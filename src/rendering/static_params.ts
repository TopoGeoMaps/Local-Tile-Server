'use strict';

const ALLOW_STATIC_PARAMS = new Set([
  'path',
  'marker',
  'latlng',
  'padding',
  'maxzoom',
  'fill',
  'stroke',
  'width',
  'linecap',
  'linejoin',
  'border',
  'borderwidth',
]);

/**
 * Merges query and body into a null-prototype object.
 * Accumulates multiple values for the same key into arrays for a lossless merge.
 * @param {object} query Request query parameters.
 * @param {object} body Request body parameters.
 * @returns {object} The merged parameters.
 */
export function getSecureMergedParams(query, body) {
  const result = Object.create(null);

  const accumulate = (source) => {
    if (!source) return;
    if (typeof source !== 'object' || Array.isArray(source))
      throw new Error(`Invalid data.`);

    for (const [key, value] of Object.entries(source)) {
      if (!ALLOW_STATIC_PARAMS.has(key)) {
        continue;
      }

      const isPrimitive = value === null || typeof value !== 'object';
      const isPrimitiveArray =
        Array.isArray(value) &&
        value.every((v) => v === null || typeof v !== 'object');

      if (!isPrimitive && !isPrimitiveArray)
        throw new Error(
          `Invalid value type for key "${key}": nested objects are not allowed.`,
        );

      const ensureArray = (v) => (Array.isArray(v) ? v : [v]);
      if (key in result) {
        // eslint-disable-next-line security/detect-object-injection -- result is a null-prototype object; key is from validated source
        result[key] = ensureArray(result[key]).concat(ensureArray(value));
      } else {
        // eslint-disable-next-line security/detect-object-injection -- result is a null-prototype object; key is from validated source
        result[key] = value;
      }
    }
  };

  accumulate(query);
  accumulate(body);
  return result;
}
