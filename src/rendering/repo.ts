'use strict';

/**
 * Removes an item from the repository.
 * @param {object} repo Repository object.
 * @param {string} id ID of the item to remove.
 * @returns {void}
 */
export function remove(repo, id) {
  // eslint-disable-next-line security/detect-object-injection -- id is function parameter for removal
  const item = repo[id];
  if (item) {
    if (item.map._metricsInterval) {
      clearInterval(item.map._metricsInterval);
    }
    Object.keys(item.map.sources || {}).forEach((sourceId) => {
      // eslint-disable-next-line security/detect-object-injection -- sourceId is from Object.keys() iteration
      const source = item.map.sources[sourceId];
      // eslint-disable-next-line security/detect-object-injection -- sourceId is from Object.keys() iteration
      const sourceType = item.map.sourceTypes[sourceId];
      if (
        sourceType === 'mbtiles' &&
        source &&
        typeof source.close === 'function'
      ) {
        source.close((err) => {
          if (err) {
            console.warn('Failed to close MBTiles source:', err);
          }
        });
      }
    });
    item.map.renderers.forEach((pool) => {
      pool.close();
    });
    item.map.renderersStatic.forEach((pool) => {
      pool.close();
    });
  }
  // eslint-disable-next-line security/detect-object-injection -- id is function parameter for removal
  delete repo[id];
}

/**
 * Removes all items from the repository and closes owned local data sources.
 * @param {object} repo Repository object.
 * @returns {Promise<void>}
 */
export async function clear(repo) {
  await Promise.all(
    Object.keys(repo).map(async (id) => {
      // eslint-disable-next-line security/detect-object-injection -- id is from Object.keys() iteration
      const item = repo[id];
      try {
        if (!item) {
          return;
        }

        await Promise.all(
          Object.keys(item.map.sources || {}).map(async (sourceId) => {
            // eslint-disable-next-line security/detect-object-injection -- sourceId is from Object.keys() iteration
            const source = item.map.sources[sourceId];
            // eslint-disable-next-line security/detect-object-injection -- sourceId is from Object.keys() iteration
            const sourceType = item.map.sourceTypes[sourceId];
            if (
              sourceType === 'mbtiles' &&
              source &&
              typeof source.close === 'function'
            ) {
              await new Promise<void>((resolve) => {
                source.close((err: any) => {
                  if (err) {
                    console.warn(
                      `Failed to close MBTiles source "${sourceId}" while clearing rendered repo entry "${id}":`,
                      err,
                    );
                  }
                  resolve();
                });
              });
            }
          }),
        );
        item.map.renderers.forEach((pool) => {
          pool.close();
        });
        item.map.renderersStatic.forEach((pool) => {
          pool.close();
        });
      } catch (err) {
        console.warn(`Failed to clear rendered repo entry "${id}":`, err);
      } finally {
        // eslint-disable-next-line security/detect-object-injection -- id is from Object.keys() iteration
        delete repo[id];
      }
    }),
  );
}
