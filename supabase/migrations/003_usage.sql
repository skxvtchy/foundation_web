-- App usage for /admin: active people, sessions, time in the app, returning
-- visitors, feature use and real account counts.
-- Run after 002_analytics.sql. Safe to run more than once
-- (Supabase dashboard → SQL Editor → paste → Run).

create index if not exists events_session_id_idx on public.events (session_id);

-- SECURITY DEFINER because it counts rows in auth.users, which the API roles
-- can't read. It returns totals only, and only the service role may call it.
create or replace function public.analytics_usage(p_days integer default 30)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
with bounds as (
  select ((date_trunc('day', now() at time zone 'utc') - make_interval(days => d - 1)) at time zone 'utc') as since
  from (select greatest(1, least(coalesce(p_days, 30), 365)) as d) p
),
ev as materialized (
  select e.name, e.anon_id, e.user_id, e.session_id, e.props,
         (e.created_at at time zone 'utc')::date as day,
         coalesce(e.anon_id, 'u:' || e.user_id::text) as person
  from public.events e, bounds b
  where e.created_at >= b.since
),
-- Browsers send `seconds`, so don't trust its type or size.
session_time as (
  select session_id,
         sum(case when jsonb_typeof(props -> 'seconds') = 'number'
                  then greatest(0, least((props ->> 'seconds')::numeric, 1800)) else 0 end) as seconds
  from ev
  where name = 'engagement' and session_id is not null
  group by 1
)
select jsonb_build_object(
  'active', (
    select jsonb_build_object(
      'day', count(distinct anon_id) filter (where created_at >= now() - interval '1 day'),
      'week', count(distinct anon_id) filter (where created_at >= now() - interval '7 days'),
      'month', count(distinct anon_id)
    )
    from public.events where created_at >= now() - interval '30 days'
  ),
  'sessions', (select count(distinct session_id) from ev),
  'avgSessionSeconds', (select coalesce(round(avg(seconds)), 0) from session_time),
  'returningVisitors', (
    select count(*) from (
      select anon_id from ev where anon_id is not null group by 1 having count(distinct day) > 1
    ) x
  ),
  'signedInUsers', (select count(distinct user_id) from ev),
  'accounts', (
    select jsonb_build_object(
      'total', count(*),
      'confirmed', count(*) filter (where u.email_confirmed_at is not null),
      'new', count(*) filter (where u.created_at >= b.since)
    )
    from bounds b left join auth.users u on true
    where u.id is not null
  ),
  'features', (
    select coalesce(jsonb_agg(jsonb_build_object('name', name, 'people', people, 'uses', uses)
                              order by people desc, uses desc, name), '[]'::jsonb)
    from (
      select name, count(distinct person) as people, count(*) as uses
      from ev
      where name in (
        'scan_started', 'face_captured', 'face_capture_failed', 'camera_unavailable', 'skin_analyzed',
        'live_view_opened', 'brush_opened', 'product_tried', 'look_tried', 'look_saved', 'saved_look_applied',
        'look_downloaded', 'kit_product_added', 'glowup_generated', 'glowup_look_applied', 'checkin_saved', 'shop_click'
      )
      group by 1
    ) x
  ),
  'tabs', (
    select coalesce(jsonb_agg(jsonb_build_object('tab', tab, 'people', people, 'uses', uses)
                              order by people desc, uses desc, tab), '[]'::jsonb)
    from (
      select props ->> 'tab' as tab, count(distinct person) as people, count(*) as uses
      from ev where name = 'tab_opened' and coalesce(props ->> 'tab', '') <> ''
      group by 1 order by 2 desc, 3 desc, 1 limit 10
    ) x
  ),
  'products', (
    select coalesce(jsonb_agg(jsonb_build_object('product', product, 'tries', n) order by n desc, product), '[]'::jsonb)
    from (
      select props ->> 'product' as product, count(*) as n
      from ev where name = 'product_tried' and coalesce(props ->> 'product', '') <> ''
      group by 1 order by 2 desc, 1 limit 10
    ) x
  )
);
$$;

revoke execute on function public.analytics_usage(integer) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function public.analytics_usage(integer) from anon, authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.analytics_usage(integer) to service_role;
  end if;
end $$;
