create table if not exists places (
  id text primary key,
  kind text not null,
  name text not null,
  lat double precision not null,
  lng double precision not null,
  updated_at timestamptz not null default now()
);

create table if not exists place_reviews (
  id text primary key,
  place_id text not null references places(id),
  user_id text not null references users(id),
  stars integer not null,
  body text not null,
  photo_id text not null,
  photo_url text not null,
  lat double precision,
  lng double precision,
  on_site boolean not null default false,
  hidden boolean not null default false,
  report_count integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists place_review_reports (
  review_id text not null references place_reviews(id),
  user_id text not null references users(id),
  created_at timestamptz not null default now(),
  primary key (review_id, user_id)
);

alter table requests add column if not exists place_id text;
alter table requests add column if not exists place_kind text;

create index if not exists place_reviews_place_created_idx on place_reviews (place_id, created_at desc);
create index if not exists requests_place_idx on requests (place_id, status);
