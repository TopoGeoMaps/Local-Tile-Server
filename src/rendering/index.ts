'use strict';

// SECTION START
//
// The order of the two imports below is important.
// For an unknown reason, if the order is reversed, rendering can crash.
// This happens on ARM:
//  > terminate called after throwing an instance of 'std::runtime_error'
//  > what():  Cannot read GLX extensions.
import 'canvas';
import '@maplibre/maplibre-gl-native';
//
// SECTION END

import { init } from './app.js';
import { add } from './style_registration.js';
import { remove, clear } from './repo.js';
import { getBatchElevationsFromTile } from './elevation.js';

export { getSecureMergedParams } from './static_params.js';

export const serve_rendered = {
  init,
  add,
  remove,
  clear,
  getBatchElevationsFromTile,
};
