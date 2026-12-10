-- OnlineCount initial schema
-- Run this in Supabase > SQL Editor, or with `supabase db push`.

-- ---------------------------------------------------------------------------
-- Sites: one row per website a user registers.
-- ---------------------------------------------------------------------------
create table if not exists public.sites (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null references auth.users (id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 100),
  -- Optional. When set, the tracking API only accepts requests whose Origin
  -- host is this domain or one of its subdomains (e.g. "example.com").
  domain       text check (domain is null or char_length(domain) <= 253),
  -- Public key placed in the embed script. Not a secret.
  site_key     text not null unique default replace(gen_random_uuid()::text, '-', ''),
  -- Widget configuration
  show_online  boolean not null default true,
  show_total   boolean not null default true,
  theme        text not null default 'light' check (theme in ('light', 'dark')),
  position     text not null default 'bottom-right'
               check (position in ('bottom-right', 'bottom-left', 'top-right', 'top-left', 'inline')),
  -- Counters
  total_visits bigint not null default 0,
  created_at   timestamptz not null default now()
);

create index if not exists sites_owner_id_idx on public.sites (owner_id);

-- ---------------------------------------------------------------------------
-- Visitors currently on a site. A row is refreshed by each heartbeat; a
-- visitor counts as "online" while last_seen is recent.
-- ---------------------------------------------------------------------------
create table if not exists public.site_visitors (
  site_id    uuid not null references public.sites (id) on delete cascade,
  visitor_id text not null check (char_length(visitor_id) between 8 and 64),
  last_seen  timestamptz not null default now(),
  primary key (site_id, visitor_id)
);

create index if not exists site_visitors_site_last_seen_idx
  on public.site_visitors (site_id, last_seen);

-- ---------------------------------------------------------------------------
-- Visits per day, for the dashboard chart/history.
-- ---------------------------------------------------------------------------
create table if not exists public.site_daily_visits (
  site_id uuid not null references public.sites (id) on delete cascade,
  day     date not null,
  visits  bigint not null default 0,
  primary key (site_id, day)
);

-- ---------------------------------------------------------------------------
-- Row level security: owners can manage their own sites and read their stats.
-- The public tracking API uses the service role through the functions below.
-- ---------------------------------------------------------------------------
alter table public.sites enable row level security;
alter table public.site_visitors enable row level security;
alter table public.site_daily_visits enable row level security;

drop policy if exists "Owners can read their sites" on public.sites;
create policy "Owners can read their sites" on public.sites
  for select to authenticated using ((select auth.uid()) = owner_id);

drop policy if exists "Owners can create sites" on public.sites;
create policy "Owners can create sites" on public.sites
  for insert to authenticated with check ((select auth.uid()) = owner_id);

drop policy if exists "Owners can update their sites" on public.sites;
create policy "Owners can update their sites" on public.sites
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists "Owners can delete their sites" on public.sites;
create policy "Owners can delete their sites" on public.sites
  for delete to authenticated using ((select auth.uid()) = owner_id);

drop policy if exists "Owners can read their visitors" on public.site_visitors;
create policy "Owners can read their visitors" on public.site_visitors
  for select to authenticated
  using (exists (select 1 from public.sites s
                 where s.id = site_id and s.owner_id = (select auth.uid())));

drop policy if exists "Owners can read their daily visits" on public.site_daily_visits;
create policy "Owners can read their daily visits" on public.site_daily_visits
  for select to authenticated
  using (exists (select 1 from public.sites s
                 where s.id = site_id and s.owner_id = (select auth.uid())));

-- Owners must not be able to edit counters or keys directly.
revoke update on public.sites from authenticated;
grant update (name, domain, show_online, show_total, theme, position)
  on public.sites to authenticated;

-- ---------------------------------------------------------------------------
-- track_visit: called by the tracking API (service role) on every heartbeat.
--   p_new_visit = true on the first heartbeat of a browser session, which
--   increments the total visit counter.
-- Returns the widget settings and the current counts.
-- ---------------------------------------------------------------------------
create or replace function public.track_visit(
  p_site_key    text,
  p_visitor_id  text,
  p_new_visit   boolean,
  p_online_secs integer default 90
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

  insert into public.site_visitors (site_id, visitor_id, last_seen)
  values (v_site.id, p_visitor_id, now())
  on conflict (site_id, visitor_id) do update set last_seen = excluded.last_seen;

  if p_new_visit then
    update public.sites set total_visits = total_visits + 1
    where id = v_site.id
    returning total_visits into v_site.total_visits;

    insert into public.site_daily_visits (site_id, day, visits)
    values (v_site.id, (now() at time zone 'utc')::date, 1)
    on conflict (site_id, day) do update
      set visits = public.site_daily_visits.visits + 1;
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

-- leave_site: called when a visitor closes the page so "online" drops quickly.
create or replace function public.leave_site(p_site_key text, p_visitor_id text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.site_visitors v
  using public.sites s
  where s.site_key = p_site_key and v.site_id = s.id and v.visitor_id = p_visitor_id;
$$;

-- Only the server (service role) may call the tracking functions.
revoke all on function public.track_visit(text, text, boolean, integer) from public, anon, authenticated;
revoke all on function public.leave_site(text, text) from public, anon, authenticated;
grant execute on function public.track_visit(text, text, boolean, integer) to service_role;
grant execute on function public.leave_site(text, text) to service_role;
