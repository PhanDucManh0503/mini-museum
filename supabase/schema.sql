-- Mini Museum database schema.
-- Run in the Supabase dashboard: SQL Editor → New query → paste → Run. Safe to run again.
--
-- So far: profiles (P2.1–P2.3), artworks with its private storage bucket (P2.4), and the admin side (P3.1–P3.3):
-- review, audit_log, public pictures. The other tables of DB.2
-- (tours, reports, …) come later.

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

-- ─── artworks ────────────────────────────────────────────────────────────────────────────────────────────
-- One row per drawing (P2.4). Why each column: docs/DATABASE.md. Image files: docs/IMAGE-STORAGE.md.
-- Students never write here directly: the server checks sign-in, account status, the form and the daily limit, then
-- writes with the secret key, which bypasses row level security. So code, status, original_path and the image size
-- are always set by the server.

create table if not exists public.artworks (
  id uuid primary key default gen_random_uuid(),
  -- In the link and the printed QR code: never changes. Made by the server, which also avoids catalog.json's codes.
  code text not null unique check (code ~ '^[a-z0-9]{6}$'),
  -- Null for works imported from Drive (DB.6). Deleting an account deletes its drawings, as the rules page says;
  -- the files in storage are removed by P3.5.
  owner_id uuid references public.profiles (id) on delete cascade,
  -- Only for works without an owner. Works with one show the owner's current display name.
  artist_name text check (char_length(artist_name) between 1 and 60),
  title text not null check (char_length(title) between 1 and 120),
  theme text not null check (theme in ('anime', 'manga', 'game', 'chan-dung')),
  medium text check (medium in ('but-bi-xanh', 'but-bi-mau', 'chi-mau', 'chi-than', 'mau-nuoc')),
  fandom text check (char_length(fandom) between 1 and 80),
  description text check (char_length(description) <= 2000),
  narration text check (char_length(narration) <= 3000),
  audio_path text,
  status text not null default 'pending'
    check (status in ('pending', 'changes_requested', 'approved', 'rejected', 'hidden', 'removed')),
  -- Why a work was refused or needs changes, shown to its owner (P2.5).
  review_note text check (char_length(review_note) <= 300),
  -- originals/{owner_id}/{id}/original.<ext>. Null until the upload is checked: such a row is an abandoned draft,
  -- never counted, reused by the same student's next attempt and cleaned up by DB.9.
  original_path text,
  image_width int check (image_width > 0),
  image_height int check (image_height > 0),
  image_version int not null default 0,
  display_path text,
  texture_path text,
  share_path text,
  created_at timestamptz not null default now(),
  submitted_at timestamptz,
  approved_at timestamptz,
  approved_by uuid references public.profiles (id) on delete set null
);

-- The daily limit counts a student's recent submissions; the draft lookup finds their unfinished one.
create index if not exists artworks_owner_submitted on public.artworks (owner_id, submitted_at);

alter table public.artworks enable row level security;

-- Signed-in people read their own works (P2.5), nothing else. Visitors read approved works through the server
-- (DB.5), never this table. No insert, update or delete for anyone but the server.
revoke all on public.artworks from anon, authenticated;
grant select on public.artworks to authenticated;

drop policy if exists "artworks: read own" on public.artworks;
create policy "artworks: read own" on public.artworks
  for select to authenticated using (owner_id = (select auth.uid()));

-- ─── storage: originals ──────────────────────────────────────────────────────────────────────────────────
-- Private bucket for uploaded drawings. No policies on storage.objects for it: a student uploads only through a
-- signed upload link the server makes for one exact path, and only the server (secret key) reads it. The size and
-- type limits here are a first check; the server opens every file with sharp before accepting it.
-- 10 MB must match MAX_UPLOAD_BYTES in src/lib/artworks/submission.ts.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('originals', 'originals', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- ─── admin (P3.1–P3.3) ───────────────────────────────────────────────────────────────────────────────────
-- Who is an admin is decided here, from the caller's own session, not by the web page: a student who calls the
-- database or the admin's Server Actions directly is refused by these checks even if the page check were missing.
-- A locked or unconfirmed admin account counts as no admin.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role in ('admin', 'super_admin') and p.status = 'active'
  )
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- Admins read every profile and every work (the overview counts, the review queue). Writes still go through the
-- functions below, never straight into the tables.
drop policy if exists "profiles: admins read" on public.profiles;
create policy "profiles: admins read" on public.profiles
  for select to authenticated using ((select public.is_admin()));

drop policy if exists "artworks: admins read" on public.artworks;
create policy "artworks: admins read" on public.artworks
  for select to authenticated using ((select public.is_admin()));

-- Who approved, refused or asked for changes, and when (P3.3; hide and remove come with P3.4). Written only by
-- review_artwork(); admins read it, nobody edits or deletes it from the site.
create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null check (action in ('approve', 'request_changes', 'reject')),
  artwork_id uuid references public.artworks (id) on delete set null,
  note text check (char_length(note) <= 300),
  at timestamptz not null default now()
);
alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon, authenticated;
grant select on public.audit_log to authenticated;
drop policy if exists "audit_log: admins read" on public.audit_log;
create policy "audit_log: admins read" on public.audit_log
  for select to authenticated using ((select public.is_admin()));

-- The decision on a work waiting for review, with its log line, in one step. Only a work that is pending and has
-- its picture can be reviewed, so a double click or two admins at once decide it only once. Approving also records
-- the public pictures the server has just made from the original (docs/IMAGE-STORAGE.md, "Luồng: admin duyệt tranh").
-- Returns the work's code.
create or replace function public.review_artwork(
  artwork_id uuid,
  decision text,
  note text default null,
  version int default null,
  display_path text default null,
  texture_path text default null,
  share_path text default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  work_code text;
begin
  if not public.is_admin() then
    raise exception 'only an admin can review works' using errcode = '42501';
  end if;
  if decision not in ('approve', 'request_changes', 'reject') then
    raise exception 'unknown decision %', decision using errcode = '22023';
  end if;
  if decision <> 'approve' and coalesce(btrim(note), '') = '' then
    raise exception 'refusing or asking for changes needs a note for the student' using errcode = '22023';
  end if;
  if decision = 'approve' and (version is null or display_path is null or texture_path is null) then
    raise exception 'approving needs the public pictures' using errcode = '22023';
  end if;

  update public.artworks a set
    status = case decision when 'approve' then 'approved' when 'reject' then 'rejected' else 'changes_requested' end,
    review_note = case when decision = 'approve' then null else btrim(note) end,
    image_version = coalesce(version, a.image_version),
    display_path = coalesce(review_artwork.display_path, a.display_path),
    texture_path = coalesce(review_artwork.texture_path, a.texture_path),
    share_path = coalesce(review_artwork.share_path, a.share_path),
    approved_at = case when decision = 'approve' then now() else a.approved_at end,
    approved_by = case when decision = 'approve' then (select auth.uid()) else a.approved_by end
  where a.id = review_artwork.artwork_id and a.status = 'pending' and a.original_path is not null
  returning a.code into work_code;
  if work_code is null then
    raise exception 'this work is not waiting for review' using errcode = 'P0002';
  end if;

  insert into public.audit_log (actor_id, action, artwork_id, note)
  values ((select auth.uid()), decision, review_artwork.artwork_id, nullif(btrim(note), ''));
  return work_code;
end
$$;
revoke all on function public.review_artwork(uuid, text, text, int, text, text, text) from public;
grant execute on function public.review_artwork(uuid, text, text, int, text, text, text) to authenticated;

-- What visitors see of the works in this table (DB.5, first part: catalog.json still holds the 37 imported works
-- until DB.6), through this function only. Approved works with what the page shows; hidden and removed ones with
-- their code and status only, so their old link shows a notice without giving anything away. Works of an account
-- that is not active (locked, or never confirmed) are left out, like its public profile. The artist is the
-- owner's current display name, and their public code links to /artists/<code>.
create or replace function public.list_public_artworks()
returns table (
  code text, status text, title text, theme text, medium text, fandom text, description text, narration text,
  artist_name text, artist_code text, image_width int, image_height int, display_path text, texture_path text,
  share_path text, approved_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select a.code, a.status,
    case when shown then a.title end, case when shown then a.theme end, case when shown then a.medium end,
    case when shown then a.fandom end, case when shown then a.description end, case when shown then a.narration end,
    case when shown then coalesce(p.display_name, a.artist_name, 'Ẩn danh') end,
    case when shown then p.public_code end,
    case when shown then a.image_width end, case when shown then a.image_height end,
    case when shown then a.display_path end, case when shown then a.texture_path end,
    case when shown then a.share_path end, case when shown then a.approved_at end
  from public.artworks a
  left join public.profiles p on p.id = a.owner_id
  cross join lateral (select a.status = 'approved' and a.display_path is not null as shown) s
  where a.status in ('approved', 'hidden', 'removed') and (a.owner_id is null or p.status = 'active')
$$;
revoke all on function public.list_public_artworks() from public;
grant execute on function public.list_public_artworks() to anon, authenticated;

-- ─── storage: public pictures ────────────────────────────────────────────────────────────────────────────
-- Public bucket for approved works only: artworks/{code}/v{n}/display.webp (2000 px), texture.webp (1024 px, 3D room)
-- and share.jpg (link previews). Made by the server when an admin approves, acting as that admin: the policies below
-- let admins (and nobody else) write here and read the originals they review. A new version never overwrites an
-- old one, so the files can be cached for a year.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('artworks', 'artworks', true, 5242880, array['image/webp', 'image/jpeg'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "originals: admins read" on storage.objects;
create policy "originals: admins read" on storage.objects
  for select to authenticated using (bucket_id = 'originals' and (select public.is_admin()));

-- Select and update too: uploading again to the same path (a retry after a failed approval) is an upsert.
drop policy if exists "artworks bucket: admins read" on storage.objects;
create policy "artworks bucket: admins read" on storage.objects
  for select to authenticated using (bucket_id = 'artworks' and (select public.is_admin()));
drop policy if exists "artworks bucket: admins add" on storage.objects;
create policy "artworks bucket: admins add" on storage.objects
  for insert to authenticated with check (bucket_id = 'artworks' and (select public.is_admin()));
drop policy if exists "artworks bucket: admins replace" on storage.objects;
create policy "artworks bucket: admins replace" on storage.objects
  for update to authenticated
  using (bucket_id = 'artworks' and (select public.is_admin()))
  with check (bucket_id = 'artworks' and (select public.is_admin()));
