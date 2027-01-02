create table if not exists place_index (
  id text primary key,
  kind text not null,
  name text not null,
  name_he text not null default '',
  name_en text not null default '',
  name_ar text not null default '',
  city text not null default '',
  address text not null default '',
  lat double precision not null,
  lng double precision not null,
  source text not null default 'osm'
);

create index if not exists place_index_bounds_idx on place_index (lat, lng);
create index if not exists place_index_kind_idx on place_index (kind);

create table if not exists place_index_meta (
  id integer primary key,
  refreshed_at timestamptz,
  restaurant_count integer not null default 0,
  hotel_count integer not null default 0,
  osm_restaurants integer not null default 0,
  osm_hotels integer not null default 0,
  fsq_restaurants integer not null default 0,
  fsq_hotels integer not null default 0,
  source text not null default '',
  last_error text not null default ''
);
