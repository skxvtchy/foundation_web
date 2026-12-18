-- First-party analytics: one row per event (page views, scans, shop clicks,
-- glow-ups, sign-ups, checkouts, subscriptions …).
-- Safe to run more than once (Supabase dashboard → SQL Editor → paste → Run).
--
-- Only the server writes and reads this table, with the service-role key
-- (POST /api/track, logServerEvent, GET /api/admin/stats). RLS is on with no
-- policies and the anon/authenticated grants are revoked, so the browser's
-- anon key can neither read nor write events.
--
-- Never stored: photos, emails, names, free text, IP addresses, query strings.

-- ---------------------------------------------------------------------------
-- events
-- ---------------------------------------------------------------------------
create table if not exists public.events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  name text not null,
  user_id uuid null references auth.users (id) on delete set null,
  anon_id text,
  session_id text,
  path text,
  referrer text,
  props jsonb not null default '{}'::jsonb,
  ua text,
  country text null
);

create index if not exists events_created_at_idx on public.events (created_at);
create index if not exists events_name_created_at_idx on public.events (name, created_at);
create index if not exists events_user_id_idx on public.events (user_id);

alter table public.events enable row level security;
-- No policies on purpose: only the service role (which bypasses RLS) gets in.
revoke all on public.events from anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, delete on public.events to service_role;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- analytics_dashboard(days): everything /admin shows, in one round trip.
-- Days are UTC calendar days; the window is today plus the (days - 1) before.
-- /api/admin/stats calls this via RPC and falls back to scanning rows in JS
-- (same output shape) if the function is missing.
-- ---------------------------------------------------------------------------
create or replace function public.analytics_dashboard(p_days integer default 30)
returns jsonb
language sql
stable
set search_path = public
as $$
with bounds as (
  select d as days,
         ((date_trunc('day', now() at time zone 'utc') - make_interval(days => d - 1)) at time zone 'utc') as since
  from (select greatest(1, least(coalesce(p_days, 30), 365)) as d) p
),
ev as (
  select e.name, e.anon_id, e.user_id, e.path, e.referrer, e.props,
         (e.created_at at time zone 'utc')::date as day,
         coalesce(e.user_id::text, 'a:' || e.anon_id) as actor
  from public.events e, bounds b
  where e.created_at >= b.since
),
days as (
  select g::date as day
  from bounds b,
       generate_series((b.since at time zone 'utc')::date, (now() at time zone 'utc')::date, interval '1 day') g
),
daily as (
  select d.day,
         count(distinct ev.anon_id) as visitors,
         count(ev.name) filter (where ev.name = 'page_view') as page_views,
         count(ev.name) filter (where ev.name = 'skin_analyzed') as scans,
         count(ev.name) filter (where ev.name = 'signup_completed') as signups,
         count(ev.name) filter (where ev.name = 'glowup_generated') as glowups,
         count(ev.name) filter (where ev.name = 'shop_click') as shop_clicks,
         count(ev.name) filter (where ev.name = 'checkout_started') as checkouts,
         count(ev.name) filter (where ev.name = 'subscription_created') as new_subscriptions,
         count(ev.name) as events
  from days d
  left join ev on ev.day = d.day
  group by d.day
),
totals as (
  select count(distinct anon_id) as visitors,
         count(*) filter (where name = 'page_view') as page_views,
         count(*) filter (where name = 'skin_analyzed') as scans,
         count(*) filter (where name = 'signup_completed') as signups,
         count(*) filter (where name = 'glowup_generated') as glowups,
         count(*) filter (where name = 'shop_click') as shop_clicks,
         count(*) filter (where name = 'checkout_started') as checkouts,
         count(*) filter (where name = 'subscription_created') as new_subscriptions,
         count(*) filter (where name = 'subscription_canceled') as cancellations,
         count(*) as events,
         count(distinct actor) filter (where name = 'skin_analyzed') as f_scan,
         count(distinct actor) filter (where name = 'signup_completed') as f_signup,
         count(distinct actor) filter (where name = 'glowup_generated') as f_glowup,
         count(distinct actor) filter (where name = 'subscription_created') as f_upgrade
  from ev
)
select jsonb_build_object(
  'days', b.days,
  'since', (b.since at time zone 'utc')::date,
  'totals', jsonb_build_object(
    'visitors', t.visitors, 'pageViews', t.page_views, 'scans', t.scans, 'signups', t.signups,
    'glowups', t.glowups, 'shopClicks', t.shop_clicks, 'checkouts', t.checkouts,
    'newSubscriptions', t.new_subscriptions, 'cancellations', t.cancellations, 'events', t.events
  ),
  'daily', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'day', day, 'visitors', visitors, 'pageViews', page_views, 'scans', scans, 'signups', signups,
      'glowups', glowups, 'shopClicks', shop_clicks, 'checkouts', checkouts,
      'newSubscriptions', new_subscriptions, 'events', events
    ) order by day), '[]'::jsonb)
    from daily
  ),
  'funnel', jsonb_build_array(
    jsonb_build_object('step', 'visit', 'count', t.visitors),
    jsonb_build_object('step', 'scan', 'count', t.f_scan),
    jsonb_build_object('step', 'signup', 'count', t.f_signup),
    jsonb_build_object('step', 'glowup', 'count', t.f_glowup),
    jsonb_build_object('step', 'upgrade', 'count', t.f_upgrade)
  ),
  'topProducts', (
    select coalesce(jsonb_agg(jsonb_build_object('product', product, 'category', category, 'clicks', clicks)
                              order by clicks desc, product), '[]'::jsonb)
    from (
      select props ->> 'product' as product, max(props ->> 'category') as category, count(*) as clicks
      from ev where name = 'shop_click' and coalesce(props ->> 'product', '') <> ''
      group by 1 order by 3 desc, 1 limit 10
    ) x
  ),
  'topLooks', (
    select coalesce(jsonb_agg(jsonb_build_object('look', look, 'count', n) order by n desc, look), '[]'::jsonb)
    from (
      select coalesce(nullif(props ->> 'look', ''), props ->> 'style') as look, count(*) as n
      from ev
      where name in ('glowup_generated', 'look_selected', 'look_tried')
        and coalesce(nullif(props ->> 'look', ''), props ->> 'style', '') <> ''
      group by 1 order by 2 desc, 1 limit 10
    ) x
  ),
  'topPages', (
    select coalesce(jsonb_agg(jsonb_build_object('path', path, 'views', n) order by n desc, path), '[]'::jsonb)
    from (
      select path, count(*) as n from ev
      where name = 'page_view' and coalesce(path, '') <> ''
      group by 1 order by 2 desc, 1 limit 10
    ) x
  ),
  'topReferrers', (
    select coalesce(jsonb_agg(jsonb_build_object('referrer', referrer, 'visits', n) order by n desc, referrer), '[]'::jsonb)
    from (
      select referrer, count(*) as n from ev
      where name = 'page_view' and coalesce(referrer, '') <> ''
      group by 1 order by 2 desc, 1 limit 10
    ) x
  ),
  'eventNames', (
    select coalesce(jsonb_agg(jsonb_build_object('name', name, 'count', n) order by n desc, name), '[]'::jsonb)
    from (select name, count(*) as n from ev group by 1 order by 2 desc, 1 limit 50) x
  )
)
from bounds b, totals t;
$$;

revoke execute on function public.analytics_dashboard(integer) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function public.analytics_dashboard(integer) from anon, authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.analytics_dashboard(integer) to service_role;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Handy views for the SQL editor. They live in their own `analytics` schema,
-- which the Data API does not expose, so the anon key can't reach them.
-- ---------------------------------------------------------------------------
create schema if not exists analytics;
revoke all on schema analytics from public;

-- Visitors (distinct browsers), signed-in users and events per UTC day.
create or replace view analytics.daily_active as
select (created_at at time zone 'utc')::date as day,
       count(distinct anon_id) as visitors,
       count(distinct user_id) as signed_in_users,
       count(*) filter (where name = 'page_view') as page_views,
       count(*) as events
from public.events
group by 1
order by 1 desc;

-- Every event name per UTC day.
create or replace view analytics.daily_events as
select (created_at at time zone 'utc')::date as day, name, count(*) as events
from public.events
group by 1, 2
order by 1 desc, 3 desc;

-- Last 30 days: distinct people reaching each step (signed-in id, else browser id).
create or replace view analytics.funnel_30d as
with ev as (
  select name, anon_id, coalesce(user_id::text, 'a:' || anon_id) as actor
  from public.events
  where created_at >= now() - interval '30 days'
)
select 1 as step, 'visit' as name, count(distinct anon_id) as people from ev
union all select 2, 'scan', count(distinct actor) from ev where name = 'skin_analyzed'
union all select 3, 'signup', count(distinct actor) from ev where name = 'signup_completed'
union all select 4, 'glowup', count(distinct actor) from ev where name = 'glowup_generated'
union all select 5, 'checkout', count(distinct actor) from ev where name = 'checkout_started'
union all select 6, 'upgrade', count(distinct actor) from ev where name = 'subscription_created'
order by 1;

-- Last 30 days: which Amazon products get clicked.
create or replace view analytics.top_shop_clicks_30d as
select props ->> 'product' as product,
       max(props ->> 'category') as category,
       count(*) as clicks,
       count(distinct anon_id) as people
from public.events
where name = 'shop_click' and created_at >= now() - interval '30 days'
group by 1
order by 3 desc;

-- ---------------------------------------------------------------------------
-- Retention (optional). Raw events older than ~13 months are rarely useful;
-- to delete them nightly, enable the pg_cron extension (Database → Extensions)
-- and run once:
--
--   select cron.schedule('purge-old-events', '17 3 * * *',
--     $$delete from public.events where created_at < now() - interval '13 months'$$);
-- ---------------------------------------------------------------------------
