alter table requests add column if not exists heading_deg integer;

alter table requests drop constraint if exists requests_heading_deg_check;
alter table requests add constraint requests_heading_deg_check
  check (heading_deg is null or (heading_deg >= 0 and heading_deg <= 359));
