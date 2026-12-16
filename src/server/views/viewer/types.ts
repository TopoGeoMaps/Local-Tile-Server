'use strict';

export interface ViewerProps {
  id: string;
  name: string;
  public_url: string;
  key_query: string;
  leaflet_retina: boolean;
  lang: string;
  theme: string;
}
