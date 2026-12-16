'use strict';

import { renderState } from './state.js';

/**
 * Starts periodic reporting of renderer pool size/active/waiting metrics.
 * @param {object} map The map registry entry (holds renderers/renderersStatic pools).
 * @param {string} id Style id, used as the metric label.
 * @returns {void}
 */
export function startPoolMetricsReporting(map, id) {
  const metricsModule = renderState.metricsModule;
  if (!metricsModule) {
    return;
  }

  map._metricsInterval = setInterval(() => {
    [map.renderers, map.renderersStatic].forEach((poolArr) => {
      poolArr.forEach((pool) => {
        if (!pool) return;
        try {
          const total = pool.size ?? 0;
          const available = pool.available ?? 0;
          metricsModule.renderPoolSize.set({ name: id }, total);
          metricsModule.renderPoolActive.set({ name: id }, total - available);
          metricsModule.renderPoolWaiting.set({ name: id }, pool.pending ?? 0);
        } catch (_) {
          /* pool may be mid-teardown */
        }
      });
    });
  }, 5000);
}
