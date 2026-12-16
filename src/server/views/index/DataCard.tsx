'use strict';

import React from 'react';
import type { DataItem } from './types.js';
import type { Translate } from '../../i18n/index.js';

/**
 * Renders a single data card in the "Data" box.
 * @param {object} props Component props.
 * @param {string} props.id Data source identifier (config key).
 * @param {DataItem} props.data Data source info.
 * @param {string} props.public_url Public URL prefix.
 * @param {string} props.key_query Query string suffix (e.g. "?key=...").
 * @param {Translate} props.t Translation function.
 * @returns {React.ReactElement} The data card.
 */
export default function DataCard({
  id,
  data,
  public_url,
  key_query,
  t,
}: {
  id: string;
  data: DataItem;
  public_url: string;
  key_query: string;
  t: Translate;
}) {
  return (
    <div className="item" data-id={id} data-name={data.tileJSON.name}>
      {data.thumbnail ? (
        <img
          src={`${public_url}data/${id}/${data.thumbnail}${key_query}`}
          alt={`${data.tileJSON.name} preview`}
        />
      ) : (
        <img
          src={`${public_url}images/placeholder.png${key_query}`}
          alt={`${data.tileJSON.name} preview`}
        />
      )}
      <div className="details">
        <h3>{data.tileJSON.name}</h3>
        <div className="identifier">
          {t('card.identifier')}: {id}
          {data.tileJSON.basename
            ? ` | ${t('card.file')}: ${data.tileJSON.basename}`
            : ''}
          {data.formatted_filesize
            ? ` | ${t('card.size')}: ${data.formatted_filesize}`
            : ''}
        </div>
        <div className="identifier">
          {t('card.type')}:{' '}
          {data.is_vector ? t('card.vector') : t('card.raster')}{' '}
          {t('card.dataSuffix')}
          {data.sourceType ? ` | ${t('card.ext')}: ${data.sourceType}` : ''}
        </div>
        <p className="services">
          {t('card.services')}:{' '}
          <a href={`${public_url}data/${id}.json${key_query}`}>
            {t('link.tileJson')}
          </a>
          {data.xyz_link && (
            <>
              {' '}
              |{' '}
              <a
                href="#"
                className="toggle-link"
                data-toggle-target={`link_data_${id}`}
                data-toggle-link={data.xyz_link}
              >
                {t('link.xyz')}
              </a>
            </>
          )}
          {data.elevation_link && (
            <>
              {' '}
              |{' '}
              <a
                href="#"
                className="toggle-link"
                data-toggle-target={`link_data_${id}`}
                data-toggle-link={data.elevation_link}
              >
                {t('link.elevation')}
              </a>
            </>
          )}
          <input
            id={`link_data_${id}`}
            type="text"
            defaultValue=""
            style={{ display: 'none' }}
          />
        </p>
      </div>
      <div className="viewers">
        {data.is_vector ? (
          <a
            className="btn"
            href={`${public_url}data/${id}/${key_query}${data.viewer_hash ?? ''}`}
          >
            {t('button.inspect')}
          </a>
        ) : (
          <>
            <a
              className="btn"
              href={`${public_url}data/${id}/${key_query}${data.viewer_hash ?? ''}`}
            >
              {t('button.view')}
            </a>
            {data.is_terrain && (
              <a
                className="btn"
                href={`${public_url}data/preview/${id}/${key_query}${data.viewer_hash ?? ''}`}
              >
                {t('button.previewTerrain')}
              </a>
            )}
          </>
        )}
      </div>
    </div>
  );
}
