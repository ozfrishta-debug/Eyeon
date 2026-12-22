alter table requests add column if not exists request_type text not null default 'special_request';
alter table requests add column if not exists media_kind text not null default 'photo';
alter table requests add column if not exists poster_url text;
