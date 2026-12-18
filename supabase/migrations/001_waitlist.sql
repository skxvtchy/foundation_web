-- Baddies waitlist. Safe to run more than once
-- (Supabase dashboard → SQL Editor → paste → Run).
--
-- Only the server writes and reads this table, with the service-role key
-- (src/lib/waitlist.ts). RLS is on with no policies and the anon/authenticated
-- grants are revoked, so the public anon key can neither read nor write emails.

create table if not exists public.waitlist (
  id bigint generated always as identity primary key,
  email text not null unique check (email = lower(email) and length(email) <= 254),
  source text,
  created_at timestamptz not null default now()
);

create index if not exists waitlist_created_at_idx on public.waitlist (created_at);

alter table public.waitlist enable row level security;
-- No policies on purpose: only the service role (which bypasses RLS) gets in.
revoke all on public.waitlist from anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert on public.waitlist to service_role;
  end if;
end $$;
