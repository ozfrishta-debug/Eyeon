create table if not exists users (
  id text primary key,
  display_name text not null,
  wallet_cents integer not null default 5000,
  created_at timestamptz not null default now()
);

create table if not exists sessions (
  token text primary key,
  user_id text not null references users(id),
  created_at timestamptz not null default now()
);

create table if not exists businesses (
  id text primary key,
  name text not null,
  category text not null,
  city text not null,
  address text not null,
  description text not null,
  lat double precision not null,
  lng double precision not null,
  created_by text references users(id),
  created_at timestamptz not null default now()
);

create table if not exists photos (
  id text primary key,
  mime text not null,
  bytes bytea not null,
  created_at timestamptz not null default now()
);

create table if not exists requests (
  id text primary key,
  requester_id text not null references users(id),
  business_id text references businesses(id),
  lat double precision not null,
  lng double precision not null,
  place_name text not null,
  prompt text not null,
  bounty_cents integer not null,
  status text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  fulfilled_at timestamptz,
  photographer_id text references users(id),
  photo_url text,
  photo_id text,
  capture_lat double precision,
  capture_lng double precision,
  location_mode text,
  captured_at timestamptz,
  extra_tip_cents integer not null default 0
);

create table if not exists reviews (
  id text primary key,
  business_id text not null references businesses(id),
  user_id text not null references users(id),
  stars integer not null,
  body text not null default '',
  created_at timestamptz not null default now(),
  unique (business_id, user_id)
);

create table if not exists ledger (
  id text primary key,
  user_id text not null references users(id),
  amount_cents integer not null,
  kind text not null,
  request_id text,
  created_at timestamptz not null default now()
);

create table if not exists events (
  id bigserial primary key,
  kind text not null,
  payload text not null,
  created_at timestamptz not null default now()
);

create table if not exists app_meta (
  key text primary key,
  value text not null
);

create index if not exists requests_status_idx on requests (status, created_at desc);
create index if not exists requests_business_idx on requests (business_id);
create index if not exists reviews_business_idx on reviews (business_id, created_at desc);
create index if not exists businesses_city_idx on businesses (city);
create index if not exists sessions_user_idx on sessions (user_id);
