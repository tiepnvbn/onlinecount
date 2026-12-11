-- Visitor locations (country / region / city)
-- Run this in Supabase > SQL Editor after 20261210000000_init.sql.
--
-- The location comes from Vercel's IP geolocation headers. Raw IP addresses
-- are never sent to or stored in the database.

-- Location of each visitor who is online now.
alter table public.site_visitors
  add column if not exists country text check (country is null or country ~ '^[A-Z]{2}$'),
  add column if not exists region  text check (region is null or char_length(region) <= 10),
  add column if not exists city    text check (city is null or char_length(city) <= 100);

-- Visits per day per location. Empty string means "unknown" so the primary
-- key can include every column.
create table if not exists public.site_daily_locations (
  site_id uuid not null references public.sites (id) on delete cascade,
  day     date not null,
  country text not null default '' check (char_length(country) <= 2),
  region  text not null default '' check (char_length(region) <= 10),
  city    text not null default '' check (char_length(city) <= 100),
  visits  bigint not null default 0,
  primary key (site_id, day, country, region, city)
);

alter table public.site_daily_locations enable row level security;

drop policy if exists "Owners can read their daily locations" on public.site_daily_locations;
create policy "Owners can read their daily locations" on public.site_daily_locations
  for select to authenticated
  using (exists (select 1 from public.sites s
                 where s.id = site_id and s.owner_id = (select auth.uid())));

-- Replace track_visit with a version that also records the location.
-- The new parameters have defaults, so the previous call shape still works.
drop function if exists public.track_visit(text, text, boolean, integer);

create or replace function public.track_visit(
  p_site_key    text,
  p_visitor_id  text,
  p_new_visit   boolean,
  p_online_secs integer default 90,
  p_country     text default null,
  p_region      text default null,
  p_city        text default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_site   public.sites%rowtype;
  v_online bigint;
begin
  select * into v_site from public.sites where site_key = p_site_key;
  if not found then
    return null;
  end if;

  insert into public.site_visitors (site_id, visitor_id, last_seen, country, region, city)
  values (v_site.id, p_visitor_id, now(), p_country, p_region, p_city)
  on conflict (site_id, visitor_id) do update
    set last_seen = excluded.last_seen,
        country   = coalesce(excluded.country, public.site_visitors.country),
        region    = coalesce(excluded.region, public.site_visitors.region),
        city      = coalesce(excluded.city, public.site_visitors.city);

  if p_new_visit then
    update public.sites set total_visits = total_visits + 1
    where id = v_site.id
    returning total_visits into v_site.total_visits;

    insert into public.site_daily_visits (site_id, day, visits)
    values (v_site.id, (now() at time zone 'utc')::date, 1)
    on conflict (site_id, day) do update
      set visits = public.site_daily_visits.visits + 1;

    insert into public.site_daily_locations (site_id, day, country, region, city, visits)
    values (v_site.id, (now() at time zone 'utc')::date,
            coalesce(p_country, ''), coalesce(p_region, ''), coalesce(p_city, ''), 1)
    on conflict (site_id, day, country, region, city) do update
      set visits = public.site_daily_locations.visits + 1;
  end if;

  -- Housekeeping: drop visitors that have been gone for a while.
  delete from public.site_visitors
  where site_id = v_site.id and last_seen < now() - interval '10 minutes';

  select count(*) into v_online from public.site_visitors
  where site_id = v_site.id
    and last_seen > now() - make_interval(secs => p_online_secs);

  return jsonb_build_object(
    'domain',      v_site.domain,
    'show_online', v_site.show_online,
    'show_total',  v_site.show_total,
    'theme',       v_site.theme,
    'position',    v_site.position,
    'online',      v_online,
    'total',       v_site.total_visits
  );
end;
$$;

revoke all on function public.track_visit(text, text, boolean, integer, text, text, text)
  from public, anon, authenticated;
grant execute on function public.track_visit(text, text, boolean, integer, text, text, text)
  to service_role;
