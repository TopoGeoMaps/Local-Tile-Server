'use strict';

import React from 'react';
import { CLIENT_SCRIPT } from './index/client_script.js';
import StyleCard from './index/StyleCard.js';
import DataCard from './index/DataCard.js';
import Header from './index/Header.js';
// import FilterBox from './index/FilterBox.js';
import Footer from './index/Footer.js';
import type { IndexProps } from './index/types.js';

export type { IndexProps } from './index/types.js';

/**
 * Front page: lists all configured styles and data sources.
 * @param {IndexProps} props Page data (styles/data + global template context).
 * @returns {React.ReactElement} The index page.
 */
export default function Index(props: IndexProps) {
  const {
    styles,
    data,
    public_url,
    is_light,
    key_query,
    key_query_part,
    server_version,
    lang,
    t,
    languages,
    theme,
    themes,
  } = props;

  return (
    <html lang={lang} data-theme={theme}>
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{t('index.title')}</title>
        <link
          rel="stylesheet"
          type="text/css"
          href={`${public_url}index.css${key_query}`}
        />
      </head>
      <body>
        <section>
          <Header
            public_url={public_url}
            key_query={key_query}
            is_light={is_light}
            t={t}
            languages={languages}
            themes={themes}
          />
          {/* <FilterBox t={t} /> */}
          {styles && (
            <>
              <h2 className="box-header">{t('section.styles')}</h2>
              <div className="box">
                {Object.entries(styles).map(([id, style]) => (
                  <StyleCard
                    key={id}
                    id={id}
                    style={style}
                    public_url={public_url}
                    key_query={key_query}
                    key_query_part={key_query_part}
                    t={t}
                  />
                ))}
              </div>
            </>
          )}
          {data && (
            <>
              <h2 className="box-header">{t('section.data')}</h2>
              <div className="box">
                {Object.entries(data).map(([id, item]) => (
                  <DataCard
                    key={id}
                    id={id}
                    data={item}
                    public_url={public_url}
                    key_query={key_query}
                    t={t}
                  />
                ))}
              </div>
            </>
          )}
        </section>
        <Footer
          public_url={public_url}
          key_query={key_query}
          server_version={server_version}
          t={t}
        />
        <script dangerouslySetInnerHTML={{ __html: CLIENT_SCRIPT }} />
      </body>
    </html>
  );
}
