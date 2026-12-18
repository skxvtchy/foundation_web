-- Skin Diary: one private entry per user per day.
-- Safe to run more than once (Supabase dashboard → SQL Editor → paste → Run).
--
-- Written from the browser with the user's own session, so RLS allows each
-- signed-in user to read and write their own rows only. Nobody else
-- (including other users and the anon key) can see a diary.

create table if not exists public.skin_diary (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  entry_date date not null,
  skin_feel smallint check (skin_feel between 1 and 5),
  mood text check (mood is null or char_length(mood) <= 20),
  concerns text[] not null default '{}' check (cardinality(concerns) <= 12),
  am_done text[] not null default '{}' check (cardinality(am_done) <= 12),
  pm_done text[] not null default '{}' check (cardinality(pm_done) <= 12),
  water_glasses smallint check (water_glasses between 0 and 20),
  sleep_hours numeric(3, 1) check (sleep_hours between 0 and 24),
  period_day boolean not null default false,
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, entry_date)
);

-- The unique constraint's index also serves "my entries, newest first".

-- Keep updated_at honest on every update.
create or replace function public.skin_diary_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists skin_diary_touch on public.skin_diary;
create trigger skin_diary_touch
  before update on public.skin_diary
  for each row execute function public.skin_diary_touch();

alter table public.skin_diary enable row level security;

drop policy if exists "skin_diary: read own" on public.skin_diary;
create policy "skin_diary: read own" on public.skin_diary
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "skin_diary: insert own" on public.skin_diary;
create policy "skin_diary: insert own" on public.skin_diary
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "skin_diary: update own" on public.skin_diary;
create policy "skin_diary: update own" on public.skin_diary
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "skin_diary: delete own" on public.skin_diary;
create policy "skin_diary: delete own" on public.skin_diary
  for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.skin_diary from anon;
grant select, insert, update, delete on public.skin_diary to authenticated;
