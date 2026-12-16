'use strict';

export interface DataProps {
  id: string;
  name: string;
  use_maplibre: boolean;
  is_terrain: boolean;
  is_terrainrgb: boolean;
  terrain_encoding: string;
  is_light: boolean;
  public_url: string;
  key_query: string;
  lang: string;
  theme: string;
}
