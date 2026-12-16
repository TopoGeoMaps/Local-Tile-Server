'use strict';

import React from 'react';
import type { Translate } from '../../i18n/index.js';

/**
 * The "filter styles and data by name" search box. Wired up to the page's
 * client script (see client_script.ts) via the #filter id, not a React handler.
 * @param {object} props Component props.
 * @param {Translate} props.t Translation function.
 * @returns {React.ReactElement} The filter box.
 */
export default function FilterBox({ t }: { t: Translate }) {
  return (
    <>
      <h2 className="box-header">{t('filter.boxHeader')}</h2>
      <div className="box">
        <div className="filter-item">
          <div className="filter-details">
            <h3>{t('filter.heading')}</h3>
            <input
              id="filter"
              type="text"
              placeholder={t('filter.placeholder')}
              autoFocus
            />
          </div>
        </div>
      </div>
    </>
  );
}
