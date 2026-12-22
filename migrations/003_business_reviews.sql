alter table requests add column if not exists review_stars integer;
alter table requests add column if not exists review_body text;

alter table reviews add column if not exists live_verified boolean not null default false;
alter table reviews add column if not exists media_url text;
alter table reviews add column if not exists media_kind text;
alter table reviews add column if not exists request_id text;
alter table reviews add column if not exists location_mode text;
alter table reviews add column if not exists captured_at timestamptz;
