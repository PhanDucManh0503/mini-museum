-- Mini Museum database schema.
-- Applied to the real project by .github/workflows/schema.yml after CI passes on main (DB.10); by hand: SQL Editor →
-- New query → paste → Run. Safe to run again: keep every change that way (if not exists, create or replace, drop … if
-- exists), since the whole file runs each time.
--
-- So far: profiles (P2.1–P2.3), the exhibition's sections (DB.11), artworks with its private storage bucket (P2.4),
-- and the admin side: review, audit_log, public pictures, works, accounts (P3.1–P3.5), AI review help (P4.3),
-- statistics (P3.9), tours (P3.6) narrations (P3.7), removal requests (P2.7) and reports from visitors (P2.8), resolved
-- by admins (P3.8); room palettes and section pages (DB.12); mediums and the site's settings (P3.14); embeddings for
-- similar works (P4.8).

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
-- removes `admin` (D5), through set_role() below (P3.5).
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('student', 'admin', 'super_admin'));
-- Why an account is locked, shown to its owner on /account. Written by a teacher, never by the student.
alter table public.profiles add column if not exists status_note text check (char_length(status_note) <= 200);
-- P3.12: a teacher or school staff member who chose "Giáo viên, cán bộ nhà trường" at the welcome step. They wait,
-- like any new account, until the super admin grants `admin` (set_role) or turns the request down; they cannot post
-- works meanwhile. Set once at the welcome step and never by its owner afterwards.
alter table public.profiles add column if not exists wants_admin boolean not null default false;
-- The status a locked account had before: unlocking gives it back, so an account locked while still waiting for a
-- teacher is not confirmed by being unlocked. Null when not locked (or locked before this column: it was active).
alter table public.profiles add column if not exists locked_from text check (locked_from in ('pending', 'active'));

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
-- admin's job, on /admin/accounts (admin_review_profile() below, P3.5).
alter table public.profiles add column if not exists pending_display_name text
  check (char_length(pending_display_name) between 2 and 40);
alter table public.profiles add column if not exists pending_bio text check (char_length(pending_bio) <= 160);

alter table public.profiles enable row level security;

-- Column privileges decide what a signed-in person may write. At the welcome step: their name, which rules they
-- accepted and whether they ask for admin rights (P3.12). Afterwards: their avatar, and changes to name and bio that wait for a teacher (P2.3), never display_name
-- or bio directly. role, status and the timestamps keep their defaults, so nobody can make themselves admin or
-- skip approval.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant insert (id, display_name, rules_version, wants_admin) on public.profiles to authenticated;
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

-- ─── palettes: the 3D rooms' colour sets (DB.12) ──────────────────────────────────────────────────────────
-- A section's rooms take one (themes.palette). The built-in ones are defined in src/lib/artworks/palettes.ts and
-- copied here on every run (only rows still marked built-in are updated); admins add their own on /admin/themes and
-- may change or delete those, never a built-in one. A palette a section uses cannot be deleted. Everyone may read
-- them (the 3D rooms are public), except who changed one.
create table if not exists public.palettes (
  id text primary key
    check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(id) between 2 and 30 and id <> 'lobby'),
  label text not null check (char_length(btrim(label)) between 1 and 40),
  builtin boolean not null default false,
  position int not null default 0,
  wall text not null check (wall ~ '^#[0-9a-f]{6}$'),
  accent text not null check (accent ~ '^#[0-9a-f]{6}$'),
  floor text not null check (floor ~ '^#[0-9a-f]{6}$'),
  floor_line text not null check (floor_line ~ '^#[0-9a-f]{6}$'),
  ceiling text not null check (ceiling ~ '^#[0-9a-f]{6}$'),
  skirting text not null check (skirting ~ '^#[0-9a-f]{6}$'),
  light text not null check (light ~ '^#[0-9a-f]{6}$'),
  laylight text not null check (laylight ~ '^#[0-9a-f]{6}$'),
  background text not null check (background ~ '^#[0-9a-f]{6}$'),
  banner_text text not null check (banner_text ~ '^#[0-9a-f]{6}$'),
  banner_sub text not null check (banner_sub ~ '^#[0-9a-f]{6}$'),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);
alter table public.palettes enable row level security;
revoke all on public.palettes from anon, authenticated;
grant select (
  id, label, builtin, position, wall, accent, floor, floor_line, ceiling, skirting, light, laylight, background,
  banner_text, banner_sub, updated_at
) on public.palettes to anon, authenticated;
drop policy if exists "palettes: everyone reads" on public.palettes;
create policy "palettes: everyone reads" on public.palettes for select to anon, authenticated using (true);

insert into public.palettes as p (
  id, label, position, wall, accent, floor, floor_line, ceiling, skirting, light, laylight, background, banner_text,
  banner_sub, builtin
)
select v.*, true from (values
  ('co-dien', 'Cổ điển (đỏ rượu, gỗ tối)', 1,
    '#ece3d3', '#6e2b2b', '#7a5236', '#5f3f29', '#f6f1e8', '#cbbfa9',
    '#ffd7a0', '#fff1d8', '#2a201a', '#fbefe0', '#e8c9c0'),
  ('pastel', 'Pastel (hồng nhạt, gỗ sáng)', 2,
    '#f6e9f0', '#c4507c', '#c79a72', '#ad8058', '#fdf7fa', '#e6d2dc',
    '#ffe0ec', '#fff2f7', '#2d2229', '#fff4f8', '#ffd3e3'),
  ('game-toi', 'Phòng tối (ánh tím)', 3,
    '#262b45', '#6a4cff', '#2f2b3a', '#45405a', '#1f2338', '#3a4064',
    '#b9a8ff', '#5b4fb0', '#14162a', '#f1edff', '#c9bfff'),
  ('trang-den', 'Trắng đen (như trang truyện)', 4,
    '#efefec', '#1c1c1c', '#9a9792', '#7f7c77', '#fafaf8', '#d3d3cf',
    '#fff6e6', '#ffffff', '#202020', '#ffffff', '#cfcfcf'),
  ('vuon-xanh', 'Vườn xanh (xanh lá, gỗ sồi)', 5,
    '#e6efe2', '#2f6b3f', '#a27b55', '#86633f', '#f5f9f3', '#c5d3bf',
    '#fff0c8', '#f6fbef', '#1c261e', '#f2fbf3', '#cfe6d4'),
  ('bien', 'Biển (xanh dương, gỗ trắng)', 6,
    '#e3edf5', '#1f5f8b', '#c9b79c', '#ae9b7f', '#f6f9fc', '#c3d3e0',
    '#eaf4ff', '#f5faff', '#16222d', '#f1f8ff', '#cde2f3'),
  ('hoang-hon', 'Hoàng hôn (cam đào, gỗ đỏ)', 7,
    '#f6e4d6', '#a8441c', '#8a4f32', '#6f3d26', '#fcf4ee', '#e3c7b2',
    '#ffc98f', '#fff0e1', '#2b1b14', '#fff3ea', '#ffd9c4'),
  ('gach-nung', 'Gạch nung (đất nung, sàn gạch)', 8,
    '#ead8c8', '#8c3b22', '#a5563a', '#86432c', '#f7eee6', '#d2b9a4',
    '#ffd9a8', '#fbefe3', '#2a1a14', '#fff1e8', '#f0c9b6'),
  ('ngoc-bich', 'Ngọc bích (xanh ngọc, đá sáng)', 9,
    '#dcefeb', '#0f6b5d', '#b8b2a6', '#9c9689', '#f2faf8', '#bcd9d3',
    '#e6fff6', '#f3fffb', '#132623', '#effffb', '#c4ebe3'),
  ('dem-sao', 'Đêm sao (xanh đêm, ánh vàng)', 10,
    '#1f2a44', '#d9a730', '#2b2f3a', '#3d4250', '#18213a', '#34405e',
    '#ffd98a', '#3a4a78', '#0f1424', '#141a2e', '#3b3418')
) as v (
  id, label, position, wall, accent, floor, floor_line, ceiling, skirting, light, laylight, background, banner_text,
  banner_sub
)
on conflict (id) do update set
  label = excluded.label, position = excluded.position, wall = excluded.wall, accent = excluded.accent,
  floor = excluded.floor, floor_line = excluded.floor_line, ceiling = excluded.ceiling, skirting = excluded.skirting,
  light = excluded.light, laylight = excluded.laylight, background = excluded.background,
  banner_text = excluded.banner_text, banner_sub = excluded.banner_sub
where p.builtin;

-- ─── themes: the exhibition's sections (DB.11) ─────────────────────────────────────────────────────────────
-- Every work belongs to one section (artworks.theme), which is one area of the gallery and of the 3D rooms. Kept here
-- rather than in the code, so the section list can change without a deploy. Everyone may read it, except who changed
-- it. `letter` starts the room codes in the 3D gallery ("G.2"); `palette` is one of the room colour sets above (its
-- foreign key is added after them, so a palette a section uses cannot be deleted). A section that is not `accepting`
-- cannot be picked for a new work; its works stay on show. A section with works cannot be deleted (artworks.theme
-- references it). Admins change the list on /admin/themes, through the functions at the end of this file.
create table if not exists public.themes (
  id text primary key
    check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(id) between 2 and 30 and id <> 'lobby'),
  label text not null check (char_length(btrim(label)) between 1 and 40),
  label_en text not null check (char_length(btrim(label_en)) between 1 and 40),
  -- What belongs here, for students picking a section and for the AI suggesting one.
  description text check (char_length(description) <= 300),
  letter text not null check (letter ~ '^[A-Z]$'),
  palette text not null check (palette ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(palette) <= 30),
  position int not null default 0,
  accepting boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);
-- DB.12: what visitors read about the section (the gallery's section page, the 3D room), and its picture: one of its
-- works on show (`cover_code`; the foreign key is added with artworks, below) or a picture uploaded for it
-- (`cover_path` in the `sections` bucket), never both. With neither, the pages take its first work.
alter table public.themes add column if not exists intro text check (char_length(intro) between 1 and 500);
alter table public.themes add column if not exists intro_en text check (char_length(intro_en) between 1 and 500);
alter table public.themes add column if not exists cover_code text;
alter table public.themes add column if not exists cover_path text
  check (cover_path ~ ('^' || id || '/[a-z0-9-]{1,64}\.webp$'));
alter table public.themes drop constraint if exists themes_one_cover;
alter table public.themes add constraint themes_one_cover check (cover_code is null or cover_path is null);
-- One letter per section. Deferrable, so one save can swap two sections' letters (admin_save_themes() checks at its
-- end). Until step 3 of DB.11 it was `unique` on the column, under this same name.
alter table public.themes drop constraint if exists themes_letter_key;
alter table public.themes add constraint themes_letter_key unique (letter) deferrable initially immediate;
alter table public.themes enable row level security;
revoke all on public.themes from anon, authenticated;
-- updated_at: /admin/themes saves on top of the list it read (admin_save_themes()'s `base`).
grant select (
  id, label, label_en, description, letter, palette, position, accepting, intro, intro_en, cover_code, cover_path,
  updated_at
) on public.themes to anon, authenticated;
drop policy if exists "themes: everyone reads" on public.themes;
create policy "themes: everyone reads" on public.themes for select to anon, authenticated using (true);

-- The four sections the site started with, only into an empty table: this file runs again after every change, and
-- must not bring back a section an admin deleted or undo their edits.
insert into public.themes (id, label, label_en, description, letter, palette, position)
select * from (values
  ('anime', 'Anime', 'Anime', 'Nhân vật trong phim hoạt hình anime, vẽ theo phong cách anime.', 'A', 'pastel', 1),
  ('manga', 'Manga', 'Manga',
    'Vẽ như một trang truyện tranh manga: khung truyện, tram hoặc mực đen trắng như truyện in, hoặc bìa truyện.',
    'M', 'trang-den', 2),
  ('game', 'Game', 'Games',
    'Nhân vật trong trò chơi điện tử (vd. Genshin Impact, Honkai: Star Rail, Zenless Zone Zero).', 'G', 'game-toi', 3),
  ('chan-dung', 'Chân dung', 'Portraits', 'Chân dung người thật, vẽ giống thật, kể cả người hoá trang cosplay.', 'C',
    'co-dien', 4)
) as seed (id, label, label_en, description, letter, palette, position)
where not exists (select 1 from public.themes);
-- DB.12: a section's palette is one of public.palettes (until then any name, an unknown one got the default).
alter table public.themes drop constraint if exists themes_palette_fkey;
alter table public.themes add constraint themes_palette_fkey foreign key (palette) references public.palettes (id);

-- ─── mediums: what works are drawn with (P3.14) ─────────────────────────────────────────────────────────
-- A second way to browse, across sections (artworks.medium; its foreign key is added with artworks, below). Kept here
-- rather than in the code, so admins can add one without a deploy. `ai_hint` tells the AI that suggests a medium what
-- it looks like (in English, as the rest of its prompt); `looking` is the artwork page's prompt on how to look at a
-- work in it. A medium that is not `accepting` cannot be picked for a new work or edit; its works keep it. One that
-- works or edits use cannot be deleted. `khac` is the AI's answer for "none of these", so no medium takes it. Everyone
-- may read them, except who changed one. Admins change the list on /admin/mediums, through the functions at the end
-- of this file.
-- The five the site started with go in only when the table is made: this file runs again after every change, and
-- must not bring back a medium an admin deleted, even the last one, or undo their edits.
do $do$
begin
  if to_regclass('public.mediums') is not null then
    return;
  end if;
  create table public.mediums (
    id text primary key
      check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(id) between 2 and 30 and id <> 'khac'),
    label text not null check (char_length(btrim(label)) between 1 and 40),
    label_en text not null check (char_length(btrim(label_en)) between 1 and 40),
    ai_hint text not null check (char_length(btrim(ai_hint)) between 1 and 200),
    looking text check (char_length(btrim(looking)) between 1 and 400),
    looking_en text check (char_length(btrim(looking_en)) between 1 and 400),
    position int not null default 0,
    accepting boolean not null default true,
    updated_at timestamptz not null default now(),
    updated_by uuid references public.profiles (id) on delete set null
  );
  insert into public.mediums (id, label, label_en, ai_hint, position, looking, looking_en) values
  ('but-bi-xanh', 'Bút bi xanh', 'Blue ballpoint pen', 'blue ballpoint pen only', 1,
    'Bút bi không tẩy được, nên mỗi nét đặt xuống là giữ luôn. Thử tìm chỗ tối nhất trong tranh: thường đó là nơi '
    'nhiều lớp nét được tô chồng lên nhau, chứ không phải ấn bút mạnh hơn.',
    'A ballpoint pen cannot be erased, so every line stays where it lands. Look for the darkest spot in the '
    'drawing: it is usually where many layers of lines overlap, not where the pen was pressed harder.'),
  ('but-bi-mau', 'Bút bi màu', 'Coloured ballpoint pens', 'ballpoint pens in several colours', 2,
    'Bút bi màu không pha trộn được như màu nước. Muốn có một màu mới, người vẽ đan các nét màu khác nhau sát '
    'cạnh nhau. Thử nhìn thật gần một mảng màu để thấy từng nét riêng.',
    'Ballpoint ink does not mix like watercolour. To get a new colour, the artist weaves lines of different '
    'colours close together. Look closely at one patch of colour to see the separate lines.'),
  ('chi-mau', 'Chì màu', 'Coloured pencils', 'coloured pencils', 3,
    'Chì màu lên màu từng lớp mỏng. Chỗ màu đậm và mịn là chỗ được tô nhiều lớp; chỗ còn thấy vân giấy là chỗ chỉ '
    'tô một lớp nhẹ.',
    'Coloured pencils build colour in thin layers. Where the colour is deep and smooth, many layers went on; '
    'where you can still see the paper''s grain, only one light layer did.'),
  ('chi-than', 'Chì than', 'Charcoal', 'charcoal or graphite pencil, black and grey shading', 4,
    'Chì than cho màu đen rất sâu và dễ nhòe. Thử tìm những chỗ sáng nhất: có khi đó là giấy được chừa trắng, có '
    'khi là chỗ được tẩy ra từ mảng tối.',
    'Charcoal gives a very deep black and smudges easily. Look for the brightest spots: some are paper left '
    'white, others were erased out of a dark area.'),
  ('mau-nuoc', 'Màu nước', 'Watercolour', 'watercolour', 5,
    'Màu nước loang theo nước và mặt giấy. Thử tìm chỗ hai màu chảy vào nhau, và những chỗ giấy trắng được chừa '
    'lại để làm điểm sáng.',
    'Watercolour spreads with the water and the paper. Look for places where two colours run into each other, and '
    'for white paper left bare as highlights.');
end
$do$;
alter table public.mediums enable row level security;
revoke all on public.mediums from anon, authenticated;
-- updated_at: /admin/mediums saves on top of the list it read (admin_save_mediums()'s `base`).
grant select (id, label, label_en, ai_hint, looking, looking_en, position, accepting, updated_at)
  on public.mediums to anon, authenticated;
drop policy if exists "mediums: everyone reads" on public.mediums;
create policy "mediums: everyone reads" on public.mediums for select to anon, authenticated using (true);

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
  -- the files in storage are removed with the account (P3.5, src/lib/admin/delete-account.ts).
  owner_id uuid references public.profiles (id) on delete cascade,
  -- Only for works without an owner. Works with one show the owner's current display name.
  artist_name text check (char_length(artist_name) between 1 and 60),
  title text not null check (char_length(title) between 1 and 120),
  -- A section in public.themes (the foreign key is added below).
  theme text not null,
  -- One of public.mediums (the foreign key is added below).
  medium text,
  fandom text check (char_length(fandom) between 1 and 80),
  description text check (char_length(description) <= 2000),
  narration text check (char_length(narration) <= 3000),
  audio_path text,
  status text not null default 'pending'
    check (status in ('pending', 'changes_requested', 'approved', 'rejected', 'hidden', 'removed')),
  -- Why a work was refused or needs changes, shown to its owner (P2.5).
  review_note text check (char_length(review_note) <= 300),
  -- originals/{owner_id}/{id}/original.<ext>. Null until the upload is checked: such a row is an abandoned draft,
  -- never counted, reused by a later attempt of the same student (created_at then moves) and cleaned up by DB.9.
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

-- The English description shown with the EN/VI switch (P1.13). Only the works imported from catalog.json have one so
-- far (DB.6); students' works show the Vietnamese one.
alter table public.artworks add column if not exists description_en text check (char_length(description_en) <= 2000);
-- QV.4: how many drawing-process photos came with the work (0 to 5), taken while drawing and aligned onto the finished
-- picture by the student's browser. Each is in the originals bucket at {owner}/{artwork}/process-{i}.jpg; once shown,
-- the public copies sit next to the display picture, in the same version folder: {code}/v{n}/process-{i}.webp.
alter table public.artworks add column if not exists process_steps smallint not null default 0
  check (process_steps between 0 and 5);
-- When the student last sent or changed the work (its words, picture, process photos or recording): set by the server
-- on every such save. The review queue shows it to the admin, and review_artwork() refuses a decision made on an
-- older copy, so nothing a teacher has not seen is approved.
alter table public.artworks add column if not exists edited_at timestamptz not null default now();
-- Set when a work is removed: the server deletes its files at once, and the daily cron once more a few hours later, then
-- clears this (src/lib/artworks/removed-files.ts). Null for works removed before this column: their files are kept.
alter table public.artworks add column if not exists files_due_at timestamptz;
-- 3D.7: `audio_path` (above) is the student's own recording about the work, made in the browser while posting: in the
-- originals bucket at {owner}/{artwork}/voice.{webm|m4a|ogg}, private until the work is shown; then a copy sits next to
-- the display picture, {code}/v{n}/voice.{ext}. Commentaries admins set on /admin/narration still replace it.
alter table public.artworks drop constraint if exists artworks_audio_path_voice;
alter table public.artworks add constraint artworks_audio_path_voice
  check (audio_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/voice\.(webm|m4a|ogg)$');

-- DB.11: the section must be one of public.themes. Until then a check listed the four sections; Postgres named it
-- itself, so it is found by what it checks. The same for artwork_edits, below.
do $$
declare c record;
begin
  for c in select conname from pg_constraint
    where conrelid = 'public.artworks'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%(theme = ANY%'
  loop
    execute format('alter table public.artworks drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.artworks drop constraint if exists artworks_theme_fkey;
alter table public.artworks add constraint artworks_theme_fkey foreign key (theme) references public.themes (id);
-- P3.14: the same for the medium, one of public.mediums (until then a check listed the five).
do $$
declare c record;
begin
  for c in select conname from pg_constraint
    where conrelid = 'public.artworks'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%(medium = ANY%'
  loop
    execute format('alter table public.artworks drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.artworks drop constraint if exists artworks_medium_fkey;
alter table public.artworks add constraint artworks_medium_fkey foreign key (medium) references public.mediums (id);
-- DB.12: a section's picture is one of the works (above), by its code, which never changes.
alter table public.themes drop constraint if exists themes_cover_code_fkey;
alter table public.themes add constraint themes_cover_code_fkey
  foreign key (cover_code) references public.artworks (code) on delete set null;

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
-- 10 MB must match MAX_UPLOAD_BYTES in src/lib/artworks/submission.ts. The audio types are the students' recordings
-- (3D.7, VOICE_TYPES in src/lib/artworks/voice.ts), which the server also opens and checks before accepting.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('originals', 'originals', false, 10485760, array[
  'image/jpeg', 'image/png', 'image/webp', 'audio/webm', 'audio/mp4', 'audio/ogg'
])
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

-- Who approved, refused or asked for changes, and when (P3.3), and every later change to a work or an account
-- (P3.4, P3.5). Written only by the functions below; admins read it, nobody edits or deletes it from the site.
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
-- P1.21: for a decision on a work, when the student had sent it, so the wait stays known after the work is sent again or
-- deleted. Decisions made before this column take it from their work, unless it was sent again since (then unknown).
-- A student deleting their own work keeps it too: the work still counts toward the daily limit (src/lib/limits.ts).
alter table public.audit_log add column if not exists waiting_since timestamptz;
update public.audit_log l set waiting_since = a.submitted_at
from public.artworks a
where a.id = l.artwork_id and l.waiting_since is null and l.action in ('approve', 'request_changes', 'reject')
  and a.submitted_at <= l.at;
-- /admin/history lists it newest first, by one admin or not (P3.14).
create index if not exists audit_log_at on public.audit_log (at desc);
create index if not exists audit_log_actor_at on public.audit_log (actor_id, at desc);

-- The decision on a work waiting for review, with its log line, in one step. Only a work that is pending and has
-- its picture can be reviewed, so a double click or two admins at once decide it only once. Approving also records
-- the public pictures the server has just made from the original (docs/IMAGE-STORAGE.md, "Luồng: admin duyệt tranh").
-- `seen_edited_at` is the work's edited_at as the admin's page showed it: when the student has changed the work
-- since (P0004), nothing is decided, and the admin looks again. Returns the work's code.
drop function if exists public.review_artwork(uuid, text, text, int, text, text, text);
create or replace function public.review_artwork(
  artwork_id uuid,
  decision text,
  note text default null,
  version int default null,
  display_path text default null,
  texture_path text default null,
  share_path text default null,
  seen_edited_at timestamptz default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  work_code text;
  sent_at timestamptz;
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
    and (seen_edited_at is null or a.edited_at = seen_edited_at)
  returning a.code, a.submitted_at into work_code, sent_at;
  if work_code is null then
    if exists (select 1 from public.artworks a
      where a.id = review_artwork.artwork_id and a.status = 'pending' and a.original_path is not null) then
      raise exception 'this work was changed after it was looked at' using errcode = 'P0004';
    end if;
    raise exception 'this work is not waiting for review' using errcode = 'P0002';
  end if;

  insert into public.audit_log (actor_id, action, artwork_id, note, waiting_since)
  values ((select auth.uid()), decision, review_artwork.artwork_id, nullif(btrim(note), ''), sent_at);
  return work_code;
end
$$;
revoke all on function public.review_artwork(uuid, text, text, int, text, text, text, timestamptz) from public;
grant execute on function public.review_artwork(uuid, text, text, int, text, text, text, timestamptz) to authenticated;

-- What visitors see of the works in this table (DB.5, first part: catalog.json still holds the 37 imported works
-- until DB.6), through this function only. Approved works with what the page shows; hidden and removed ones with
-- their code and status only, so their old link shows a notice without giving anything away. Works of an account
-- that is not active (locked, or never confirmed) are left out, like its public profile. The artist is the
-- owner's current display name, and their public code links to /artists/<code>. Dropped first: a new column changes
-- what it returns, which `create or replace` cannot do.
drop function if exists public.list_public_artworks();
create function public.list_public_artworks()
returns table (
  code text, status text, title text, theme text, medium text, fandom text, description text, narration text,
  artist_name text, artist_code text, image_width int, image_height int, display_path text, texture_path text,
  share_path text, approved_at timestamptz, description_en text, process_steps smallint, voice_ext text
)
language sql stable security definer set search_path = '' as $$
  select a.code, a.status,
    case when shown then a.title end, case when shown then a.theme end, case when shown then a.medium end,
    case when shown then a.fandom end, case when shown then a.description end, case when shown then a.narration end,
    case when shown then coalesce(p.display_name, a.artist_name, 'Ẩn danh') end,
    case when shown then p.public_code end,
    case when shown then a.image_width end, case when shown then a.image_height end,
    case when shown then a.display_path end, case when shown then a.texture_path end,
    case when shown then a.share_path end, case when shown then a.approved_at end,
    case when shown then a.description_en end, case when shown then a.process_steps else 0::smallint end,
    -- Only the file's extension: the private path holds the owner's id.
    case when shown then substring(a.audio_path from '\.([a-z0-9]+)$') end
  from public.artworks a
  left join public.profiles p on p.id = a.owner_id
  cross join lateral (select a.status = 'approved' and a.display_path is not null as shown) s
  where a.status in ('approved', 'hidden', 'removed') and (a.owner_id is null or p.status = 'active')
$$;
revoke all on function public.list_public_artworks() from public;
grant execute on function public.list_public_artworks() to anon, authenticated;

-- What each of these works' links opens (P1.23): the same works list_public_artworks() lists, found by code, for the
-- check on every request (src/proxy.ts), which must not build the whole exhibition to answer about one.
create or replace function public.public_artwork_statuses(codes text[])
returns table (code text, status text)
language sql stable security definer set search_path = '' as $$
  select a.code, a.status
  from public.artworks a
  left join public.profiles p on p.id = a.owner_id
  where a.code = any (codes)
    and a.status in ('approved', 'hidden', 'removed') and (a.owner_id is null or p.status = 'active')
$$;
revoke all on function public.public_artwork_statuses(text[]) from public;
grant execute on function public.public_artwork_statuses(text[]) to anon, authenticated;

-- ─── storage: public pictures ────────────────────────────────────────────────────────────────────────────
-- Public bucket for approved works only: artworks/{code}/v{n}/display.webp (2000 px), texture.webp (1024 px, 3D room)
-- and share.jpg (link previews), with the drawing-process photos (QV.4) and the student's recording (3D.7) beside them.
-- Made by the server when an admin approves, acting as that admin: the policies below
-- let admins (and nobody else) write here and read the originals they review. A new version never overwrites an
-- old one, so the files can be cached for a year.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('artworks', 'artworks', true, 5242880, array['image/webp', 'image/jpeg', 'audio/webm', 'audio/mp4', 'audio/ogg'])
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

-- ─── group tours in the 3D room (3D.13) ──────────────────────────────────────────────────────────────────
-- A group tour runs on a private Realtime channel `museum:group:<code>`, so Realtime checks these policies on
-- realtime.messages for each visitor: anyone, signed in or not, may follow (receive, and show up in presence so the
-- leader sees how many follow); only a teacher (an active admin) may send the tour's state, so a student cannot lead
-- or steer the class. The 3D room's live visitors stay on public channels and are not affected.
drop policy if exists "group tours: anyone follows" on realtime.messages;
create policy "group tours: anyone follows" on realtime.messages
  for select to anon, authenticated
  using (realtime.topic() like 'museum:group:%' and realtime.messages.extension in ('broadcast', 'presence'));
drop policy if exists "group tours: anyone shows up" on realtime.messages;
create policy "group tours: anyone shows up" on realtime.messages
  for insert to anon, authenticated
  with check (realtime.topic() like 'museum:group:%' and realtime.messages.extension = 'presence');
drop policy if exists "group tours: teachers lead" on realtime.messages;
create policy "group tours: teachers lead" on realtime.messages
  for insert to authenticated
  with check (
    realtime.topic() like 'museum:group:%' and realtime.messages.extension = 'broadcast' and (select public.is_admin())
  );

-- ─── accounts (P3.5) ─────────────────────────────────────────────────────────────────────────────────────
-- Admins confirm, lock and rename accounts and approve name and bio changes (P2.3); only the super_admin makes or
-- unmakes admins (D5). Every change goes through these functions, which check who is calling, change one account and
-- write its audit_log line in one step. Deleting an account is done by the server with the secret key (removing a
-- sign-in and its files needs it), after admin_account_for_deletion() has checked the caller may.

alter table public.audit_log add column if not exists account_id uuid references public.profiles (id) on delete set null;
-- Every action audit_log records, for this part and the later ones (works P3.4, tours P3.6, narrations P3.7): one
-- list, so running this file again never checks old rows against a shorter one.
alter table public.audit_log drop constraint if exists audit_log_action_check;
alter table public.audit_log add constraint audit_log_action_check check (action in (
  'approve', 'request_changes', 'reject',
  'confirm_account', 'lock_account', 'unlock_account', 'rename_account', 'approve_profile', 'reject_profile',
  'set_role', 'delete_account',
  'hide', 'show', 'remove', 'edit_artwork',
  'save_tour', 'save_narration',
  'request_removal', 'cancel_removal', 'delete_own_work',
  'resolve_reports',
  'approve_edit', 'reject_edit',
  'import',
  'save_themes', 'move_theme_works', 'delete_theme',
  'save_theme', 'move_work', 'save_palette', 'delete_palette',
  'save_mediums', 'delete_medium', 'save_settings',
  'accept_rules'
));

-- Whether the caller may change this account: an active admin, never on their own account (nobody locks or demotes
-- themselves by mistake), on a student; an admin's account only by the super_admin; the super_admin's own only from
-- the SQL Editor, by whoever holds the Supabase project (D1).
create or replace function public.can_manage_account(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin() and target <> (select auth.uid()) and exists (
    select 1 from public.profiles t
    where t.id = target and (
      t.role = 'student'
      or (t.role = 'admin' and exists (
        select 1 from public.profiles me where me.id = (select auth.uid()) and me.role = 'super_admin'
      ))
    )
  )
$$;
revoke all on function public.can_manage_account(uuid) from public;
grant execute on function public.can_manage_account(uuid) to authenticated;

-- Every account for the admin's list, with what only admins may see: the Google sign-in's email and name, to match
-- against the class list and the parents' consent forms (D5). Never shown anywhere else.
-- The returned columns changed (wants_admin, P3.12): a function's result type can only change by dropping it.
drop function if exists public.admin_list_accounts();
create or replace function public.admin_list_accounts()
returns table (
  id uuid, public_code text, display_name text, role text, status text, status_note text, avatar text, bio text,
  pending_display_name text, pending_bio text, created_at timestamptz, email text, google_name text,
  works int, can_manage boolean, can_set_role boolean, wants_admin boolean
)
language plpgsql stable security definer set search_path = '' as $$
declare
  super boolean;
begin
  if not public.is_admin() then
    raise exception 'only an admin can list accounts' using errcode = '42501';
  end if;
  select p.role = 'super_admin' into super from public.profiles p where p.id = (select auth.uid());
  return query
    select p.id, p.public_code, p.display_name, p.role, p.status, p.status_note, p.avatar, p.bio,
      p.pending_display_name, p.pending_bio, p.created_at, u.email::text,
      coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name'),
      (select count(*)::int from public.artworks a where a.owner_id = p.id and a.original_path is not null),
      public.can_manage_account(p.id),
      super and p.id <> (select auth.uid()) and p.role <> 'super_admin',
      p.wants_admin
    from public.profiles p
    left join auth.users u on u.id = p.id
    order by p.created_at desc;
end
$$;
revoke all on function public.admin_list_accounts() from public;
grant execute on function public.admin_list_accounts() to authenticated;

-- Confirm (pending → active), lock (with a reason the student sees on /account) or unlock an account.
-- `expected` is the status the admin's page showed ('pending' for "Xác nhận", 'locked' for "Mở khoá"): another status
-- means the page is stale (P0002). Unlocking gives back the status the account had before it was locked, so locking
-- then unlocking an account that still waits for a teacher never confirms it. Returns the account's new status.
drop function if exists public.admin_set_account_status(uuid, text, text);
create or replace function public.admin_set_account_status(
  account_id uuid, new_status text, note text default null, expected text default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  old_status text;
  before_lock text;
  result text;
begin
  if not public.can_manage_account(account_id) then
    raise exception 'you cannot change this account' using errcode = '42501';
  end if;
  if new_status not in ('active', 'locked') then
    raise exception 'unknown status %', new_status using errcode = '22023';
  end if;
  if new_status = 'locked' and coalesce(btrim(note), '') = '' then
    raise exception 'locking needs a reason for the student' using errcode = '22023';
  end if;
  select p.status, p.locked_from into old_status, before_lock
  from public.profiles p where p.id = account_id for update;
  if old_status = new_status then
    raise exception 'the account is already %', new_status using errcode = 'P0002';
  end if;
  if expected is not null and old_status is distinct from expected then
    raise exception 'the account is %, not %', old_status, expected using errcode = 'P0002';
  end if;
  result := case when new_status = 'active' and old_status = 'locked' then coalesce(before_lock, 'active')
    else new_status end;
  update public.profiles p set
    status = result,
    status_note = case when new_status = 'locked' then left(btrim(note), 200) end,
    locked_from = case when new_status = 'locked' then old_status end
  where p.id = account_id;
  insert into public.audit_log (actor_id, action, account_id, note)
  values (
    (select auth.uid()),
    case when new_status = 'locked' then 'lock_account' when old_status = 'pending' then 'confirm_account'
      else 'unlock_account' end,
    account_id,
    case when new_status = 'locked' then left(btrim(note), 200) end
  );
  return result;
end
$$;
revoke all on function public.admin_set_account_status(uuid, text, text, text) from public;
grant execute on function public.admin_set_account_status(uuid, text, text, text) to authenticated;

-- A teacher picks the name shown for a student (D5: "đổi tên hiển thị rồi xác nhận"). A change the student asked for
-- is dropped: the teacher's choice replaces it. The server checks the name the same way as the student's form.
create or replace function public.admin_rename_account(account_id uuid, new_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_manage_account(account_id) then
    raise exception 'you cannot change this account' using errcode = '42501';
  end if;
  update public.profiles p set display_name = btrim(new_name), pending_display_name = null where p.id = account_id;
  insert into public.audit_log (actor_id, action, account_id) values ((select auth.uid()), 'rename_account', account_id);
end
$$;
revoke all on function public.admin_rename_account(uuid, text) from public;
grant execute on function public.admin_rename_account(uuid, text) to authenticated;

-- Approve or refuse the name and bio a student asked for (P2.3); the public page keeps the old ones until approved.
-- `seen` is what the admin's page showed, {"name": …, "bio": …} (null for one not asked for): when the student has
-- asked for something else since (P0004), nothing is decided, so a name or bio no teacher read is never published.
drop function if exists public.admin_review_profile(uuid, boolean);
create or replace function public.admin_review_profile(account_id uuid, accept boolean, seen jsonb default null)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_manage_account(account_id) then
    raise exception 'you cannot change this account' using errcode = '42501';
  end if;
  update public.profiles p set
    display_name = case when accept then coalesce(p.pending_display_name, p.display_name) else p.display_name end,
    bio = case when accept and p.pending_bio is not null then nullif(p.pending_bio, '') else p.bio end,
    pending_display_name = null,
    pending_bio = null
  where p.id = account_id and (p.pending_display_name is not null or p.pending_bio is not null)
    and (seen is null or (p.pending_display_name is not distinct from seen ->> 'name'
      and p.pending_bio is not distinct from seen ->> 'bio'));
  if not found then
    if exists (select 1 from public.profiles p
      where p.id = account_id and (p.pending_display_name is not null or p.pending_bio is not null)) then
      raise exception 'the request was changed after it was looked at' using errcode = 'P0004';
    end if;
    raise exception 'nothing is waiting for review on this account' using errcode = 'P0002';
  end if;
  insert into public.audit_log (actor_id, action, account_id)
  values ((select auth.uid()), case when accept then 'approve_profile' else 'reject_profile' end, account_id);
end
$$;
revoke all on function public.admin_review_profile(uuid, boolean, jsonb) from public;
grant execute on function public.admin_review_profile(uuid, boolean, jsonb) to authenticated;

-- Make an account admin or student again. Only the super_admin, never on themselves or another super_admin; only a
-- confirmed account becomes admin (D5), while any admin can be made a student again, locked or not.
create or replace function public.set_role(account_id uuid, new_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.profiles me
    where me.id = (select auth.uid()) and me.role = 'super_admin' and me.status = 'active'
  ) then
    raise exception 'only the super admin can change roles' using errcode = '42501';
  end if;
  if new_role not in ('student', 'admin') then
    raise exception 'unknown role %', new_role using errcode = '22023';
  end if;
  -- Granting `admin`: to a confirmed account, or in one step to a new account that asked for it at the welcome step
  -- (P3.12), which is confirmed with it. 'student' takes `admin` away, or turns such a request down: the account stays
  -- as it was, a new account still waiting for a teacher's confirmation.
  update public.profiles p
  set role = new_role, status = case when new_role = 'admin' then 'active' else p.status end, wants_admin = false
  where p.id = account_id and p.id <> (select auth.uid()) and p.role <> 'super_admin'
    and case new_role
      when 'admin' then p.role = 'student' and (p.status = 'active' or (p.status = 'pending' and p.wants_admin))
      else p.role = 'admin' or (p.status = 'pending' and p.wants_admin)
    end;
  if not found then
    raise exception 'this account cannot get that role' using errcode = 'P0002';
  end if;
  insert into public.audit_log (actor_id, action, account_id, note)
  values ((select auth.uid()), 'set_role', account_id, new_role);
end
$$;
revoke all on function public.set_role(uuid, text) from public;
grant execute on function public.set_role(uuid, text) to authenticated;

-- Before the server deletes an account: checks the caller may, and says what to clean up (the works' codes, for their
-- public pictures). The delete itself (sign-in, profile, works through `on delete cascade`, files) uses the secret key.
create or replace function public.admin_account_for_deletion(account_id uuid)
returns table (public_code text, display_name text, codes text[])
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.can_manage_account(account_id) then
    raise exception 'you cannot delete this account' using errcode = '42501';
  end if;
  return query
    select p.public_code, p.display_name,
      coalesce((select array_agg(a.code order by a.code) from public.artworks a where a.owner_id = p.id), '{}')
    from public.profiles p where p.id = account_id;
end
$$;
revoke all on function public.admin_account_for_deletion(uuid) from public;
grant execute on function public.admin_account_for_deletion(uuid) to authenticated;

-- ─── works (P3.4) ────────────────────────────────────────────────────────────────────────────────────────
-- Hide, show again and remove posted works, and correct their details. The works imported from Drive stay in
-- catalog.json until DB.6 and are changed there.

-- Hide (approved → hidden), remove (approved or hidden → removed) or show again (hidden → approved). Hiding and
-- removing take the public pictures' paths away here, and the server then deletes the files, so their links stop
-- working; the work's page and QR code show a notice. Showing again records the pictures the server has just made
-- anew from the original. `note` is kept in audit_log and, as review_note, for the student (P2.5); showing again
-- clears it. Removing is final: the student's recording and drawing-process photos are forgotten; an edit still
-- waiting, the AI's look at it, the commentary and the "Tranh tương tự" data go; and the tour loses that stop (a tour's
-- only stop stays, without its note: a tour cannot be empty, and pages skip a work that is not on show). The server
-- then deletes the files.
create or replace function public.admin_set_artwork_status(
  artwork_id uuid,
  new_status text,
  note text default null,
  version int default null,
  display_path text default null,
  texture_path text default null,
  share_path text default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  work_code text;
  allowed text[];
begin
  if not public.is_admin() then
    raise exception 'only an admin can change works' using errcode = '42501';
  end if;
  allowed := case new_status
    when 'hidden' then array['approved']
    when 'removed' then array['approved', 'hidden']
    when 'approved' then array['hidden']
  end;
  if allowed is null then
    raise exception 'unknown status %', new_status using errcode = '22023';
  end if;
  if new_status = 'approved' and (version is null or display_path is null or texture_path is null) then
    raise exception 'showing again needs the public pictures' using errcode = '22023';
  end if;

  update public.artworks a set
    status = new_status,
    review_note = case when new_status = 'approved' then null else nullif(left(btrim(note), 300), '') end,
    image_version = coalesce(version, a.image_version),
    display_path = case when new_status = 'approved' then admin_set_artwork_status.display_path end,
    texture_path = case when new_status = 'approved' then admin_set_artwork_status.texture_path end,
    share_path = case when new_status = 'approved' then admin_set_artwork_status.share_path end,
    process_steps = case when new_status = 'removed' then 0 else a.process_steps end,
    audio_path = case when new_status = 'removed' then null else a.audio_path end,
    files_due_at = case when new_status = 'removed' then now() end
  where a.id = admin_set_artwork_status.artwork_id and a.status = any (allowed)
  returning a.code into work_code;
  if work_code is null then
    raise exception 'this work cannot become %', new_status using errcode = 'P0002';
  end if;

  if new_status = 'removed' then
    delete from public.artwork_edits e where e.artwork_id = admin_set_artwork_status.artwork_id;
    delete from public.artwork_checks c where c.artwork_id = admin_set_artwork_status.artwork_id;
    delete from public.artwork_embeddings e where e.code = work_code;
    delete from public.narrations n where n.code = work_code;
    -- A new updated_at: an admin with the tour's page open must reload before saving, or the stop would come back.
    update public.tours t set
      stops = coalesce(
        (select jsonb_agg(s.v order by s.n) from jsonb_array_elements(t.stops) with ordinality s(v, n)
          where s.v ->> 'code' <> work_code),
        jsonb_build_array(jsonb_build_object('code', work_code))
      ),
      updated_at = now(), updated_by = (select auth.uid())
    where t.stops @> jsonb_build_array(jsonb_build_object('code', work_code));
  end if;

  insert into public.audit_log (actor_id, action, artwork_id, note)
  values (
    (select auth.uid()),
    case new_status when 'hidden' then 'hide' when 'removed' then 'remove' else 'show' end,
    admin_set_artwork_status.artwork_id,
    nullif(left(btrim(note), 300), '')
  );
  return work_code;
end
$$;
revoke all on function public.admin_set_artwork_status(uuid, text, text, int, text, text, text) from public;
grant execute on function public.admin_set_artwork_status(uuid, text, text, int, text, text, text) to authenticated;

-- Correct a work's details (a typo in the title, the wrong section). Never its code, owner or pictures. The table's
-- checks still apply; the server checks the form the same way as the posting form.
create or replace function public.admin_edit_artwork(
  artwork_id uuid,
  title text,
  theme text,
  medium text,
  fandom text,
  description text
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  work_code text;
begin
  if not public.is_admin() then
    raise exception 'only an admin can change works' using errcode = '42501';
  end if;
  update public.artworks a set
    title = btrim(admin_edit_artwork.title),
    theme = admin_edit_artwork.theme,
    medium = nullif(admin_edit_artwork.medium, ''),
    fandom = nullif(btrim(admin_edit_artwork.fandom), ''),
    description = nullif(btrim(admin_edit_artwork.description), '')
  where a.id = admin_edit_artwork.artwork_id and a.status <> 'removed' and a.original_path is not null
  returning a.code into work_code;
  if work_code is null then
    raise exception 'this work cannot be edited' using errcode = 'P0002';
  end if;
  insert into public.audit_log (actor_id, action, artwork_id)
  values ((select auth.uid()), 'edit_artwork', admin_edit_artwork.artwork_id);
  return work_code;
end
$$;
revoke all on function public.admin_edit_artwork(uuid, text, text, text, text, text) from public;
grant execute on function public.admin_edit_artwork(uuid, text, text, text, text, text) to authenticated;

-- Hiding and removing delete the public pictures, as the admin.
drop policy if exists "artworks bucket: admins delete" on storage.objects;
create policy "artworks bucket: admins delete" on storage.objects
  for delete to authenticated using (bucket_id = 'artworks' and (select public.is_admin()));

-- ─── AI review help (P4.3) ───────────────────────────────────────────────────────────────────────────────
-- What the AI said about a work waiting for review: whether an admin should look closely, and why, plus its guess
-- at section, medium, title and fandom. It only suggests; admins decide. Its own table so students never read it
-- (they read their own rows of artworks). One row per work, for the original it looked at: a new original (a
-- student fixing their work) is looked at again. cost_usd is what the call cost, to add up the monthly bill (P4.1).
create table if not exists public.artwork_checks (
  artwork_id uuid primary key references public.artworks (id) on delete cascade,
  original_path text not null,
  -- ok: an answer; refused: the model's safety check would not look (needs a close look); unusable: no answer.
  outcome text not null check (outcome in ('ok', 'refused', 'unusable')),
  needs_review boolean,
  reason text check (char_length(reason) <= 300),
  suggestion jsonb,
  provider text not null check (provider in ('gemini', 'claude')),
  cost_usd numeric(10, 6) not null default 0 check (cost_usd >= 0),
  checked_at timestamptz not null default now()
);

alter table public.artwork_checks enable row level security;
revoke all on public.artwork_checks from anon, authenticated;
grant select on public.artwork_checks to authenticated;

drop policy if exists "artwork_checks: admins read" on public.artwork_checks;
create policy "artwork_checks: admins read" on public.artwork_checks
  for select to authenticated using ((select public.is_admin()));

-- Saves one look, by an admin, at a work still waiting for review, for the original it is waiting with; or at the new
-- picture of an edit of a work on show still waiting for review (P2.11).
create or replace function public.admin_save_artwork_check(
  artwork_id uuid,
  original_path text,
  outcome text,
  needs_review boolean,
  reason text,
  suggestion jsonb,
  provider text,
  cost_usd numeric
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'only an admin can save checks' using errcode = '42501';
  end if;
  -- A work waiting for review, or the new picture of an edit waiting for review (P2.11): one row per work, for the
  -- picture an admin is to decide on now.
  if not exists (
    select 1 from public.artworks a
    where a.id = admin_save_artwork_check.artwork_id and a.status = 'pending'
      and a.original_path = admin_save_artwork_check.original_path
  ) and not exists (
    select 1 from public.artwork_edits e join public.artworks a on a.id = e.artwork_id
    where e.artwork_id = admin_save_artwork_check.artwork_id and e.status = 'pending' and a.status = 'approved'
      and e.original_path = admin_save_artwork_check.original_path
  ) then
    raise exception 'this work is not waiting for review with that picture' using errcode = 'P0002';
  end if;

  insert into public.artwork_checks as c
    (artwork_id, original_path, outcome, needs_review, reason, suggestion, provider, cost_usd, checked_at)
  values (
    admin_save_artwork_check.artwork_id, admin_save_artwork_check.original_path, admin_save_artwork_check.outcome,
    admin_save_artwork_check.needs_review, nullif(left(btrim(admin_save_artwork_check.reason), 300), ''),
    admin_save_artwork_check.suggestion, admin_save_artwork_check.provider,
    greatest(coalesce(admin_save_artwork_check.cost_usd, 0), 0), now()
  )
  on conflict on constraint artwork_checks_pkey do update set
    original_path = excluded.original_path, outcome = excluded.outcome, needs_review = excluded.needs_review,
    reason = excluded.reason, suggestion = excluded.suggestion, provider = excluded.provider,
    cost_usd = excluded.cost_usd, checked_at = excluded.checked_at;
end
$$;
revoke all on function public.admin_save_artwork_check(uuid, text, text, boolean, text, jsonb, text, numeric)
  from public;
grant execute on function public.admin_save_artwork_check(uuid, text, text, boolean, text, jsonb, text, numeric)
  to authenticated;

-- ─── similar works (P4.8) ────────────────────────────────────────────────────────────────────────────────
-- One embedding per work on show: its picture and its words (title, section, medium, fandom, description) as one
-- vector, made by the server after a change to the public pages (src/lib/artworks/embeddings.ts). source_hash is of
-- the model, picture and words it was made from: a work whose hash no longer matches is made again. Only the server
-- (secret key) reads and writes the table; visitors get the nearest works on show through similar_artworks().
-- pgvector lives in the extensions schema, as Supabase puts it.
create schema if not exists extensions;
create extension if not exists vector with schema extensions;

create table if not exists public.artwork_embeddings (
  code text primary key references public.artworks (code) on delete cascade,
  model text not null check (char_length(model) between 1 and 60),
  source_hash text not null check (source_hash ~ '^[0-9a-f]{64}$'),
  embedding extensions.vector(768) not null,
  embedded_at timestamptz not null default now()
);

alter table public.artwork_embeddings enable row level security;
revoke all on public.artwork_embeddings from anon, authenticated;
grant select, insert, update, delete on public.artwork_embeddings to service_role;

-- The works on show nearest to one on show (cosine distance), nearest first, made by the same model. A few hundred
-- works need no index: every one is compared.
create or replace function public.similar_artworks(work_code text, how_many int default 4)
returns table (code text, similarity real)
language sql stable security definer set search_path = '' as $$
  select o.code, (1 - (o.embedding operator(extensions.<=>) w.embedding))::real
  from public.artwork_embeddings w
  join public.artworks wa on wa.code = w.code and wa.status = 'approved'
  join public.artwork_embeddings o on o.code <> w.code and o.model = w.model
  join public.artworks a on a.code = o.code
  left join public.profiles p on p.id = a.owner_id
  where w.code = similar_artworks.work_code
    and a.status = 'approved' and a.display_path is not null and (a.owner_id is null or p.status = 'active')
  order by o.embedding operator(extensions.<=>) w.embedding, o.code
  limit least(greatest(coalesce(similar_artworks.how_many, 4), 1), 12)
$$;
revoke all on function public.similar_artworks(text, int) from public;
grant execute on function public.similar_artworks(text, int) to anon, authenticated;

-- ─── statistics (P3.9) ───────────────────────────────────────────────────────────────────────────────────
-- Page views of each work, one number per work and day (Vietnam time). Nothing about the visitor is kept: no
-- address, no cookie, no account. Counted by the server (/api/views, secret key) for works on show, on the live site
-- only. A code, not a link to artworks: the 37 imported works are still in catalog.json (until DB.6).
create table if not exists public.artwork_views (
  code text not null check (code ~ '^[a-z0-9]{6}$'),
  day date not null,
  views int not null default 0 check (views >= 0),
  primary key (code, day)
);

alter table public.artwork_views enable row level security;
revoke all on public.artwork_views from anon, authenticated;
grant select on public.artwork_views to authenticated;

drop policy if exists "artwork_views: admins read" on public.artwork_views;
create policy "artwork_views: admins read" on public.artwork_views
  for select to authenticated using ((select public.is_admin()));

create or replace function public.count_artwork_view(code text) returns void
language sql security definer set search_path = '' as $$
  insert into public.artwork_views as v (code, day, views)
  values (count_artwork_view.code, (now() at time zone 'Asia/Ho_Chi_Minh')::date, 1)
  on conflict (code, day) do update set views = v.views + 1
$$;
-- Only the server calls it: with the public key anyone could fill the table with made-up codes.
revoke all on function public.count_artwork_view(text) from public, anon, authenticated;
grant execute on function public.count_artwork_view(text) to service_role;

-- What the AI costs (P1.24): one sum per month (Vietnam time) and kind of call (the label src/lib/ai/index.ts logs it
-- under), added to by the server after every call, whatever its answer. Sums only, about no work and nobody, so a work
-- looked at again or deleted takes nothing away. Admins read it through admin_stats().
create table if not exists public.ai_spend (
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  task text not null check (task ~ '^[a-z-]{1,40}$'),
  calls int not null default 0 check (calls >= 0),
  cost_usd numeric(12, 6) not null default 0 check (cost_usd >= 0),
  primary key (month, task)
);
alter table public.ai_spend enable row level security;
revoke all on public.ai_spend from anon, authenticated;
-- Until then only the last look at each work was kept: what is left of it is the start of these sums, once.
insert into public.ai_spend (month, task, calls, cost_usd)
select to_char(k.checked_at at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM'), 'review-check', count(*), sum(k.cost_usd)
from public.artwork_checks k
where not exists (select 1 from public.ai_spend)
group by 1;

create or replace function public.count_ai_calls(task text, cost_usd numeric, calls int default 1) returns void
language sql security definer set search_path = '' as $$
  insert into public.ai_spend as s (month, task, calls, cost_usd)
  values (to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM'), count_ai_calls.task, count_ai_calls.calls,
    count_ai_calls.cost_usd)
  on conflict (month, task) do update set calls = s.calls + excluded.calls, cost_usd = s.cost_usd + excluded.cost_usd
$$;
revoke all on function public.count_ai_calls(text, numeric, int) from public, anon, authenticated;
grant execute on function public.count_ai_calls(text, numeric, int) to service_role;

-- Everything the admin dashboards count (P3.9), in one call, for admins only. `days` is the period (7 to 366 days,
-- ending today, Vietnam time); "prev" numbers are for the same length just before it, to compare. Works the catalog
-- holds (until DB.6) are counted by the page itself.
create or replace function public.admin_stats(days int default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  span int := greatest(least(coalesce(days, 30), 366), 1);
  today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  since date := today - (span - 1);
  prev_since date := since - span;
  since_at timestamptz := since::timestamp at time zone 'Asia/Ho_Chi_Minh';
  prev_at timestamptz := prev_since::timestamp at time zone 'Asia/Ho_Chi_Minh';
  first_month text := to_char(today - interval '11 months', 'YYYY-MM');
begin
  if not public.is_admin() then
    raise exception 'only an admin can read statistics' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'now', now(),
    'today', today,
    'since', since,
    'days', span,
    -- Works students sent, by where they are now. Neither drafts without a picture (DB.9) nor the works imported from
    -- Drive, which have no owner: nobody sent or reviewed those (P1.21).
    'works_by_status', (
      select coalesce(jsonb_object_agg(s.status, s.n), '{}'::jsonb)
      from (
        select a.status, count(*) as n from public.artworks a
        where a.original_path is not null and a.owner_id is not null group by a.status
      ) s
    ),
    -- Sent and approved in the period and the one before it.
    'period', (
      select jsonb_build_object(
        'sent', count(*) filter (where a.submitted_at >= since_at),
        'sent_prev', count(*) filter (where a.submitted_at >= prev_at and a.submitted_at < since_at),
        'approved', count(*) filter (where a.approved_at >= since_at),
        'approved_prev', count(*) filter (where a.approved_at >= prev_at and a.approved_at < since_at)
      )
      from public.artworks a where a.original_path is not null and a.owner_id is not null
    ),
    -- What is waiting for an admin now: works to review (how long, how many the AI flagged), accounts to confirm,
    -- new names and bios to check.
    'waiting', jsonb_build_object(
      'works', (
        select jsonb_build_object(
          'count', count(*),
          'oldest', min(a.submitted_at),
          'over_24h', count(*) filter (where a.submitted_at < now() - interval '24 hours'),
          'over_48h', count(*) filter (where a.submitted_at < now() - interval '48 hours'),
          'flagged', count(*) filter (where exists (
            select 1 from public.artwork_checks c
            where c.artwork_id = a.id and c.original_path = a.original_path
              and (c.outcome = 'refused' or c.needs_review)
          ))
        )
        from public.artworks a where a.status = 'pending' and a.original_path is not null
      ),
      'accounts', (
        select jsonb_build_object('count', count(*), 'oldest', min(p.created_at))
        from public.profiles p where p.status = 'pending' and not p.wants_admin
      ),
      -- Teachers waiting for admin rights (P3.12), apart: only the super admin can answer them.
      'admin_requests', (
        select jsonb_build_object('count', count(*), 'oldest', min(p.created_at))
        from public.profiles p where p.status = 'pending' and p.wants_admin
      ),
      'profiles', (
        select count(*) from public.profiles p
        where p.pending_display_name is not null or p.pending_bio is not null
      )
    ),
    -- Decisions in the period, and how long each work waited from being sent to its decision (hours).
    'decisions', (
      select coalesce(jsonb_object_agg(d.action, d.n), '{}'::jsonb)
      from (
        select l.action, count(*) as n from public.audit_log l
        where l.action in ('approve', 'request_changes', 'reject') and l.at >= since_at group by l.action
      ) d
    ),
    'review_hours', (
      select coalesce(jsonb_agg(round((extract(epoch from l.at - l.waiting_since) / 3600)::numeric, 1)
        order by l.at), '[]'::jsonb)
      from public.audit_log l
      where l.action in ('approve', 'request_changes', 'reject') and l.at >= since_at and l.at >= l.waiting_since
    ),
    -- Sent and approved per month, the last 12 months.
    'works_by_month', (
      select coalesce(jsonb_agg(jsonb_build_object('month', x.m, 'sent', x.sent, 'approved', x.approved)
        order by x.m), '[]'::jsonb)
      from (
        select e.m, sum(e.sent)::int as sent, sum(e.approved)::int as approved
        from (
          select to_char(a.submitted_at at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM') as m, 1 as sent, 0 as approved
          from public.artworks a
          where a.submitted_at is not null and a.original_path is not null and a.owner_id is not null
          union all
          select to_char(a.approved_at at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM'), 0, 1
          from public.artworks a where a.approved_at is not null and a.owner_id is not null
        ) e
        where e.m >= first_month
        group by e.m
      ) x
    ),
    'views_by_day', (
      select coalesce(jsonb_agg(jsonb_build_object('day', v.day, 'views', v.n) order by v.day), '[]'::jsonb)
      from (
        select w.day, sum(w.views)::int as n from public.artwork_views w where w.day >= since group by w.day
      ) v
    ),
    'views_prev', (
      select coalesce(sum(w.views), 0)::int from public.artwork_views w where w.day >= prev_since and w.day < since
    ),
    'views_by_code', (
      select coalesce(jsonb_agg(jsonb_build_object('code', v.code, 'recent', v.recent, 'prev', v.prev,
        'total', v.total)), '[]'::jsonb)
      from (
        select w.code,
          (coalesce(sum(w.views) filter (where w.day >= since), 0))::int as recent,
          (coalesce(sum(w.views) filter (where w.day >= prev_since and w.day < since), 0))::int as prev,
          sum(w.views)::int as total
        from public.artwork_views w group by w.code
      ) v
    ),
    -- Per work and day in the period, for each section's own trend.
    'views_by_code_day', (
      select coalesce(jsonb_agg(jsonb_build_object('code', w.code, 'day', w.day, 'views', w.views)), '[]'::jsonb)
      from public.artwork_views w where w.day >= since and w.views > 0
    ),
    -- What the AI cost (ai_spend), per month; "checks" is every call, a look at a work or not.
    'ai_by_month', (
      select coalesce(jsonb_agg(jsonb_build_object('month', c.m, 'checks', c.n, 'cost_usd', c.cost)
        order by c.m), '[]'::jsonb)
      from (
        select s.month as m, sum(s.calls)::int as n, sum(s.cost_usd)::float8 as cost
        from public.ai_spend s group by 1
      ) c
      where c.m >= first_month
    ),
    'accounts_by_status', (
      select coalesce(jsonb_object_agg(p.status, p.n), '{}'::jsonb)
      from (select pr.status, count(*) as n from public.profiles pr group by pr.status) p
    )
  );
end
$$;
revoke all on function public.admin_stats(int) from public;
grant execute on function public.admin_stats(int) to authenticated;

-- ─── tours (P3.6) ───────────────────────────────────────────────────────────────────────────────────────
-- The guided tour (/tour). Its stops also come first in the exhibition's order, so they set the numbers on the
-- printed labels and the 3D gallery's hanging order. One row per tour (the site has one, 'main'); the stops are one
-- JSON array [{code, note, note_en}] because the tour is always read and saved whole: a new order is one write, never
-- a half-moved list. Codes are not foreign keys: the 37 works of catalog.json are not in this database yet (DB.6). A
-- stop whose work is not on show is skipped when the site reads the tour. With no row the site uses the tour in
-- src/lib/artworks/catalog.ts. Everyone may read it (it is what /tour shows), except who saved it.
create table if not exists public.tours (
  id text primary key check (id ~ '^[a-z0-9-]{1,40}$'),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  intro text check (char_length(intro) <= 600),
  title_en text check (char_length(title_en) <= 120),
  intro_en text check (char_length(intro_en) <= 600),
  stops jsonb not null check (jsonb_typeof(stops) = 'array' and jsonb_array_length(stops) between 1 and 60),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);
alter table public.tours enable row level security;
revoke all on public.tours from anon, authenticated;
grant select (id, title, intro, title_en, intro_en, stops, updated_at) on public.tours to anon, authenticated;
drop policy if exists "tours: everyone reads" on public.tours;
create policy "tours: everyone reads" on public.tours for select to anon, authenticated using (true);

-- Saves a whole tour, by an admin, with its audit_log line (the tour's id in `note`). `base` is the updated_at the
-- admin's page was opened with (null for a tour never saved): if someone saved in between, nothing is written
-- (40001), so two admins never silently overwrite each other. Each stop is {code, note?, note_en?}, every code once.
-- Returns the new updated_at, the next save's `base`.
create or replace function public.admin_save_tour(
  tour_id text,
  title text,
  intro text,
  title_en text,
  intro_en text,
  stops jsonb,
  base timestamptz default null
) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  current_at timestamptz;
  saved_at timestamptz;
begin
  if not public.is_admin() then
    raise exception 'only an admin can change the tour' using errcode = '42501';
  end if;
  if jsonb_typeof(admin_save_tour.stops) is distinct from 'array'
    or jsonb_array_length(admin_save_tour.stops) not between 1 and 60
    or exists (
      select 1 from jsonb_array_elements(admin_save_tour.stops) s(v)
      where jsonb_typeof(s.v) <> 'object'
        or coalesce(s.v ->> 'code', '') !~ '^[a-z0-9]{6}$'
        or char_length(coalesce(s.v ->> 'note', '')) > 500
        or char_length(coalesce(s.v ->> 'note_en', '')) > 500
        or exists (select 1 from jsonb_object_keys(s.v) k where k not in ('code', 'note', 'note_en'))
    )
    or (select count(distinct s.v ->> 'code') from jsonb_array_elements(admin_save_tour.stops) s(v))
      <> jsonb_array_length(admin_save_tour.stops)
  then
    raise exception 'the stops are not valid' using errcode = '22023';
  end if;

  -- One save at a time: `for update` holds nobody back while there is no row yet, and two first saves would both pass.
  perform pg_advisory_xact_lock(hashtextextended('tours:' || admin_save_tour.tour_id, 0));
  select t.updated_at into current_at from public.tours t where t.id = admin_save_tour.tour_id for update;
  if current_at is distinct from admin_save_tour.base then
    raise exception 'the tour was changed since it was opened' using errcode = '40001';
  end if;

  insert into public.tours as t (id, title, intro, title_en, intro_en, stops, updated_at, updated_by)
  values (
    admin_save_tour.tour_id, btrim(admin_save_tour.title), nullif(btrim(admin_save_tour.intro), ''),
    nullif(btrim(admin_save_tour.title_en), ''), nullif(btrim(admin_save_tour.intro_en), ''),
    admin_save_tour.stops, now(), (select auth.uid())
  )
  on conflict (id) do update set
    title = excluded.title, intro = excluded.intro, title_en = excluded.title_en, intro_en = excluded.intro_en,
    stops = excluded.stops, updated_at = excluded.updated_at, updated_by = excluded.updated_by
  returning t.updated_at into saved_at;

  insert into public.audit_log (actor_id, action, note)
  values ((select auth.uid()), 'save_tour', admin_save_tour.tour_id);
  return saved_at;
end
$$;
revoke all on function public.admin_save_tour(text, text, text, text, text, jsonb, timestamptz) from public;
grant execute on function public.admin_save_tour(text, text, text, text, text, jsonb, timestamptz) to authenticated;

-- ─── narrations (P3.7) ──────────────────────────────────────────────────────────────────────────────────
-- What the guide says at a work, as admins set it on /admin/narration: the commentary in Vietnamese and English, and
-- a recorded audio file, which plays instead of the browser reading the text aloud. One row per work, by its code: the
-- 37 works of catalog.json are not in this database yet (DB.6), so it is not a foreign key. A row replaces the work's
-- own words whole (an empty field means none); the work's own recording (the student's voice, 3D.7) keeps playing until
-- the row has a file, or drops it (drops_own_audio, P1.19); with no row the site uses the work's own (catalog.json, or what
-- the student wrote). Everyone may read it, except who saved it.
create table if not exists public.narrations (
  code text primary key check (code ~ '^[a-z0-9]{6}$'),
  narration text check (char_length(narration) between 1 and 3000),
  narration_en text check (char_length(narration_en) between 1 and 3000),
  -- narrations/{code}/{random}.{ext}: a new name for every file, so a file is never replaced and can be cached.
  audio_path text check (audio_path ~ ('^' || code || '/[a-z0-9-]{1,64}\.(mp3|m4a|aac|ogg|webm|wav)$')),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);
alter table public.narrations add column if not exists drops_own_audio boolean not null default false;
alter table public.narrations enable row level security;
revoke all on public.narrations from anon, authenticated;
grant select (code, narration, narration_en, audio_path, drops_own_audio, updated_at) on public.narrations to anon, authenticated;
drop policy if exists "narrations: everyone reads" on public.narrations;
create policy "narrations: everyone reads" on public.narrations for select to anon, authenticated using (true);

-- Public bucket for the audio files. Admins upload through a signed upload link the server makes, as that admin, for
-- one new path; the policies let admins (and nobody else) add, read and delete here. 10 MB is a few minutes of MP3
-- and must match MAX_AUDIO_BYTES in src/lib/admin/narration/form.ts, as must the types (AUDIO_TYPES there).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('narrations', 'narrations', true, 10485760, array[
  'audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/ogg', 'audio/webm',
  'audio/wav', 'audio/x-wav', 'audio/wave'
])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "narrations bucket: admins read" on storage.objects;
create policy "narrations bucket: admins read" on storage.objects
  for select to authenticated using (bucket_id = 'narrations' and (select public.is_admin()));
drop policy if exists "narrations bucket: admins add" on storage.objects;
create policy "narrations bucket: admins add" on storage.objects
  for insert to authenticated with check (bucket_id = 'narrations' and (select public.is_admin()));
drop policy if exists "narrations bucket: admins delete" on storage.objects;
create policy "narrations bucket: admins delete" on storage.objects
  for delete to authenticated using (bucket_id = 'narrations' and (select public.is_admin()));

-- Saves a work's commentary, by an admin, with its audit_log line (the code in `note`). `reset` deletes the row
-- instead, so the work's own commentary is used again. `base` is the updated_at the admin's page was opened with
-- (null when the work had no row): if someone saved in between, nothing is written (40001). A new audio file must
-- already be in the bucket (P0002 if not). Returns {saved_at, replaced_audio}: the next save's base (null after a
-- reset), and the audio file this save took off the work, which the server then deletes. `drop_own_audio`: with no
-- file, the work's own recording stops playing too (P1.19).
drop function if exists public.admin_save_narration(text, text, text, text, timestamptz, boolean);
create or replace function public.admin_save_narration(
  work_code text,
  narration text,
  narration_en text,
  audio_path text,
  base timestamptz default null,
  reset boolean default false,
  drop_own_audio boolean default false
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current_at timestamptz;
  old_audio text;
  new_audio text := nullif(btrim(admin_save_narration.audio_path), '');
  saved_at timestamptz;
begin
  if not public.is_admin() then
    raise exception 'only an admin can change narrations' using errcode = '42501';
  end if;
  if coalesce(work_code, '') !~ '^[a-z0-9]{6}$' then
    raise exception 'not a work code' using errcode = '22023';
  end if;

  -- One save at a time, also when there is no row yet to lock (as admin_save_tour).
  perform pg_advisory_xact_lock(hashtextextended('narrations:' || work_code, 0));
  select n.updated_at, n.audio_path into current_at, old_audio
  from public.narrations n where n.code = work_code for update;
  if current_at is distinct from admin_save_narration.base then
    raise exception 'the narration was changed since it was opened' using errcode = '40001';
  end if;

  if reset then
    delete from public.narrations n where n.code = work_code;
    new_audio := null;
  else
    if new_audio is distinct from old_audio and new_audio is not null and not exists (
      select 1 from storage.objects o where o.bucket_id = 'narrations' and o.name = new_audio
    ) then
      raise exception 'the audio file is not uploaded' using errcode = 'P0002';
    end if;
    insert into public.narrations as n
      (code, narration, narration_en, audio_path, drops_own_audio, updated_at, updated_by)
    values (
      work_code,
      nullif(btrim(admin_save_narration.narration), ''),
      nullif(btrim(admin_save_narration.narration_en), ''),
      new_audio, new_audio is null and coalesce(admin_save_narration.drop_own_audio, false), now(), (select auth.uid())
    )
    on conflict (code) do update set
      narration = excluded.narration, narration_en = excluded.narration_en, audio_path = excluded.audio_path,
      drops_own_audio = excluded.drops_own_audio, updated_at = excluded.updated_at, updated_by = excluded.updated_by
    returning n.updated_at into saved_at;
  end if;

  insert into public.audit_log (actor_id, action, note)
  values ((select auth.uid()), 'save_narration', work_code);
  return jsonb_build_object(
    'saved_at', saved_at,
    'replaced_audio', case when old_audio is distinct from new_audio then old_audio end
  );
end
$$;
revoke all on function public.admin_save_narration(text, text, text, text, timestamptz, boolean, boolean) from public;
grant execute on function public.admin_save_narration(text, text, text, text, timestamptz, boolean, boolean)
  to authenticated;

-- ─── removal requests (P2.7) ────────────────────────────────────────────────────────────────────────────
-- A student asks for a work of theirs that is or was on show (approved, hidden) to be taken down; an admin does it
-- on /admin/artworks with "Gỡ hẳn" (admin_set_artwork_status, P3.4). Works never shown (pending, changes_requested,
-- rejected) need nobody's approval: the student deletes them from "Tác phẩm của tôi" and the server removes the row
-- and its files (src/lib/artworks/removal-actions.ts), logged as delete_own_work.
-- The admin's list: artworks where removal_requested_at is not null and status in ('approved', 'hidden'), oldest
-- first. Admins already read every work ("artworks: admins read"). No reason is asked: a child, or their parents,
-- need not explain (the rules page promises removal "bất cứ lúc nào").
alter table public.artworks add column if not exists removal_requested_at timestamptz;
create index if not exists artworks_removal_requested on public.artworks (removal_requested_at)
  where removal_requested_at is not null;

-- Asks for removal, or withdraws the request (cancel). Only the work's owner, whatever their account's status: a
-- locked account keeps the right to have its drawings taken down. Returns nothing; P0002 if there is nothing to do.
create or replace function public.request_artwork_removal(work_code text, cancel boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare
  work_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  update public.artworks a set removal_requested_at = case when cancel then null else now() end
  where a.code = work_code and a.owner_id = (select auth.uid()) and a.status in ('approved', 'hidden')
    and (case when cancel then a.removal_requested_at is not null else a.removal_requested_at is null end)
  returning a.id into work_id;
  if work_id is null then
    raise exception 'nothing to change for this work' using errcode = 'P0002';
  end if;
  insert into public.audit_log (actor_id, action, artwork_id)
  values ((select auth.uid()), case when cancel then 'cancel_removal' else 'request_removal' end, work_id);
end
$$;
revoke all on function public.request_artwork_removal(text, boolean) from public;
grant execute on function public.request_artwork_removal(text, boolean) to authenticated;

-- P2.2: the signed-in person accepts the rules again after they changed (RULES_VERSION in src/lib/auth/rules.ts): their
-- own profile only, whatever its status. Logged with the version, so the school can see who accepted which rules and
-- when. Accepting the version already held changes nothing (the form sent twice). P0002 before the welcome step.
create or replace function public.accept_rules(version text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if accept_rules.version is null or char_length(accept_rules.version) > 40
    or accept_rules.version !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}(-[a-z0-9]+){0,4}$'
  then
    raise exception 'not a rules version' using errcode = '22023';
  end if;
  update public.profiles p set rules_version = accept_rules.version, rules_accepted_at = now()
  where p.id = (select auth.uid()) and p.rules_version is distinct from accept_rules.version;
  if not found then
    if not exists (select 1 from public.profiles p where p.id = (select auth.uid())) then
      raise exception 'no profile yet' using errcode = 'P0002';
    end if;
    return;
  end if;
  insert into public.audit_log (actor_id, action, account_id, note)
  values ((select auth.uid()), 'accept_rules', (select auth.uid()), accept_rules.version);
end
$$;
revoke all on function public.accept_rules(text) from public;
grant execute on function public.accept_rules(text) to authenticated;

-- ─── reports (P2.8) ─────────────────────────────────────────────────────────────────────────────────────
-- A visitor tells the teachers something is wrong with a work on show, by picking a reason from a fixed list: no
-- text to type (nothing a child could misuse, nothing personal to keep) and nothing about who sent it, not even an
-- address. One row per work and reason while it is open, with a count: the same report sent again, by anyone, adds
-- one, so a flood of clicks cannot fill the table. Admins read and resolve them (P3.8); once resolved, a new report
-- of the same kind opens a new row. A code, not a link to artworks: the 37 imported works are still in catalog.json.
-- The reasons must match src/lib/reports/reasons.ts (reasons.test.ts checks they do).
create table if not exists public.reports (
  id bigint generated always as identity primary key,
  code text not null check (code ~ '^[a-z0-9]{6}$'),
  reason text not null check (reason in ('personal_info', 'not_own_work', 'inappropriate', 'bullying', 'other')),
  count int not null default 1 check (count >= 1),
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  status text not null default 'open' check (status in ('open', 'resolved')),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles (id) on delete set null
);
create unique index if not exists reports_one_open on public.reports (code, reason) where status = 'open';

alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;
grant select on public.reports to authenticated;
drop policy if exists "reports: admins read" on public.reports;
create policy "reports: admins read" on public.reports
  for select to authenticated using ((select public.is_admin()));

-- Adds one report. Only the server calls it (src/lib/reports/actions.ts, secret key), after checking the work is on
-- show and the sender's rate (P2.9): with the public key anyone could fill the counts with made-up codes.
create or replace function public.report_artwork(work_code text, reason text) returns void
language sql security definer set search_path = '' as $$
  insert into public.reports as r (code, reason) values (work_code, report_artwork.reason)
  on conflict (code, reason) where status = 'open' do update set count = r.count + 1, last_at = now()
$$;
revoke all on function public.report_artwork(text, text) from public, anon, authenticated;
grant execute on function public.report_artwork(text, text) to service_role;

-- An admin closes the open reports of one work (P3.8), after hiding it or after deciding it is fine
-- (src/lib/admin/reports/). Returns how many rows it closed; none open (another admin was first) is P0002. One line in
-- audit_log, with the code in note: the 37 imported works have no row in artworks to point to. `seen_until` is the
-- newest last_at the admin's page showed: a reason reported since stays open, for the admin to look at (P1.21); when
-- that is all there is, nothing is closed (P0004). Dropped first: `create or replace` cannot add an argument.
drop function if exists public.admin_resolve_reports(text);
create or replace function public.admin_resolve_reports(work_code text, seen_until timestamptz default null) returns int
language plpgsql security definer set search_path = '' as $$
declare
  closed int;
begin
  if not public.is_admin() then
    raise exception 'only an admin can resolve reports' using errcode = '42501';
  end if;
  update public.reports set status = 'resolved', resolved_at = now(), resolved_by = (select auth.uid())
  where code = work_code and status = 'open' and (seen_until is null or last_at <= seen_until);
  get diagnostics closed = row_count;
  if closed = 0 then
    if exists (select 1 from public.reports r where r.code = work_code and r.status = 'open') then
      raise exception 'every open report came after the page was opened' using errcode = 'P0004';
    end if;
    raise exception 'no open reports for this work' using errcode = 'P0002';
  end if;
  insert into public.audit_log (actor_id, action, artwork_id, note)
  values (
    (select auth.uid()),
    'resolve_reports',
    (select a.id from public.artworks a where a.code = work_code),
    work_code
  );
  return closed;
end
$$;
revoke all on function public.admin_resolve_reports(text, timestamptz) from public;
grant execute on function public.admin_resolve_reports(text, timestamptz) to authenticated;

-- ─── edits of works on show (P2.11) ──────────────────────────────────────────────────────────────────────
-- A student's change to a work that is already approved waits here, so the version on show (and its printed QR code)
-- stays as it is until an admin accepts the change: then review_artwork_edit() copies it into artworks in one step.
-- One row per work: a new edit replaces the one waiting. A refused edit stays, with the admin's note, until the
-- student sends another, so they can read why. Written by the server with the secret key, like artworks (the student
-- edit form, src/lib/artworks/edit-actions.ts); read by the work's owner and by admins.
create table if not exists public.artwork_edits (
  artwork_id uuid primary key references public.artworks (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  -- A section in public.themes (the foreign key is added below).
  theme text not null,
  -- One of public.mediums (the foreign key is added below).
  medium text,
  fandom text check (char_length(fandom) between 1 and 80),
  description text check (char_length(description) <= 2000),
  -- A new picture, in originals/{owner_id}/{artwork_id}/original-<random>.<ext>; null keeps the current one. Cleared
  -- when the edit is refused (the server deletes the file).
  original_path text,
  image_width int check (image_width > 0),
  image_height int check (image_height > 0),
  status text not null default 'pending' check (status in ('pending', 'rejected')),
  review_note text check (char_length(review_note) <= 300),
  -- Also the edit's version: an admin's decision names it, so an edit the student replaced meanwhile is not decided.
  submitted_at timestamptz not null default now(),
  check ((original_path is null) = (image_width is null) and (original_path is null) = (image_height is null))
);
create index if not exists artwork_edits_waiting on public.artwork_edits (submitted_at) where status = 'pending';

-- DB.11: as for artworks, above.
do $$
declare c record;
begin
  for c in select conname from pg_constraint
    where conrelid = 'public.artwork_edits'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%(theme = ANY%'
  loop
    execute format('alter table public.artwork_edits drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.artwork_edits drop constraint if exists artwork_edits_theme_fkey;
alter table public.artwork_edits add constraint artwork_edits_theme_fkey
  foreign key (theme) references public.themes (id);
do $$
declare c record;
begin
  for c in select conname from pg_constraint
    where conrelid = 'public.artwork_edits'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%(medium = ANY%'
  loop
    execute format('alter table public.artwork_edits drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.artwork_edits drop constraint if exists artwork_edits_medium_fkey;
alter table public.artwork_edits add constraint artwork_edits_medium_fkey
  foreign key (medium) references public.mediums (id);

alter table public.artwork_edits enable row level security;
revoke all on public.artwork_edits from anon, authenticated;
grant select on public.artwork_edits to authenticated;

drop policy if exists "artwork_edits: read own" on public.artwork_edits;
create policy "artwork_edits: read own" on public.artwork_edits
  for select to authenticated using (
    exists (select 1 from public.artworks a where a.id = artwork_id and a.owner_id = (select auth.uid()))
  );
drop policy if exists "artwork_edits: admins read" on public.artwork_edits;
create policy "artwork_edits: admins read" on public.artwork_edits
  for select to authenticated using ((select public.is_admin()));

-- An admin accepts or refuses the edit waiting for a work on show, named by its submitted_at. Accepting copies the
-- details into the work and, with a new picture, records it and the public pictures the server has just made from it
-- (the next version, as approving does); the edit row goes. Refusing needs a note for the student and forgets the new
-- picture (the server deletes the file). One audit_log line either way. Returns the work's code; P0002 when there is
-- no such edit waiting, or its work is no longer on show.
create or replace function public.review_artwork_edit(
  artwork_id uuid,
  submitted_at timestamptz,
  accept boolean,
  note text default null,
  version int default null,
  display_path text default null,
  texture_path text default null,
  share_path text default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  e public.artwork_edits%rowtype;
  work_code text;
begin
  if not public.is_admin() then
    raise exception 'only an admin can review edits' using errcode = '42501';
  end if;
  if not accept and coalesce(btrim(note), '') = '' then
    raise exception 'refusing an edit needs a note for the student' using errcode = '22023';
  end if;

  select ed.* into e from public.artwork_edits ed
  join public.artworks a on a.id = ed.artwork_id
  where ed.artwork_id = review_artwork_edit.artwork_id and ed.status = 'pending'
    and ed.submitted_at = review_artwork_edit.submitted_at and a.status = 'approved'
  for update of ed, a;
  if not found then
    raise exception 'this edit is not waiting for review' using errcode = 'P0002';
  end if;

  if accept then
    if e.original_path is not null and (version is null or display_path is null or texture_path is null) then
      raise exception 'accepting a new picture needs its public pictures' using errcode = '22023';
    end if;
    update public.artworks a set
      title = e.title, theme = e.theme, medium = e.medium, fandom = e.fandom, description = e.description,
      original_path = coalesce(e.original_path, a.original_path),
      image_width = coalesce(e.image_width, a.image_width),
      image_height = coalesce(e.image_height, a.image_height),
      image_version = case when e.original_path is null then a.image_version else version end,
      display_path = case when e.original_path is null then a.display_path else review_artwork_edit.display_path end,
      texture_path = case when e.original_path is null then a.texture_path else review_artwork_edit.texture_path end,
      share_path = case when e.original_path is null then a.share_path else review_artwork_edit.share_path end,
      -- The process photos were aligned onto the old picture (QV.4): a new picture leaves them out.
      process_steps = case when e.original_path is null then a.process_steps else 0 end
    where a.id = e.artwork_id
    returning a.code into work_code;
    delete from public.artwork_edits ed where ed.artwork_id = e.artwork_id;
  else
    update public.artwork_edits ed set
      status = 'rejected', review_note = left(btrim(note), 300), original_path = null, image_width = null,
      image_height = null
    where ed.artwork_id = e.artwork_id;
    select a.code into work_code from public.artworks a where a.id = e.artwork_id;
  end if;

  insert into public.audit_log (actor_id, action, artwork_id, note)
  values (
    (select auth.uid()),
    case when accept then 'approve_edit' else 'reject_edit' end,
    e.artwork_id,
    nullif(left(btrim(note), 300), '')
  );
  return work_code;
end
$$;
revoke all on function public.review_artwork_edit(uuid, timestamptz, boolean, text, int, text, text, text) from public;
grant execute on function public.review_artwork_edit(uuid, timestamptz, boolean, text, int, text, text, text)
  to authenticated;

-- The edits waiting for an admin (the second list on /admin), oldest first, each with the version on show beside it
-- and its artist. Only edits of works still on show: a work hidden or removed meanwhile keeps its edit out of the
-- list. Admins only.
create or replace function public.admin_list_edits()
returns table (
  artwork_id uuid, code text, submitted_at timestamptz,
  title text, theme text, medium text, fandom text, description text,
  original_path text, image_width int, image_height int,
  current_title text, current_theme text, current_medium text, current_fandom text, current_description text,
  current_display_path text, current_width int, current_height int,
  artist_name text, artist_code text
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'only an admin can list edits' using errcode = '42501';
  end if;
  return query
  select e.artwork_id, a.code, e.submitted_at,
    e.title, e.theme, e.medium, e.fandom, e.description,
    e.original_path, e.image_width, e.image_height,
    a.title, a.theme, a.medium, a.fandom, a.description,
    a.display_path, a.image_width, a.image_height,
    p.display_name, p.public_code
  from public.artwork_edits e
  join public.artworks a on a.id = e.artwork_id
  left join public.profiles p on p.id = a.owner_id
  where e.status = 'pending' and a.status = 'approved'
  order by e.submitted_at;
end
$$;
revoke all on function public.admin_list_edits() from public;
grant execute on function public.admin_list_edits() to authenticated;

-- ─── managing the sections (DB.11) ──────────────────────────────────────────────────────────────────────
-- /admin/themes changes the `themes` table through these three functions, each with its audit_log line (section ids in
-- `note`). Saving and deleting lock the table against each other, so two admins never interleave.

-- Saves the whole list, in order, by an admin: names, description, letter, palette and whether it takes new works.
-- Each row is {id, label, label_en, description?, letter, palette, accepting, new?}; `new` marks a section the admin
-- added, the others must still exist. An id never changes, and no section is deleted here (admin_delete_theme()).
-- `base` is the newest updated_at the page was opened with: if anyone saved, added or deleted since, nothing is
-- written (40001). At least one section must take new works (22023). Only changed rows get a new updated_at.
-- Returns the list's newest updated_at, the next save's `base`.
create or replace function public.admin_save_themes(rows jsonb, base timestamptz)
returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  current_at timestamptz;
  changed text;
begin
  if not public.is_admin() then
    raise exception 'only an admin can change the sections' using errcode = '42501';
  end if;
  if jsonb_typeof(admin_save_themes.rows) is distinct from 'array'
    or jsonb_array_length(admin_save_themes.rows) not between 1 and 26
    or exists (
      select 1 from jsonb_array_elements(admin_save_themes.rows) s(v)
      where jsonb_typeof(s.v) <> 'object'
        or exists (
          select 1 from jsonb_object_keys(s.v) k
          where k not in ('id', 'label', 'label_en', 'description', 'letter', 'palette', 'accepting', 'new')
        )
        or jsonb_typeof(s.v -> 'id') is distinct from 'string'
        or jsonb_typeof(s.v -> 'accepting') is distinct from 'boolean'
        or jsonb_typeof(coalesce(s.v -> 'new', 'false')) <> 'boolean'
    )
    or (select count(distinct s.v ->> 'id') from jsonb_array_elements(admin_save_themes.rows) s(v))
      <> jsonb_array_length(admin_save_themes.rows)
    or (select count(distinct s.v ->> 'letter') from jsonb_array_elements(admin_save_themes.rows) s(v))
      <> jsonb_array_length(admin_save_themes.rows)
    or not exists (
      select 1 from jsonb_array_elements(admin_save_themes.rows) s(v) where s.v -> 'accepting' = 'true'::jsonb
    )
  then
    raise exception 'the sections are not valid' using errcode = '22023';
  end if;

  lock table public.themes in share row exclusive mode;
  select max(t.updated_at) into current_at from public.themes t;
  if current_at is distinct from admin_save_themes.base
    -- A section added or deleted meanwhile: every section must be here, each new or not as the page saw it.
    or exists (
      select 1 from public.themes t
      where not exists (select 1 from jsonb_array_elements(admin_save_themes.rows) s(v) where s.v ->> 'id' = t.id)
    )
    or exists (
      select 1 from jsonb_array_elements(admin_save_themes.rows) s(v)
      where coalesce((s.v ->> 'new')::boolean, false)
        = exists (select 1 from public.themes t where t.id = s.v ->> 'id')
    )
  then
    raise exception 'the sections were changed since they were opened' using errcode = '40001';
  end if;

  set constraints public.themes_letter_key deferred;
  with saved as (
    insert into public.themes as t (
      id, label, label_en, description, letter, palette, position, accepting, updated_at, updated_by
    )
    select
      s.v ->> 'id', btrim(s.v ->> 'label'), btrim(s.v ->> 'label_en'), nullif(btrim(s.v ->> 'description'), ''),
      s.v ->> 'letter', s.v ->> 'palette', s.i::int, (s.v ->> 'accepting')::boolean, now(), (select auth.uid())
    from jsonb_array_elements(admin_save_themes.rows) with ordinality s(v, i)
    on conflict (id) do update set
      label = excluded.label, label_en = excluded.label_en, description = excluded.description,
      letter = excluded.letter, palette = excluded.palette, position = excluded.position,
      accepting = excluded.accepting, updated_at = excluded.updated_at, updated_by = excluded.updated_by
    where (t.label, t.label_en, t.description, t.letter, t.palette, t.position, t.accepting)
      is distinct from (excluded.label, excluded.label_en, excluded.description, excluded.letter, excluded.palette,
        excluded.position, excluded.accepting)
    returning t.id
  )
  select string_agg(saved.id, ',' order by saved.id) into changed from saved;
  set constraints public.themes_letter_key immediate;

  if changed is not null then
    insert into public.audit_log (actor_id, action, note)
    values ((select auth.uid()), 'save_themes', left(changed, 300));
  end if;
  return (select max(t.updated_at) from public.themes t);
end
$$;
revoke all on function public.admin_save_themes(jsonb, timestamptz) from public;
grant execute on function public.admin_save_themes(jsonb, timestamptz) to authenticated;

-- Moves every work of a section, and students' edits of works, to another section, by an admin; before deleting it,
-- or to merge two. P0002 if either section does not exist. Returns how many works moved.
create or replace function public.admin_move_theme_works(from_id text, to_id text) returns int
language plpgsql security definer set search_path = '' as $$
declare
  moved int;
begin
  if not public.is_admin() then
    raise exception 'only an admin can move works between sections' using errcode = '42501';
  end if;
  if from_id = to_id then
    raise exception 'a section cannot move its works to itself' using errcode = '22023';
  end if;
  if (select count(*) from public.themes t where t.id in (from_id, to_id)) <> 2 then
    raise exception 'no such section' using errcode = 'P0002';
  end if;

  update public.artworks a set theme = to_id where a.theme = from_id;
  get diagnostics moved = row_count;
  update public.artwork_edits e set theme = to_id where e.theme = from_id;
  -- Its picture was one of those works (DB.12): now in another section.
  update public.themes t set cover_code = null where t.id = from_id and t.cover_code is not null;

  insert into public.audit_log (actor_id, action, note)
  values ((select auth.uid()), 'move_theme_works', format('%s -> %s (%s)', from_id, to_id, moved));
  return moved;
end
$$;
revoke all on function public.admin_move_theme_works(text, text) from public;
grant execute on function public.admin_move_theme_works(text, text) to authenticated;

-- Deletes an empty section, by an admin. A section with works, or students' edits (waiting, or refused and kept), is
-- refused (23503, as the foreign key would, also when a student posts into it meanwhile); so is the only section, or
-- the only one taking new works (P0001). P0002 if it does not exist. Returns the picture uploaded for it (DB.12), if
-- any, for the server to delete from the `sections` bucket.
drop function if exists public.admin_delete_theme(text);
create function public.admin_delete_theme(theme_id text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  picture text;
begin
  if not public.is_admin() then
    raise exception 'only an admin can delete a section' using errcode = '42501';
  end if;

  lock table public.themes in share row exclusive mode;
  if not exists (select 1 from public.themes t where t.id = theme_id) then
    raise exception 'no such section' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.artworks a where a.theme = theme_id)
    or exists (select 1 from public.artwork_edits e where e.theme = theme_id)
  then
    raise exception 'the section still has works' using errcode = '23503';
  end if;
  if not exists (select 1 from public.themes t where t.id <> theme_id and t.accepting) then
    raise exception 'the last section taking new works cannot be deleted' using errcode = 'P0001';
  end if;

  delete from public.themes t where t.id = theme_id returning t.cover_path into picture;
  insert into public.audit_log (actor_id, action, note) values ((select auth.uid()), 'delete_theme', theme_id);
  return picture;
end
$$;
revoke all on function public.admin_delete_theme(text) from public;
grant execute on function public.admin_delete_theme(text) to authenticated;

-- ─── sections in full: palettes, pictures, moving single works (DB.12) ──────────────────────────────────────────

-- Public bucket for pictures uploaded for a section: `<section id>/<random>.webp`, a new name for every file, so a
-- file is never replaced and can be cached. The page shrinks the picture to WebP before uploading it through a signed
-- link the server makes, as that admin; only admins add, read and delete here.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sections', 'sections', true, 2097152, array['image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "sections bucket: admins read" on storage.objects;
create policy "sections bucket: admins read" on storage.objects
  for select to authenticated using (bucket_id = 'sections' and (select public.is_admin()));
drop policy if exists "sections bucket: admins add" on storage.objects;
create policy "sections bucket: admins add" on storage.objects
  for insert to authenticated with check (bucket_id = 'sections' and (select public.is_admin()));
drop policy if exists "sections bucket: admins delete" on storage.objects;
create policy "sections bucket: admins delete" on storage.objects
  for delete to authenticated using (bucket_id = 'sections' and (select public.is_admin()));

-- Saves one section from its own page, by an admin: names, descriptions, introduction, letter, palette, whether it
-- takes new works, and its picture (a work of it on show, or an uploaded file already in the bucket, P0002 if not).
-- `base` is its updated_at when the page was opened (40001 if anyone saved since; P0002 if it is gone). The last
-- section taking new works cannot close (22023), nor can its picture become a work of another section or not on show
-- (22023); a picture it already had that was hidden or moved since is let go instead (P1.21). Returns {saved_at, replaced_picture}: the next save's base, and the uploaded file it no longer uses, which
-- the server deletes.
create or replace function public.admin_save_theme(
  theme_id text,
  label text,
  label_en text,
  description text,
  intro text,
  intro_en text,
  letter text,
  palette text,
  accepting boolean,
  cover_code text,
  cover_path text,
  base timestamptz
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current_at timestamptz;
  old_picture text;
  old_code text;
  cover_work text := admin_save_theme.cover_code;
  saved_at timestamptz;
begin
  if not public.is_admin() then
    raise exception 'only an admin can change the sections' using errcode = '42501';
  end if;

  lock table public.themes in share row exclusive mode;
  select t.updated_at, t.cover_path, t.cover_code into current_at, old_picture, old_code from public.themes t where t.id = theme_id;
  if not found then
    raise exception 'no such section' using errcode = 'P0002';
  end if;
  if current_at is distinct from admin_save_theme.base then
    raise exception 'the section was changed since it was opened' using errcode = '40001';
  end if;
  if admin_save_theme.accepting is not true
    and not exists (select 1 from public.themes t where t.id <> theme_id and t.accepting)
  then
    raise exception 'the last section taking new works cannot close' using errcode = '22023';
  end if;
  if cover_work is not null and not exists (
    select 1 from public.artworks a where a.code = cover_work and a.theme = theme_id and a.status = 'approved'
  ) then
    if cover_work is distinct from old_code then
      raise exception 'the picture must be a work of this section on show' using errcode = '22023';
    end if;
    cover_work := null;
  end if;
  if admin_save_theme.cover_path is not null and admin_save_theme.cover_path is distinct from old_picture
    and not exists (
      select 1 from storage.objects o where o.bucket_id = 'sections' and o.name = admin_save_theme.cover_path
    )
  then
    raise exception 'the picture is not uploaded' using errcode = 'P0002';
  end if;

  update public.themes t set
    label = btrim(admin_save_theme.label),
    label_en = btrim(admin_save_theme.label_en),
    description = nullif(btrim(admin_save_theme.description), ''),
    intro = nullif(btrim(admin_save_theme.intro), ''),
    intro_en = nullif(btrim(admin_save_theme.intro_en), ''),
    letter = admin_save_theme.letter,
    palette = admin_save_theme.palette,
    accepting = admin_save_theme.accepting,
    cover_code = cover_work,
    cover_path = admin_save_theme.cover_path,
    updated_at = now(),
    updated_by = (select auth.uid())
  where t.id = theme_id
  returning t.updated_at into saved_at;

  insert into public.audit_log (actor_id, action, note) values ((select auth.uid()), 'save_theme', theme_id);
  return jsonb_build_object(
    'saved_at', saved_at,
    'replaced_picture', case when old_picture is distinct from admin_save_theme.cover_path then old_picture end
  );
end
$$;
revoke all on function public.admin_save_theme(
  text, text, text, text, text, text, text, text, boolean, text, text, timestamptz
) from public;
grant execute on function public.admin_save_theme(
  text, text, text, text, text, text, text, text, boolean, text, text, timestamptz
) to authenticated;

-- Moves some works (by code, 1 to 200), and students' edits of them, to a section, by an admin, with one audit_log
-- line each (the work, and "from -> to" in `note`). A work already there, or no such code, is skipped. A moved work
-- stops being its old section's picture. P0002 if the section does not exist. Returns how many works moved.
create or replace function public.admin_move_works(codes text[], to_id text) returns int
language plpgsql security definer set search_path = '' as $$
declare
  moved int;
begin
  if not public.is_admin() then
    raise exception 'only an admin can move works between sections' using errcode = '42501';
  end if;
  if coalesce(cardinality(codes), 0) not between 1 and 200 then
    raise exception 'between 1 and 200 works' using errcode = '22023';
  end if;
  if not exists (select 1 from public.themes t where t.id = to_id) then
    raise exception 'no such section' using errcode = 'P0002';
  end if;

  with moving as (
    select a.id, a.code, a.theme as from_id from public.artworks a
    where a.code = any (codes) and a.theme <> to_id
    for update
  ),
  done as (
    update public.artworks a set theme = to_id from moving m where a.id = m.id
    returning m.id, m.code, m.from_id
  ),
  logged as (
    insert into public.audit_log (actor_id, action, artwork_id, note)
    select (select auth.uid()), 'move_work', d.id, format('%s -> %s', d.from_id, to_id) from done d
    returning 1
  ),
  -- A waiting edit follows its work, unless the student asked for another section: that stays for whoever reviews it.
  edited as (
    update public.artwork_edits e set theme = to_id from done d where e.artwork_id = d.id and e.theme = d.from_id
  )
  select count(*) into moved from logged;

  update public.themes t set cover_code = null where t.cover_code = any (codes) and t.id <> to_id;
  return moved;
end
$$;
revoke all on function public.admin_move_works(text[], text) from public;
grant execute on function public.admin_move_works(text[], text) to authenticated;

-- Saves a palette admins made (a new one when `base` is null), by an admin: its name and its 11 colours, as
-- {wall, accent, floor, floor_line, ceiling, skirting, light, laylight, background, banner_text, banner_sub}, each
-- '#rrggbb' (22023 if not). A built-in palette cannot change (P0001). 40001 if anyone saved or deleted it since the
-- page was opened (or made one with this id). Returns its updated_at, the next save's base.
create or replace function public.admin_save_palette(palette_id text, label text, colours jsonb, base timestamptz)
returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  keys constant text[] := array[
    'wall', 'accent', 'floor', 'floor_line', 'ceiling', 'skirting', 'light', 'laylight', 'background', 'banner_text',
    'banner_sub'
  ];
  is_builtin boolean;
  current_at timestamptz;
  saved_at timestamptz;
  c jsonb := admin_save_palette.colours;
begin
  if not public.is_admin() then
    raise exception 'only an admin can change palettes' using errcode = '42501';
  end if;
  if jsonb_typeof(c) is distinct from 'object'
    or (select count(*) from jsonb_object_keys(c)) <> cardinality(keys)
    or exists (
      select 1 from unnest(keys) k
      where jsonb_typeof(c -> k) is distinct from 'string' or (c ->> k) !~ '^#[0-9a-f]{6}$'
    )
  then
    raise exception 'the colours are not valid' using errcode = '22023';
  end if;

  -- One save at a time, also when there is no row yet to lock (as admin_save_tour).
  perform pg_advisory_xact_lock(hashtextextended('palettes:' || palette_id, 0));
  select p.builtin, p.updated_at into is_builtin, current_at
  from public.palettes p where p.id = palette_id for update;
  if is_builtin then
    raise exception 'a built-in palette cannot change' using errcode = 'P0001';
  end if;
  if current_at is distinct from admin_save_palette.base then
    raise exception 'the palette was changed since it was opened' using errcode = '40001';
  end if;

  insert into public.palettes as p (
    id, label, position, wall, accent, floor, floor_line, ceiling, skirting, light, laylight, background,
    banner_text, banner_sub, updated_at, updated_by
  )
  values (
    palette_id, btrim(admin_save_palette.label),
    coalesce((select max(q.position) from public.palettes q), 0) + 1,
    c ->> 'wall', c ->> 'accent', c ->> 'floor', c ->> 'floor_line', c ->> 'ceiling', c ->> 'skirting',
    c ->> 'light', c ->> 'laylight', c ->> 'background', c ->> 'banner_text', c ->> 'banner_sub',
    now(), (select auth.uid())
  )
  on conflict (id) do update set
    label = excluded.label, wall = excluded.wall, accent = excluded.accent, floor = excluded.floor,
    floor_line = excluded.floor_line, ceiling = excluded.ceiling, skirting = excluded.skirting,
    light = excluded.light, laylight = excluded.laylight, background = excluded.background,
    banner_text = excluded.banner_text, banner_sub = excluded.banner_sub,
    updated_at = excluded.updated_at, updated_by = excluded.updated_by
  returning p.updated_at into saved_at;

  insert into public.audit_log (actor_id, action, note) values ((select auth.uid()), 'save_palette', palette_id);
  return saved_at;
end
$$;
revoke all on function public.admin_save_palette(text, text, jsonb, timestamptz) from public;
grant execute on function public.admin_save_palette(text, text, jsonb, timestamptz) to authenticated;

-- Deletes a palette admins made, by an admin. Not a built-in one (P0001), nor one a section uses (23503, as the
-- foreign key would). P0002 if it does not exist.
create or replace function public.admin_delete_palette(palette_id text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  is_builtin boolean;
begin
  if not public.is_admin() then
    raise exception 'only an admin can delete palettes' using errcode = '42501';
  end if;
  select p.builtin into is_builtin from public.palettes p where p.id = palette_id for update;
  if not found then
    raise exception 'no such palette' using errcode = 'P0002';
  end if;
  if is_builtin then
    raise exception 'a built-in palette cannot be deleted' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.themes t where t.palette = palette_id) then
    raise exception 'a section uses this palette' using errcode = '23503';
  end if;
  delete from public.palettes p where p.id = palette_id;
  insert into public.audit_log (actor_id, action, note) values ((select auth.uid()), 'delete_palette', palette_id);
end
$$;
revoke all on function public.admin_delete_palette(text) from public;
grant execute on function public.admin_delete_palette(text) to authenticated;

-- ─── managing the mediums (P3.14) ───────────────────────────────────────────────────────────────────────
-- /admin/mediums changes the `mediums` table through these two functions, each with its audit_log line (medium ids in
-- `note`). Saving and deleting lock the table against each other, so two admins never interleave.

-- Saves the whole list, in order, by an admin: names, the AI's hint, how to look, and whether it takes new works.
-- Each row is {id, label, label_en, ai_hint, looking?, looking_en?, accepting, new?}; `new` marks a medium the admin
-- added, the others must still exist. An id never changes, and no medium is deleted here (admin_delete_medium()).
-- `base` is the newest updated_at the page was opened with (null for an empty list): if anyone saved, added or deleted
-- since, nothing is written (40001). 22023 if the rows are not shaped so; 23514 if a text is too long or empty. Only
-- changed rows get a new updated_at. Returns the list's newest updated_at, the next save's `base`.
create or replace function public.admin_save_mediums(rows jsonb, base timestamptz)
returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  current_at timestamptz;
  changed text;
begin
  if not public.is_admin() then
    raise exception 'only an admin can change the mediums' using errcode = '42501';
  end if;
  if jsonb_typeof(admin_save_mediums.rows) is distinct from 'array'
    or jsonb_array_length(admin_save_mediums.rows) > 30
    or exists (
      select 1 from jsonb_array_elements(admin_save_mediums.rows) s(v)
      where jsonb_typeof(s.v) <> 'object'
        or exists (
          select 1 from jsonb_object_keys(s.v) k
          where k not in ('id', 'label', 'label_en', 'ai_hint', 'looking', 'looking_en', 'accepting', 'new')
        )
        or jsonb_typeof(s.v -> 'id') is distinct from 'string'
        or jsonb_typeof(s.v -> 'label') is distinct from 'string'
        or jsonb_typeof(s.v -> 'label_en') is distinct from 'string'
        or jsonb_typeof(s.v -> 'ai_hint') is distinct from 'string'
        or jsonb_typeof(coalesce(s.v -> 'looking', 'null')) not in ('string', 'null')
        or jsonb_typeof(coalesce(s.v -> 'looking_en', 'null')) not in ('string', 'null')
        or jsonb_typeof(s.v -> 'accepting') is distinct from 'boolean'
        or jsonb_typeof(coalesce(s.v -> 'new', 'false')) <> 'boolean'
    )
    or (select count(distinct s.v ->> 'id') from jsonb_array_elements(admin_save_mediums.rows) s(v))
      <> jsonb_array_length(admin_save_mediums.rows)
  then
    raise exception 'the mediums are not valid' using errcode = '22023';
  end if;

  lock table public.mediums in share row exclusive mode;
  select max(m.updated_at) into current_at from public.mediums m;
  if current_at is distinct from admin_save_mediums.base
    -- A medium added or deleted meanwhile: every medium must be here, each new or not as the page saw it.
    or exists (
      select 1 from public.mediums m
      where not exists (select 1 from jsonb_array_elements(admin_save_mediums.rows) s(v) where s.v ->> 'id' = m.id)
    )
    or exists (
      select 1 from jsonb_array_elements(admin_save_mediums.rows) s(v)
      where coalesce((s.v ->> 'new')::boolean, false)
        = exists (select 1 from public.mediums m where m.id = s.v ->> 'id')
    )
  then
    raise exception 'the mediums were changed since they were opened' using errcode = '40001';
  end if;

  with saved as (
    insert into public.mediums as m (
      id, label, label_en, ai_hint, looking, looking_en, position, accepting, updated_at, updated_by
    )
    select
      s.v ->> 'id', btrim(s.v ->> 'label'), btrim(s.v ->> 'label_en'), btrim(s.v ->> 'ai_hint'),
      nullif(btrim(s.v ->> 'looking'), ''), nullif(btrim(s.v ->> 'looking_en'), ''), s.i::int,
      (s.v ->> 'accepting')::boolean, now(), (select auth.uid())
    from jsonb_array_elements(admin_save_mediums.rows) with ordinality s(v, i)
    on conflict (id) do update set
      label = excluded.label, label_en = excluded.label_en, ai_hint = excluded.ai_hint, looking = excluded.looking,
      looking_en = excluded.looking_en, position = excluded.position, accepting = excluded.accepting,
      updated_at = excluded.updated_at, updated_by = excluded.updated_by
    where (m.label, m.label_en, m.ai_hint, m.looking, m.looking_en, m.position, m.accepting)
      is distinct from (excluded.label, excluded.label_en, excluded.ai_hint, excluded.looking, excluded.looking_en,
        excluded.position, excluded.accepting)
    returning m.id
  )
  select string_agg(saved.id, ',' order by saved.id) into changed from saved;

  if changed is not null then
    insert into public.audit_log (actor_id, action, note)
    values ((select auth.uid()), 'save_mediums', left(changed, 300));
  end if;
  return (select max(m.updated_at) from public.mediums m);
end
$$;
revoke all on function public.admin_save_mediums(jsonb, timestamptz) from public;
grant execute on function public.admin_save_mediums(jsonb, timestamptz) to authenticated;

-- Deletes a medium no work and no edit waiting uses (23503 if one does: turn off `accepting` instead), by an admin.
-- P0002 if it does not exist.
create or replace function public.admin_delete_medium(medium_id text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'only an admin can delete mediums' using errcode = '42501';
  end if;
  lock table public.mediums in share row exclusive mode;
  if not exists (select 1 from public.mediums m where m.id = medium_id) then
    raise exception 'no such medium' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.artworks a where a.medium = medium_id)
    or exists (select 1 from public.artwork_edits e where e.medium = medium_id)
  then
    raise exception 'works use this medium' using errcode = '23503';
  end if;
  delete from public.mediums m where m.id = medium_id;
  insert into public.audit_log (actor_id, action, note) values ((select auth.uid()), 'delete_medium', medium_id);
end
$$;
revoke all on function public.admin_delete_medium(text) from public;
grant execute on function public.admin_delete_medium(text) to authenticated;

-- ─── site_settings: what admins set for the whole site (P3.14) ──────────────────────────────────────────
-- One row (its key can only be true). `accepting`: whether students may send new works and edits at all; `notice`:
-- a line shown to students where they post, in both interface languages; `submissions_per_day`: how many works one
-- student may send in a rolling day; `ai_budget_usd`: the monthly AI budget the statistics compare spending with.
-- The server enforces the first three (src/lib/limits.ts). Everyone may read them, except who changed them. Made once
-- with the defaults the code used before; running this file again never resets what admins set on /admin/settings.
create table if not exists public.site_settings (
  id boolean primary key default true check (id),
  accepting boolean not null default true,
  notice text check (char_length(btrim(notice)) between 1 and 300),
  notice_en text check (char_length(btrim(notice_en)) between 1 and 300),
  submissions_per_day int not null default 10 check (submissions_per_day between 1 and 100),
  ai_budget_usd numeric(6, 2) not null default 5 check (ai_budget_usd between 0 and 100),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);
insert into public.site_settings (id) values (true) on conflict (id) do nothing;
alter table public.site_settings enable row level security;
revoke all on public.site_settings from anon, authenticated;
grant select (id, accepting, notice, notice_en, submissions_per_day, ai_budget_usd, updated_at)
  on public.site_settings to anon, authenticated;
drop policy if exists "site_settings: everyone reads" on public.site_settings;
create policy "site_settings: everyone reads" on public.site_settings
  for select to anon, authenticated using (true);

-- Saves the settings, by an admin: {accepting, notice, notice_en, submissions_per_day, ai_budget_usd}, each present
-- (a notice may be null or empty, for none). 22023 if not shaped so; 23514 if a value is out of its range. `base` is
-- the updated_at the page was opened with: if anyone saved since, nothing is written (40001). The audit_log line names
-- the settings that changed; nothing changed, no line. Returns the new updated_at, the next save's `base`.
create or replace function public.admin_save_settings(settings jsonb, base timestamptz)
returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  s jsonb := admin_save_settings.settings;
  cur public.site_settings;
  new_notice text := nullif(btrim(s ->> 'notice'), '');
  new_notice_en text := nullif(btrim(s ->> 'notice_en'), '');
  changed text[] := '{}';
  saved_at timestamptz;
begin
  if not public.is_admin() then
    raise exception 'only an admin can change the settings' using errcode = '42501';
  end if;
  if jsonb_typeof(s) is distinct from 'object'
    or (select count(*) from jsonb_object_keys(s)) <> 5
    or jsonb_typeof(s -> 'accepting') is distinct from 'boolean'
    or jsonb_typeof(s -> 'notice') not in ('string', 'null')
    or jsonb_typeof(s -> 'notice_en') not in ('string', 'null')
    or jsonb_typeof(s -> 'submissions_per_day') is distinct from 'number'
    or (s ->> 'submissions_per_day') !~ '^[0-9]+$'
    or jsonb_typeof(s -> 'ai_budget_usd') is distinct from 'number'
  then
    raise exception 'the settings are not valid' using errcode = '22023';
  end if;

  select * into cur from public.site_settings where id for update;
  if cur.updated_at is distinct from admin_save_settings.base then
    raise exception 'the settings were changed since they were opened' using errcode = '40001';
  end if;

  if cur.accepting <> (s ->> 'accepting')::boolean then changed := array_append(changed, 'accepting'); end if;
  if cur.notice is distinct from new_notice then changed := array_append(changed, 'notice'); end if;
  if cur.notice_en is distinct from new_notice_en then changed := array_append(changed, 'notice_en'); end if;
  if cur.submissions_per_day <> (s ->> 'submissions_per_day')::numeric then
    changed := array_append(changed, 'submissions_per_day');
  end if;
  if cur.ai_budget_usd <> (s ->> 'ai_budget_usd')::numeric then
    changed := array_append(changed, 'ai_budget_usd');
  end if;
  if cardinality(changed) = 0 then
    return cur.updated_at;
  end if;

  update public.site_settings set
    accepting = (s ->> 'accepting')::boolean, notice = new_notice, notice_en = new_notice_en,
    submissions_per_day = (s ->> 'submissions_per_day')::int, ai_budget_usd = (s ->> 'ai_budget_usd')::numeric,
    updated_at = now(), updated_by = (select auth.uid())
  where id
  returning updated_at into saved_at;

  insert into public.audit_log (actor_id, action, note)
  values ((select auth.uid()), 'save_settings', array_to_string(changed, ','));
  return saved_at;
end
$$;
revoke all on function public.admin_save_settings(jsonb, timestamptz) from public;
grant execute on function public.admin_save_settings(jsonb, timestamptz) to authenticated;
