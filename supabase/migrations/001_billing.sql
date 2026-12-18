-- Baddies+ billing, glow-up usage and skin check-ins.
-- Safe to run more than once (Supabase dashboard → SQL Editor → paste → Run).
--
-- Writes to `subscriptions` and `glowup_usage` only ever come from the
-- server (Stripe webhook / glow-up API) with the service-role key, which
-- bypasses RLS. Signed-in users can read their own rows and nothing else.

-- ---------------------------------------------------------------------------
-- subscriptions: one row per user, mirrored from Stripe by the webhook
-- ---------------------------------------------------------------------------
create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  stripe_customer_id text unique,
  stripe_subscription_id text,
  status text,
  price_id text,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.subscriptions enable row level security;

drop policy if exists "subscriptions: read own" on public.subscriptions;
create policy "subscriptions: read own" on public.subscriptions
  for select to authenticated
  using ((select auth.uid()) = user_id);

-- No insert/update/delete policies: clients cannot write. Revoke the grants too.
revoke insert, update, delete on public.subscriptions from anon, authenticated;

-- ---------------------------------------------------------------------------
-- glowup_usage: one row per successful AI glow-up (quota counting)
-- ---------------------------------------------------------------------------
create table if not exists public.glowup_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  style text,
  hair text
);

create index if not exists glowup_usage_user_created_idx
  on public.glowup_usage (user_id, created_at);

alter table public.glowup_usage enable row level security;

drop policy if exists "glowup_usage: read own" on public.glowup_usage;
create policy "glowup_usage: read own" on public.glowup_usage
  for select to authenticated
  using ((select auth.uid()) = user_id);

revoke insert, update, delete on public.glowup_usage from anon, authenticated;

-- ---------------------------------------------------------------------------
-- skin_checkins: skin-scan scores over time (numbers only, never photos)
-- ---------------------------------------------------------------------------
create table if not exists public.skin_checkins (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  overall int not null,
  scores jsonb not null
);

create index if not exists skin_checkins_user_created_idx
  on public.skin_checkins (user_id, created_at);

alter table public.skin_checkins enable row level security;

drop policy if exists "skin_checkins: read own" on public.skin_checkins;
create policy "skin_checkins: read own" on public.skin_checkins
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "skin_checkins: insert own" on public.skin_checkins;
create policy "skin_checkins: insert own" on public.skin_checkins
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "skin_checkins: delete own" on public.skin_checkins;
create policy "skin_checkins: delete own" on public.skin_checkins
  for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke update on public.skin_checkins from anon, authenticated;
revoke all on public.skin_checkins from anon;
