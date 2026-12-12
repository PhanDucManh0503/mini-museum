-- Mini Museum database schema.
-- Run in the Supabase dashboard: SQL Editor → New query → paste → Run. Safe to run again.
--
-- So far only what sign-in (P2.1) needs. The other tables of DB.2 (artworks, tours, reports, …) come later.

-- ─── profiles ────────────────────────────────────────────────────────────────────────────────────────────
-- One row per signed-in person, created at the welcome step once they have picked a display name and
-- accepted the rules: signing in with Google alone creates nothing here.
-- Only what is shown publicly or needed to run the site: no email, class, school or phone number (those stay
-- in auth.users, which only the server can read).

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 40),
  role text not null default 'student' check (role in ('student', 'admin')),
  -- D5: anyone may sign in, but a new account waits for a teacher to confirm it before it can post (P2.4).
  status text not null default 'pending' check (status in ('pending', 'active', 'locked')),
  rules_version text not null,
  rules_accepted_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- Added after the first version (P2.2). `alter` so that running this file again updates a table that already exists.
-- super_admin: one separate account held by the head of department or the school; the only one that grants or
-- removes `admin` (D5, P3.5). Changed only from the SQL Editor until P3.5 adds a checked function for it.
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('student', 'admin', 'super_admin'));
-- Why an account is locked, shown to its owner on /account. Written by a teacher, never by the student.
alter table public.profiles add column if not exists status_note text check (char_length(status_note) <= 200);

alter table public.profiles enable row level security;

-- Column privileges decide what a signed-in person may write: their name and which rules they accepted.
-- role, status and the timestamps keep their defaults, so nobody can make themselves admin or skip approval.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant insert (id, display_name, rules_version) on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;

-- Rows: each person sees and writes only their own. Admin access comes with DB.3 / P3.
drop policy if exists "profiles: read own" on public.profiles;
create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));

drop policy if exists "profiles: create own" on public.profiles;
create policy "profiles: create own" on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));

drop policy if exists "profiles: rename own" on public.profiles;
create policy "profiles: rename own" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
