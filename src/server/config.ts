'use strict';

import fs from 'node:fs';
import path from 'path';

/**
 * Loads the raw config object, either from opts.config or from the JSON file at opts.configPath.
 * @param {object} opts Program options.
 * @returns {{config: object, configPath: string|null}} The loaded config and the resolved config file path (if any).
 */
export function loadConfig(opts) {
  let config = opts.config || null;
  let configPath = null;
  if (opts.configPath) {
    configPath = path.resolve(opts.configPath);
    try {
      config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    } catch {
      console.log('ERROR: Config file not found or invalid!');
      console.log('   See README.md for instructions and sample data.');
      process.exit(1);
    }
  }
  if (!config) {
    console.log('ERROR: No config file not specified!');
    process.exit(1);
  }
  return { config, configPath };
}

/**
 * Resolves `options`/`paths` from the loaded config, validating that every configured path exists.
 * @param {object} config Loaded config object.
 * @param {string|null} configPath Resolved config file path (if any).
 * @param {string} __dirname Directory of the module this is resolved relative to (for icons/files defaults).
 * @returns {{options: object, paths: object}} Resolved options and paths.
 */
export function resolveOptions(config, configPath, __dirname) {
  const options = config.options || {};
  const paths = options.paths || {};
  options.paths = paths;
  paths.root = path.resolve(
    configPath ? path.dirname(configPath) : process.cwd(),
    paths.root || '',
  );
  paths.styles = path.resolve(paths.root, paths.styles || '');
  paths.fonts = path.resolve(paths.root, paths.fonts || '');
  paths.sprites = path.resolve(paths.root, paths.sprites || '');
  paths.mbtiles = path.resolve(paths.root, paths.mbtiles || '');
  paths.pmtiles = path.resolve(paths.root, paths.pmtiles || '');
  paths.icons = paths.icons
    ? path.resolve(paths.root, paths.icons)
    : path.resolve(__dirname, '../../public/resources/images');
  paths.files = paths.files
    ? path.resolve(paths.root, paths.files)
    : path.resolve(__dirname, '../../public/files');

  for (const type of Object.keys(paths)) {
    // eslint-disable-next-line security/detect-object-injection -- paths[type] constructed from validated config paths
    if (!fs.existsSync(paths[type])) {
      console.error(
        // eslint-disable-next-line security/detect-object-injection -- type is from Object.keys of paths config
        `The specified path for "${type}" does not exist (${paths[type]}).`,
      );
      process.exit(1);
    }
  }

  return { options, paths };
}

/**
 * Recursively get all files within a directory.
 * Inspired by https://stackoverflow.com/a/45130990/10133863
 * @param {string} directory Absolute path to a directory to get files from.
 * @param {string} iconsRoot Absolute path to the icon root (used to produce relative file paths).
 * @returns {Promise<string[]>} - A promise that resolves to an array of file paths relative to the icon directory.
 */
async function getFiles(directory, iconsRoot) {
  // Fetch all entries of the directory and attach type information
  const dirEntries = await fs.promises.readdir(directory, {
    withFileTypes: true,
  });

  // Iterate through entries and return the relative file-path to the icon directory if it is not a directory
  // otherwise initiate a recursive call
  const files = await Promise.all(
    dirEntries.map((dirEntry) => {
      const entryPath = path.resolve(directory, dirEntry.name);
      return dirEntry.isDirectory()
        ? getFiles(entryPath, iconsRoot)
        : entryPath.replace(iconsRoot + path.sep, '');
    }),
  );

  // Flatten the list of files to a single array
  return files.flat();
}

/**
 * Loads all available icons into `paths.availableIcons`.
 * @param {object} paths Paths object (mutated in place with `availableIcons`).
 * @returns {Promise<void>}
 */
export async function loadAvailableIcons(paths) {
  const files = await getFiles(paths.icons, paths.icons);
  paths.availableIcons = files;
}

/**
 * Loads the user-configured data decorator module, if any, setting `options.dataDecoratorFunc`.
 * @param {object} options Configuration options.
 * @param {object} paths Resolved paths (used for `paths.root`).
 * @returns {Promise<void>}
 */
export async function loadDataDecorator(options, paths) {
  if (!options.dataDecorator) {
    return;
  }
  try {
    const dataDecoratorPath = path.resolve(paths.root, options.dataDecorator);
    const module = await import(dataDecoratorPath);
    options.dataDecoratorFunc = module.default;
  } catch (e) {
    console.error(`Error loading data decorator: ${e}`);
    // Intentionally don't set options.dataDecoratorFunc - let it remain undefined
  }
}
