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

-- P2.3: the public profile.
-- public_code: 6 letters or digits in /artists/<code>, so a profile link never shows the account's id. Made here,
-- one per row, also for rows that existed before this column (a volatile default is computed for each row).
create or replace function public.new_profile_code() returns text
language sql volatile set search_path = '' as $$
  select string_agg(substr('abcdefghijklmnopqrstuvwxyz0123456789', 1 + floor(random() * 36)::int, 1), '')
  from generate_series(1, 6)
$$;
alter table public.profiles add column if not exists public_code text not null unique default public.new_profile_code()
  check (public_code ~ '^[a-z0-9]{6}$');
-- avatar: "<animal>:<colour>" from a fixed set, never an uploaded photo. Null shows a default worked out from
-- public_code. The two lists must match src/lib/profile/fields.ts (fields.test.ts checks they do).
alter table public.profiles add column if not exists avatar text check (
  split_part(avatar, ':', 1) in ('cat', 'dog', 'rabbit', 'bird', 'fish', 'squirrel', 'turtle', 'snail', 'panda', 'shrimp', 'bug', 'origami')
  and split_part(avatar, ':', 2) in ('blue', 'green', 'orange', 'purple', 'pink', 'yellow')
  and avatar ~ '^[a-z]+:[a-z]+$'
);
alter table public.profiles add column if not exists bio text check (char_length(bio) <= 160);
-- A student's changes to their name or bio wait here until a teacher approves them; the public page keeps
-- showing display_name and bio meanwhile. pending_bio '' means "remove my bio". Approving or refusing is an
-- admin's job: docs/PLAN.md P2.3 has the SQL until P3.5 adds buttons for it.
alter table public.profiles add column if not exists pending_display_name text
  check (char_length(pending_display_name) between 2 and 40);
alter table public.profiles add column if not exists pending_bio text check (char_length(pending_bio) <= 160);

alter table public.profiles enable row level security;

-- Column privileges decide what a signed-in person may write. At the welcome step: their name and which rules they
-- accepted. Afterwards: their avatar, and changes to name and bio that wait for a teacher (P2.3), never display_name
-- or bio directly. role, status and the timestamps keep their defaults, so nobody can make themselves admin or
-- skip approval.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant insert (id, display_name, rules_version) on public.profiles to authenticated;
grant update (avatar, pending_display_name, pending_bio) on public.profiles to authenticated;

-- Rows: each person sees and writes only their own. Admin access comes with DB.3 / P3.
drop policy if exists "profiles: read own" on public.profiles;
create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));

drop policy if exists "profiles: create own" on public.profiles;
create policy "profiles: create own" on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));

drop policy if exists "profiles: rename own" on public.profiles;
drop policy if exists "profiles: edit own" on public.profiles;
create policy "profiles: edit own" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- What anyone may see of a profile, through this function only: the table itself stays closed to visitors, so
-- role, status, status_note and pending changes never leave it. Only confirmed accounts (status 'active') have a
-- public profile: a pending one has no parents' consent yet, a locked one is hidden.
-- `security definer` lets it read past row level security; it returns these four columns and nothing else (not
-- even the id: anyone can call it with the publishable key, and the code is what stands in for the id).
create or replace function public.get_public_profile(code text)
returns table (public_code text, display_name text, avatar text, bio text)
language sql stable security definer set search_path = '' as $$
  select p.public_code, p.display_name, p.avatar, p.bio
  from public.profiles p
  where p.public_code = code and p.status = 'active'
$$;
revoke all on function public.get_public_profile(text) from public;
grant execute on function public.get_public_profile(text) to anon, authenticated;
