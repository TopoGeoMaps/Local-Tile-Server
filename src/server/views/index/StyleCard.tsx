'use strict';

import React from 'react';
import type { StyleItem } from './types.js';
import type { Translate } from '../../i18n/index.js';

/**
 * Renders a single style card in the "Styles" box.
 * @param {object} props Component props.
 * @param {string} props.id Style identifier (config key).
 * @param {StyleItem} props.style Style data.
 * @param {string} props.public_url Public URL prefix.
 * @param {string} props.key_query Query string suffix (e.g. "?key=...").
 * @param {string} props.key_query_part Query string prefix without the leading "?" (e.g. "key=...&").
 * @param {Translate} props.t Translation function.
 * @returns {React.ReactElement} The style card.
 */
export default function StyleCard({
  id,
  style,
  public_url,
  key_query,
  key_query_part,
  t,
}: {
  id: string;
  style: StyleItem;
  public_url: string;
  key_query: string;
  key_query_part: string;
  t: Translate;
}) {
  return (
    <div className="item" data-id={id} data-name={style.name}>
      {style.thumbnail ? (
        <img
          src={`${public_url}styles/${id}/${style.thumbnail}${key_query}`}
          alt={`${style.name} preview`}
        />
      ) : (
        <img
          src={`${public_url}images/placeholder.png${key_query}`}
          alt={`${style.name} preview`}
        />
      )}
      <div className="details">
        <h3>{style.name}</h3>
        <p className="identifier">
          {t('card.identifier')}: {id}
        </p>
        <p className="services">
          {t('card.services')}:
          {style.serving_data && (
            <>
              {' '}
              <a href={`${public_url}styles/${id}/style.json${key_query}`}>
                {t('link.glStyle')}
              </a>
            </>
          )}
          {style.serving_rendered && (
            <>
              {' '}
              {style.serving_data && '| '}
              <a href={`${public_url}styles/512/${id}.json${key_query}`}>
                {t('link.tileJson')}
              </a>
            </>
          )}
          {style.serving_rendered && (
            <>
              {' '}
              |{' '}
              <a href={`${public_url}styles/${id}/wmts.xml${key_query}`}>
                {t('link.wmts')}
              </a>
            </>
          )}
          {style.xyz_link && (
            <>
              {' '}
              |{' '}
              <a
                href="#"
                className="toggle-link"
                data-toggle-target={`xyz_style_${id}`}
                data-toggle-link={style.xyz_link}
              >
                {t('link.xyz')}
              </a>
              <input
                id={`xyz_style_${id}`}
                type="text"
                defaultValue=""
                style={{ display: 'none' }}
              />
            </>
          )}
        </p>
      </div>
      <div className="viewers">
        {style.serving_data && style.serving_rendered && (
          <a
            className="btn"
            href={`${public_url}styles/${id}/${key_query}${style.viewer_hash ?? ''}`}
          >
            {t('button.viewer')}
          </a>
        )}
        {style.serving_rendered && (
          <a
            className="btn"
            href={`${public_url}styles/${id}/?${key_query_part}raster${style.viewer_hash ?? ''}`}
          >
            {t('button.raster')}
          </a>
        )}
        {style.serving_data && (
          <a
            className="btn"
            href={`${public_url}styles/${id}/?${key_query_part}vector${style.viewer_hash ?? ''}`}
          >
            {t('button.vector')}
          </a>
        )}
      </div>
    </div>
  );
}
