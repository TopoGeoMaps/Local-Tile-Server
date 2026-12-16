'use strict';

import type { LanguageLink, Translate } from '../../i18n/index.js';
import type { ThemeLink } from '../../theme.js';

export interface StyleItem {
  name?: string;
  serving_data?: unknown;
  serving_rendered?: { tileJSON?: { format?: string } } | null;
  xyz_link?: string;
  thumbnail?: string;
  viewer_hash?: string;
}

export interface DataItem {
  tileJSON: {
    name?: string;
    format?: string;
    basename?: string;
  };
  sourceType?: string;
  is_vector?: boolean;
  is_terrain?: boolean;
  xyz_link?: string;
  elevation_link?: string;
  thumbnail?: string;
  viewer_hash?: string;
  formatted_filesize?: string;
}

export interface IndexProps {
  styles: Record<string, StyleItem> | null;
  data: Record<string, DataItem> | null;
  server_version: string;
  public_url: string;
  is_light: boolean;
  key_query: string;
  key_query_part: string;
  lang: string;
  t: Translate;
  languages: LanguageLink[];
  theme: string;
  themes: ThemeLink[];
}
