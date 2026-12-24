-- Access tests for schema.sql (DB.3): who may read and change what, checked in the database itself, so a page or
-- Server Action that forgot a check still could not leak or change data. Run with `npm run test:db`, which loads
-- stubs.sql and schema.sql into an empty database first. Any failed check stops the run with "FAIL: …".
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = warning;

-- ─── helpers ────────────────────────────────────────────────────────────────────────────────────────────
create schema test;
grant usage on schema test to anon, authenticated, service_role;

create function test.eq(actual bigint, expected bigint, what text) returns void language plpgsql as $$
begin
  if actual is distinct from expected then
    raise exception 'FAIL: % (got %, expected %)', what, actual, expected;
  end if;
end $$;

create function test.yes(ok boolean, what text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'FAIL: %', what; end if;
end $$;

-- `stmt` must be refused for lack of rights: a missing grant, a row level security check, or a function's own
-- "only an admin" check (all SQLSTATE 42501). Any other outcome, success included, fails the test.
create function test.refused(stmt text, what text) returns void language plpgsql as $$
begin
  execute stmt;
  raise exception 'FAIL: % was allowed', what;
exception when insufficient_privilege then
  null;
end $$;

-- How many rows `stmt` (an update or delete with `returning 1`) changed.
create function test.changed(stmt text) returns bigint language plpgsql as $$
declare n bigint;
begin
  execute format('with c as (%s) select count(*) from c', stmt) into n;
  return n;
end $$;

-- `stmt` must fail with SQLSTATE `code` (a function's own refusal, a check, a stale save); anything else fails.
create function test.fails(stmt text, code text, what text) returns void language plpgsql as $$
declare ran boolean := false;
begin
  begin
    execute stmt;
    ran := true;
  exception when others then
    if sqlstate <> code then
      raise exception 'FAIL: % (got % "%", expected %)', what, sqlstate, sqlerrm, code;
    end if;
  end;
  if ran then raise exception 'FAIL: % was allowed', what; end if;
end $$;

-- The sections as /admin/themes sends them to admin_save_themes(), in their order: change them with jsonb_set.
create function test.section_rows() returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('id', t.id, 'label', t.label, 'label_en', t.label_en,
    'description', t.description, 'letter', t.letter, 'palette', t.palette, 'accepting', t.accepting)
    order by t.position, t.id)
  from public.themes t
$$;

-- The newest change to the sections: admin_save_themes()'s `base`.
create function test.sections_base() returns text language sql as $$
  select quote_literal(max(t.updated_at)) from public.themes t
$$;

-- A palette's 11 colours as admin_save_palette() takes them.
create function test.palette_colours(palette text) returns jsonb language sql as $$
  select jsonb_build_object('wall', p.wall, 'accent', p.accent, 'floor', p.floor, 'floor_line', p.floor_line,
    'ceiling', p.ceiling, 'skirting', p.skirting, 'light', p.light, 'laylight', p.laylight,
    'background', p.background, 'banner_text', p.banner_text, 'banner_sub', p.banner_sub)
  from public.palettes p where p.id = palette
$$;

-- The mediums as /admin/mediums sends them to admin_save_mediums(), in their order: change them with jsonb_set.
create function test.medium_rows() returns jsonb language sql as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'label', m.label, 'label_en', m.label_en,
    'ai_hint', m.ai_hint, 'looking', m.looking, 'looking_en', m.looking_en, 'accepting', m.accepting)
    order by m.position, m.id), '[]')
  from public.mediums m
$$;

-- Every work's code, whatever its status: for asking a public function about works the asker cannot see.
create function test.all_codes() returns text[] language sql security definer as $$
  select array_agg(code) from public.artworks
$$;

-- The settings as /admin/settings sends them to admin_save_settings(): change them with ||.
create function test.settings() returns jsonb language sql as $$
  select jsonb_build_object('accepting', s.accepting, 'notice', s.notice, 'notice_en', s.notice_en,
    'submissions_per_day', s.submissions_per_day, 'ai_budget_usd', s.ai_budget_usd)
  from public.site_settings s
$$;

grant execute on all functions in schema test to anon, authenticated, service_role;

-- ─── people and works ───────────────────────────────────────────────────────────────────────────────────
-- a: a teacher (admin). s1, s2: confirmed students. p: a student waiting for confirmation. l: a locked admin.
-- sa: the super admin.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000aa', 'teacher@example.com'),
  ('00000000-0000-0000-0000-0000000000a1', 's1@example.com'),
  ('00000000-0000-0000-0000-0000000000a2', 's2@example.com'),
  ('00000000-0000-0000-0000-0000000000a3', 'pending@example.com'),
  ('00000000-0000-0000-0000-0000000000a4', 'locked@example.com'),
  ('00000000-0000-0000-0000-0000000000a5', 'super@example.com');
insert into public.profiles (id, display_name, role, status, rules_version, public_code) values
  ('00000000-0000-0000-0000-0000000000aa', 'Cô Lan', 'admin', 'active', 'v', 'teach1'),
  ('00000000-0000-0000-0000-0000000000a1', 'Bạn Một', 'student', 'active', 'v', 'stud01'),
  ('00000000-0000-0000-0000-0000000000a2', 'Bạn Hai', 'student', 'active', 'v', 'stud02'),
  ('00000000-0000-0000-0000-0000000000a3', 'Bạn Ba', 'student', 'pending', 'v', 'stud03'),
  ('00000000-0000-0000-0000-0000000000a4', 'Thầy Khoá', 'admin', 'locked', 'v', 'lock01'),
  ('00000000-0000-0000-0000-0000000000a5', 'Trưởng bộ môn', 'super_admin', 'active', 'v', 'super1');

insert into public.artworks (id, code, owner_id, title, theme, status, original_path, image_width, image_height,
  image_version, display_path, texture_path, share_path, submitted_at) values
  ('10000000-0000-0000-0000-000000000001', 'one001', '00000000-0000-0000-0000-0000000000a1', 'Của Một, chờ duyệt',
    'anime', 'pending', 'a1/1/original.jpg', 800, 600, 0, null, null, null, now()),
  ('10000000-0000-0000-0000-000000000002', 'two002', '00000000-0000-0000-0000-0000000000a2', 'Của Hai, chờ duyệt',
    'manga', 'pending', 'a2/2/original.jpg', 800, 600, 0, null, null, null, now()),
  ('10000000-0000-0000-0000-000000000003', 'two003', '00000000-0000-0000-0000-0000000000a2', 'Của Hai, đã duyệt',
    'game', 'approved', 'a2/3/original.jpg', 800, 600, 1, 'two003/v1/display.webp', 'two003/v1/texture.webp',
    'two003/v1/share.jpg', now()),
  ('10000000-0000-0000-0000-000000000004', 'two004', '00000000-0000-0000-0000-0000000000a2', 'Của Hai, đã ẩn',
    'game', 'hidden', 'a2/4/original.jpg', 800, 600, 1, null, null, null, now()),
  ('10000000-0000-0000-0000-000000000005', 'thr005', '00000000-0000-0000-0000-0000000000a3', 'Của Ba, chờ duyệt',
    'anime', 'pending', 'a3/5/original.jpg', 800, 600, 0, null, null, null, now());

-- Drawing-process photos (QV.4) and the student's recording (3D.7) with the approved work and the hidden one.
update public.artworks set process_steps = 3 where code in ('two003', 'two004');
update public.artworks set audio_path = owner_id || '/' || id || '/voice.webm' where code in ('two003', 'two004');
do $$ begin
  update public.artworks set audio_path = 'narrations/two003/a.mp3' where code = 'two003';
  raise exception 'FAIL: a recording stored anywhere but next to the work''s picture was allowed';
exception when check_violation then null;
end $$;

insert into public.audit_log (actor_id, action, artwork_id) values
  ('00000000-0000-0000-0000-0000000000aa', 'approve', '10000000-0000-0000-0000-000000000003');
insert into public.artwork_checks (artwork_id, original_path, outcome, provider) values
  ('10000000-0000-0000-0000-000000000002', 'a2/2/original.jpg', 'ok', 'gemini');
insert into public.artwork_views (code, day, views) values ('two003', current_date, 5);
insert into public.reports (code, reason) values ('two003', 'other');
insert into storage.objects (bucket_id, name) values
  ('originals', 'a2/2/original.jpg'), ('artworks', 'two003/v1/display.webp');
-- Hai's edit of their work on show (P2.11), with a new picture, and one of their hidden work.
insert into public.artwork_edits (artwork_id, title, theme, original_path, image_width, image_height, submitted_at)
values
  ('10000000-0000-0000-0000-000000000003', 'Của Hai, bản sửa', 'manga', 'a2/3/original-aaaaaaaaaaaa.jpg', 900, 700,
    '2026-12-14 10:00:00+00'),
  ('10000000-0000-0000-0000-000000000004', 'Của Hai, ẩn, bản sửa', 'game', null, null, null, '2026-12-14 10:00:00+00');

-- ─── a visitor (not signed in) ──────────────────────────────────────────────────────────────────────────
set role anon;
select set_config('test.uid', '', false);

select test.refused('select 1 from public.artworks', 'visitor reads the artworks table');
select test.refused('select 1 from public.profiles', 'visitor reads the profiles table');
select test.refused('select 1 from public.audit_log', 'visitor reads the audit log');
select test.refused('select 1 from public.reports', 'visitor reads reports');
select test.refused('select 1 from public.artwork_checks', 'visitor reads AI checks');
select test.refused('select 1 from public.ai_spend', 'visitor reads what the AI cost');
select test.refused($$select public.count_ai_calls('x', 1)$$, 'visitor adds an AI cost');
select test.refused('select 1 from public.artwork_views', 'visitor reads view counts');
select test.refused('select 1 from public.artwork_edits', 'visitor reads edits of works on show');
select test.refused($$select public.review_artwork_edit('10000000-0000-0000-0000-000000000003',
  '2026-12-14 10:00:00+00', true)$$, 'visitor accepts an edit');
select test.refused('select 1 from storage.objects', 'visitor lists stored files');
select test.refused($$select public.report_artwork('two003', 'other')$$, 'visitor reports without the server');
select test.refused($$select public.count_artwork_view('two003')$$, 'visitor counts a view without the server');
select test.refused($$select public.review_artwork('10000000-0000-0000-0000-000000000002', 'approve')$$,
  'visitor approves a work');
select test.refused('select public.admin_stats()', 'visitor reads the statistics');

-- Public works: only approved, hidden and removed ones are listed, and only an approved one shows what it is.
select test.eq((select count(*) from public.list_public_artworks()), 2, 'visitor sees two posted works');
select test.eq((select count(*) from public.list_public_artworks() where status = 'pending'), 0,
  'visitor sees no work waiting for review');
select test.yes((select title = 'Của Hai, đã duyệt' and process_steps = 3 and voice_ext = 'webm'
  from public.list_public_artworks() where code = 'two003'),
  'visitor sees an approved work''s title, its drawing-process steps and its recording''s type');
select test.yes((select title is null and display_path is null and description_en is null and process_steps = 0
  and voice_ext is null from public.list_public_artworks() where code = 'two004'),
  'visitor sees nothing of a hidden work but its code and status');
-- The one-code lookup (P1.23) answers exactly what the list does, for every work there is.
select test.eq((select count(*) from (
    (select code, status from public.list_public_artworks()
      except select * from public.public_artwork_statuses(test.all_codes()))
    union all
    (select * from public.public_artwork_statuses(test.all_codes())
      except select code, status from public.list_public_artworks())) d), 0,
  'a link opens what the public list says');
select test.yes((select array_agg(status) = array['hidden'] from public.public_artwork_statuses(array['two004', 'nope00'])),
  'a link lookup answers only about the codes asked');
select test.eq((select count(*) from public.get_public_profile('stud02')), 1, 'visitor sees a confirmed profile');
select test.eq((select count(*) from public.get_public_profile('stud03')), 0, 'visitor sees no unconfirmed profile');
select test.eq((select count(*) from public.get_public_profile('lock01')), 0, 'visitor sees no locked profile');
select test.eq((select count(*) from public.tours), 0, 'visitor may read tours');
select test.eq((select count(*) from public.themes where accepting), 4, 'visitor reads the four first sections');
select test.refused('select updated_by from public.themes', 'visitor reads who changed a section');
select test.refused($$update public.themes set label = 'X' where id = 'anime'$$, 'visitor renames a section');
-- Palettes (DB.12): the built-in ones, for the public 3D rooms.
select test.eq((select count(*) from public.palettes where builtin), 10, 'visitor reads the built-in palettes');
select test.refused('select updated_by from public.palettes', 'visitor reads who changed a palette');
select test.refused($$update public.palettes set wall = '#000000' where id = 'pastel'$$, 'visitor repaints a palette');
-- Mediums and the site's settings (P3.14): read by everyone, changed only by admins through their functions.
select test.yes((select string_agg(id, ' ' order by position) from public.mediums)
  = 'but-bi-xanh but-bi-mau chi-mau chi-than mau-nuoc', 'visitor reads the five first mediums, in order');
select test.refused('select updated_by from public.mediums', 'visitor reads who changed a medium');
select test.refused($$update public.mediums set label = 'X' where id = 'chi-mau'$$, 'visitor renames a medium');
select test.refused($$select public.admin_delete_medium('chi-mau')$$, 'visitor deletes a medium');
select test.yes((select accepting and notice is null and submissions_per_day = 10 and ai_budget_usd = 5
  from public.site_settings), 'visitor reads the settings, as the code had them before');
select test.refused('select updated_by from public.site_settings', 'visitor reads who changed the settings');
select test.refused('update public.site_settings set accepting = false', 'visitor stops new works');
select test.refused('select public.admin_save_settings(test.settings(), '
  || '(select updated_at from public.site_settings))',
  'visitor saves the settings');
reset role;

-- Sections (DB.11): a work's section must exist; a section with works cannot be deleted.
do $$ begin
  update public.artworks set theme = 'khong-co' where code = 'one001';
  raise exception 'FAIL: a work was put in a section that does not exist';
exception when foreign_key_violation then null;
end $$;
do $$ begin
  update public.artwork_edits set theme = 'khong-co' where artwork_id = '10000000-0000-0000-0000-000000000003';
  raise exception 'FAIL: an edit was put in a section that does not exist';
exception when foreign_key_violation then null;
end $$;
do $$ begin
  delete from public.themes where id = 'anime';
  raise exception 'FAIL: a section with works was deleted';
exception when foreign_key_violation then null;
end $$;
do $$ begin
  insert into public.themes (id, label, label_en, letter, palette) values ('lobby', 'Sảnh', 'Lobby', 'L', 'x');
  raise exception 'FAIL: a section took the 3D lobby''s id';
exception when check_violation then null;
end $$;
-- Mediums (P3.14): a work's medium must exist; one that works use cannot be deleted.
do $$ begin
  update public.artworks set medium = 'khac' where code = 'one001';
  raise exception 'FAIL: a work was given a medium that does not exist';
exception when foreign_key_violation then null;
end $$;
do $$ begin
  update public.artwork_edits set medium = 'khac' where artwork_id = '10000000-0000-0000-0000-000000000003';
  raise exception 'FAIL: an edit was given a medium that does not exist';
exception when foreign_key_violation then null;
end $$;
do $$ begin
  insert into public.mediums (id, label, label_en, ai_hint) values ('khac', 'Khác', 'Other', 'other');
  raise exception 'FAIL: a medium took the AI''s "none of these"';
exception when check_violation then null;
end $$;
update public.artworks set medium = 'chi-mau' where code = 'one001';
update public.artwork_edits set medium = 'chi-than' where artwork_id = '10000000-0000-0000-0000-000000000004';
do $$ begin
  delete from public.mediums where id = 'chi-mau';
  raise exception 'FAIL: a medium a work uses was deleted';
exception when foreign_key_violation then null;
end $$;
-- The old list of four is gone: a work may be in a new section.
insert into public.themes (id, label, label_en, letter, palette, position)
  values ('danh-nhan', 'Danh nhân', 'Famous people', 'D', 'co-dien', 5);
update public.artworks set theme = 'danh-nhan' where code = 'thr005';
select test.eq((select count(*) from public.artworks where theme = 'danh-nhan'), 1, 'a work moved to a new section');
update public.artworks set theme = 'anime' where code = 'thr005';
delete from public.themes where id = 'danh-nhan';

-- ─── student s1 ─────────────────────────────────────────────────────────────────────────────────────────
set role authenticated;
select set_config('test.uid', '00000000-0000-0000-0000-0000000000a1', false);

select test.eq((select count(*) from public.artworks), 1, 'a student sees only their own works');
select test.eq((select count(*) from public.artworks where code = 'two002'), 0,
  'student A cannot read student B''s work waiting for review');
select test.refused($$update public.artworks set title = 'x' where code = 'one001'$$,
  'a student edits their work in the table');
select test.refused($$update public.artworks set status = 'approved' where code = 'one001'$$,
  'a student approves their own work');
select test.refused($$delete from public.artworks where code = 'two002'$$, 'a student deletes another''s work');
select test.refused($$insert into public.artworks (code, owner_id, title, theme)
  values ('new001', '00000000-0000-0000-0000-0000000000a1', 'x', 'anime')$$, 'a student inserts a work directly');
select test.eq((select count(*) from public.artwork_edits), 0, 'a student reads another''s edits');
select test.refused($$insert into public.artwork_edits (artwork_id, title, theme)
  values ('10000000-0000-0000-0000-000000000001', 'x', 'anime')$$, 'a student writes an edit directly');
select test.refused($$update public.artwork_edits set status = 'pending'$$, 'a student changes an edit directly');
select test.refused('select * from public.admin_list_edits()', 'a student lists edits waiting for review');
select test.refused($$select public.review_artwork_edit('10000000-0000-0000-0000-000000000003',
  '2026-12-14 10:00:00+00', true)$$, 'a student accepts another''s edit');

select test.eq((select count(*) from public.profiles), 1, 'a student sees only their own profile');
select test.refused($$update public.profiles set role = 'admin' where id = auth.uid()$$,
  'a student makes themselves admin');
select test.refused($$update public.profiles set status = 'active' where id = auth.uid()$$,
  'a student confirms their own account');
select test.refused($$update public.profiles set display_name = 'Tên mới' where id = auth.uid()$$,
  'a student renames themselves without review');
select test.eq(test.changed($$update public.profiles set avatar = 'cat:blue' where id = auth.uid() returning 1$$), 1,
  'a student changes their own avatar');
select test.eq(test.changed($$update public.profiles set avatar = 'cat:blue'
  where id = '00000000-0000-0000-0000-0000000000a2' returning 1$$), 0, 'a student changes another''s avatar');
select test.refused($$insert into public.profiles (id, display_name, rules_version)
  values ('00000000-0000-0000-0000-0000000000a9', 'Giả mạo', 'v')$$, 'a student creates a profile for someone else');

select test.eq((select count(*) from public.audit_log), 0, 'a student reads the audit log');
select test.eq((select count(*) from public.reports), 0, 'a student reads reports');
select test.eq((select count(*) from public.artwork_checks), 0, 'a student reads AI checks');
select test.eq((select count(*) from public.artwork_views), 0, 'a student reads view counts');
select test.eq((select count(*) from storage.objects), 0, 'a student lists stored originals');
select test.refused($$insert into storage.objects (bucket_id, name) values ('artworks', 'one001/v1/display.webp')$$,
  'a student publishes a picture');

select test.yes(not public.is_admin(), 'a student is not an admin');
select test.refused($$select public.review_artwork('10000000-0000-0000-0000-000000000001', 'approve')$$,
  'a student approves their own work');
select test.refused($$select public.admin_set_artwork_status('10000000-0000-0000-0000-000000000003', 'hidden', 'x')$$,
  'a student hides a work');
select test.refused($$select public.admin_edit_artwork('10000000-0000-0000-0000-000000000003', 'x', 'game', null,
  null, null)$$, 'a student edits another''s work');
select test.refused($$select public.admin_save_artwork_check('10000000-0000-0000-0000-000000000001', 'p', 'ok',
  false, null, null, 'gemini', 0)$$, 'a student saves an AI check');
select test.refused('select * from public.admin_list_accounts()', 'a student lists accounts');
select test.refused($$select public.admin_set_account_status('00000000-0000-0000-0000-0000000000a3', 'active')$$,
  'a student confirms another account');
select test.refused($$select public.admin_rename_account('00000000-0000-0000-0000-0000000000a2', 'Tên khác')$$,
  'a student renames another account');
select test.refused($$select public.admin_review_profile('00000000-0000-0000-0000-0000000000a1', true)$$,
  'a student approves their own name change');
select test.refused($$select public.set_role('00000000-0000-0000-0000-0000000000a1', 'admin')$$,
  'a student gives themselves a role');
select test.refused($$select * from public.admin_account_for_deletion('00000000-0000-0000-0000-0000000000a2')$$,
  'a student prepares to delete an account');
select test.refused('select public.admin_stats()', 'a student reads the statistics');
select test.refused($$select public.admin_save_tour('main', 'x', null, null, null, '[{"code":"two003"}]')$$,
  'a student changes the tour');
select test.refused($$select public.admin_save_narration('two003', 'x', null, null)$$,
  'a student changes a narration');
select test.refused($$select public.admin_resolve_reports('two003')$$, 'a student closes reports');
select test.refused(format('select public.admin_save_themes(%L, %s)', test.section_rows(), test.sections_base()),
  'a student changes the sections');
select test.refused($$select public.admin_move_theme_works('game', 'anime')$$, 'a student moves a section''s works');
select test.refused($$select public.admin_delete_theme('chan-dung')$$, 'a student deletes a section');
select test.refused(format('select public.admin_save_theme(%L, %L, %L, null, null, null, %L, %L, true, null, null, %s)',
  'anime', 'Anime', 'Anime', 'A', 'pastel', test.sections_base()), 'a student changes a section');
select test.refused($$select public.admin_move_works(array['two003'], 'anime')$$, 'a student moves a work');
select test.refused($$select public.admin_save_palette('tim', 'Tím', '{}', null)$$, 'a student makes a palette');
select test.refused($$select public.admin_delete_palette('pastel')$$, 'a student deletes a palette');

-- Asking to take down a work is the owner's alone.
do $$
begin
  perform public.request_artwork_removal('two003');
  raise exception 'FAIL: a student asked to take down another''s work';
exception when no_data_found then
  null;
end $$;
reset role;

-- ─── student s2, who has edits waiting ───────────────────────────────────────────────────────────────────
set role authenticated;
select set_config('test.uid', '00000000-0000-0000-0000-0000000000a2', false);
select test.eq((select count(*) from public.artwork_edits), 2, 'a student reads their own edits');
select test.refused($$select public.review_artwork_edit('10000000-0000-0000-0000-000000000003',
  '2026-12-14 10:00:00+00', true)$$, 'a student accepts their own edit');
select test.refused('select public.admin_save_mediums(test.medium_rows(), '
  || '(select max(updated_at) from public.mediums))',
  'a student saves the mediums');
select test.refused('select public.admin_save_settings(test.settings(), '
  || '(select updated_at from public.site_settings))',
  'a student saves the settings');
-- Accepting new rules (P2.2) goes through accept_rules(), on their own profile only.
select test.refused($$update public.profiles set rules_version = '2099-01-01'
  where id = '00000000-0000-0000-0000-0000000000a2'$$, 'a student writes their rules version');
select test.fails($$select public.accept_rules('anything')$$, '22023', 'a student accepts a made-up version');
select test.fails($$select public.accept_rules(null)$$, '22023', 'a student accepts no version');
select public.accept_rules('2026-12-20-test');
select public.accept_rules('2026-12-20-test');
reset role;
select test.yes((select rules_version = '2026-12-20-test' and rules_accepted_at > now() - interval '1 minute'
  from public.profiles where id = '00000000-0000-0000-0000-0000000000a2'), 'a student accepts the new rules');
select test.eq((select count(*) from public.profiles where rules_version = '2026-12-20-test'), 1,
  'accepting changes only their own profile');
select test.eq((select count(*) from public.audit_log where action = 'accept_rules'
  and actor_id = '00000000-0000-0000-0000-0000000000a2' and account_id = actor_id and note = '2026-12-20-test'), 1,
  'accepting is logged once, with the version, and not again for the version already held');

-- A pending account accepts too; someone past sign-in but not the welcome step has nothing to accept; a visitor
-- may not call it.
set role authenticated;
select set_config('test.uid', '00000000-0000-0000-0000-0000000000a3', false);
select public.accept_rules('2026-12-20-test');
select set_config('test.uid', '00000000-0000-0000-0000-00000000ffff', false);
select test.fails($$select public.accept_rules('2026-12-20-test')$$, 'P0002', 'accepting before the welcome step');
reset role;
set role anon;
select set_config('test.uid', '', false);
select test.refused($$select public.accept_rules('2026-12-20-test')$$, 'a visitor accepts the rules');
reset role;
select test.eq((select count(*) from public.profiles where rules_version = '2026-12-20-test'), 2,
  'a pending account accepts the new rules');
-- Leave the log as the tests below expect it.
delete from public.audit_log where action = 'accept_rules';

-- ─── accounts that are not (or no longer) allowed in the admin area ─────────────────────────────────────
set role authenticated;
select set_config('test.uid', '00000000-0000-0000-0000-0000000000a3', false);
select test.eq((select count(*) from public.artworks), 1, 'an unconfirmed student sees only their own work');

select set_config('test.uid', '00000000-0000-0000-0000-0000000000a4', false);
select test.yes(not public.is_admin(), 'a locked admin is not an admin');
select test.eq((select count(*) from public.artworks), 0, 'a locked admin reads no works');
select test.refused($$select public.review_artwork('10000000-0000-0000-0000-000000000002', 'approve')$$,
  'a locked admin approves a work');
reset role;

-- ─── the teacher (admin) ────────────────────────────────────────────────────────────────────────────────
set role authenticated;
select set_config('test.uid', '00000000-0000-0000-0000-0000000000aa', false);

select test.yes(public.is_admin(), 'a confirmed admin is an admin');
select test.eq((select count(*) from public.artworks), 5, 'an admin reads every work, waiting ones included');
select test.eq((select count(*) from public.profiles), 6, 'an admin reads every profile');
select test.eq((select count(*) from public.audit_log), 1, 'an admin reads the audit log');
select test.eq((select count(*) from public.reports), 1, 'an admin reads reports');
select test.eq((select count(*) from storage.objects where bucket_id = 'originals'), 1, 'an admin reads originals');
select test.refused($$update public.artworks set title = 'x' where code = 'two002'$$,
  'an admin edits the table directly instead of through the functions');
select test.refused($$select public.set_role('00000000-0000-0000-0000-0000000000a1', 'admin')$$,
  'an admin (not the super admin) makes someone admin');
select test.refused($$select public.admin_set_account_status('00000000-0000-0000-0000-0000000000a5', 'locked', 'x')$$,
  'an admin locks the super admin');
select test.eq((select count(*) from public.admin_list_accounts()), 6, 'an admin lists accounts');
select public.admin_set_account_status('00000000-0000-0000-0000-0000000000a3', 'active');
select test.eq((select count(*) from public.profiles where status = 'pending'), 0, 'an admin confirms an account');

-- Edits of works on show (P2.11), each named by its submitted_at.
select test.eq((select count(*) from public.artwork_edits), 2, 'an admin reads edits waiting for review');
select test.eq((select count(*) from public.admin_list_edits()), 1, 'an admin lists edits of works still on show');
select test.yes((select code = 'two003' and title = 'Của Hai, bản sửa' and current_title = 'Của Hai, đã duyệt'
  and artist_code = 'stud02' from public.admin_list_edits()), 'an edit is listed beside the version on show');
select public.admin_save_artwork_check('10000000-0000-0000-0000-000000000003', 'a2/3/original-aaaaaaaaaaaa.jpg', 'ok',
  true, 'Ảnh mới khác hẳn', null, 'gemini', 0);
select test.yes((select needs_review and original_path = 'a2/3/original-aaaaaaaaaaaa.jpg' from public.artwork_checks
  where artwork_id = '10000000-0000-0000-0000-000000000003'), 'an admin keeps the AI''s look at an edit''s new picture');
do $$
begin
  perform public.admin_save_artwork_check('10000000-0000-0000-0000-000000000003', 'a2/3/original.jpg', 'ok', false,
    null, null, 'gemini', 0);
  raise exception 'FAIL: an admin saved a check for a work on show''s own picture';
exception when no_data_found then null;
end $$;
do $$
begin
  perform public.admin_save_artwork_check('10000000-0000-0000-0000-000000000004', 'a2/4/original.jpg', 'ok', false,
    null, null, 'gemini', 0);
  raise exception 'FAIL: an admin saved a check for an edit without a new picture';
exception when no_data_found then null;
end $$;
do $$
begin
  perform public.review_artwork_edit('10000000-0000-0000-0000-000000000003', '2026-12-14 09:00:00+00', false, 'x');
  raise exception 'FAIL: an admin decided an edit the student had replaced';
exception when no_data_found then null;
end $$;
do $$
begin
  perform public.review_artwork_edit('10000000-0000-0000-0000-000000000004', '2026-12-14 10:00:00+00', true);
  raise exception 'FAIL: an admin accepted an edit of a hidden work';
exception when no_data_found then null;
end $$;
do $$
begin
  perform public.review_artwork_edit('10000000-0000-0000-0000-000000000003', '2026-12-14 10:00:00+00', false, ' ');
  raise exception 'FAIL: an admin refused an edit without a note';
exception when invalid_parameter_value then null;
end $$;
do $$
begin
  perform public.review_artwork_edit('10000000-0000-0000-0000-000000000003', '2026-12-14 10:00:00+00', true);
  raise exception 'FAIL: an admin accepted a new picture without its public pictures';
exception when invalid_parameter_value then null;
end $$;

select public.review_artwork_edit('10000000-0000-0000-0000-000000000003', '2026-12-14 10:00:00+00', false,
  'Ảnh mới bị mờ');
select test.yes((select status = 'rejected' and review_note = 'Ảnh mới bị mờ' and original_path is null
  from public.artwork_edits where artwork_id = '10000000-0000-0000-0000-000000000003'),
  'refusing an edit keeps it, with the note, without its picture');
select test.yes((select title = 'Của Hai, đã duyệt' from public.artworks where code = 'two003'),
  'refusing an edit leaves the work on show as it was');
select test.eq((select count(*) from public.audit_log where action = 'reject_edit'), 1,
  'refusing an edit is in the audit log');
do $$
begin
  perform public.review_artwork_edit('10000000-0000-0000-0000-000000000003', '2026-12-14 10:00:00+00', true);
  raise exception 'FAIL: an admin accepted an edit already refused';
exception when no_data_found then null;
end $$;
reset role;

-- The student sends the edit again (the server writes it with the secret key), and the admin accepts it.
update public.artwork_edits set status = 'pending', review_note = null,
  original_path = 'a2/3/original-bbbbbbbbbbbb.jpg', image_width = 900, image_height = 700,
  submitted_at = '2026-12-14 11:00:00+00'
where artwork_id = '10000000-0000-0000-0000-000000000003';
set role authenticated;
select set_config('test.uid', '00000000-0000-0000-0000-0000000000aa', false);
select test.yes(public.review_artwork_edit('10000000-0000-0000-0000-000000000003', '2026-12-14 11:00:00+00', true,
  null, 2, 'two003/v2/display.webp', 'two003/v2/texture.webp', 'two003/v2/share.jpg') = 'two003',
  'an admin accepts an edit');
select test.yes((select title = 'Của Hai, bản sửa' and theme = 'manga'
  and original_path = 'a2/3/original-bbbbbbbbbbbb.jpg' and image_width = 900 and image_version = 2 and display_path = 'two003/v2/display.webp' and status = 'approved'
  from public.artworks where code = 'two003'), 'accepting an edit puts it and its picture on show');
select test.eq((select count(*) from public.artwork_edits where artwork_id = '10000000-0000-0000-0000-000000000003'), 0,
  'an accepted edit is gone');
select test.eq((select process_steps from public.artworks where code = 'two003'), 0,
  'a new picture leaves out the drawing-process photos aligned onto the old one');
select test.eq((select count(*) from public.audit_log where action = 'approve_edit'), 1,
  'accepting an edit is in the audit log');

-- Sections (DB.11): one save renames a section, swaps two letters, adds a section and puts it first.
select public.admin_save_themes(
  jsonb_build_array(jsonb_build_object('id', 'danh-nhan', 'label', ' Danh nhân ', 'label_en', 'Famous people',
    'letter', 'D', 'palette', 'co-dien', 'accepting', true, 'new', true))
  || jsonb_set(jsonb_set(jsonb_set(test.section_rows(), '{0,label}', '"Anime Nhật"'),
    '{1,letter}', '"G"'), '{2,letter}', '"M"'),
  (select max(updated_at) from public.themes));
select test.yes((select string_agg(id || ':' || letter || ':' || position, ' ' order by position) from public.themes)
  = 'danh-nhan:D:1 anime:A:2 manga:G:3 game:M:4 chan-dung:C:5', 'an admin adds, reorders and swaps letters');
select test.yes((select label = 'Danh nhân' from public.themes where id = 'danh-nhan'), 'a saved name is trimmed');
reset role;
select test.yes((select updated_by = '00000000-0000-0000-0000-0000000000aa' from public.themes where id = 'danh-nhan'),
  'who saved a section is kept');
set role authenticated;
select test.yes((select note = 'anime,chan-dung,danh-nhan,game,manga' from public.audit_log
  where action = 'save_themes'), 'saving the sections is in the audit log, with the sections it changed');
select test.fails(format('select public.admin_save_themes(%L, %L)', test.section_rows(), '2026-01-01 00:00:00+00'),
  '40001', 'saving on top of an old list');
select test.fails(format('select public.admin_save_themes(%L, %s)', test.section_rows() - 0, test.sections_base()),
  '40001', 'saving a list without a section someone added meanwhile');
select test.fails(format('select public.admin_save_themes(%L, %s)',
  jsonb_set(test.section_rows(), '{0,new}', 'true'), test.sections_base()),
  '40001', 'adding a section that someone added meanwhile');
select test.fails(format('select public.admin_save_themes(%L, %s)',
  (select jsonb_agg(jsonb_set(r, '{accepting}', 'false')) from jsonb_array_elements(test.section_rows()) r),
  test.sections_base()), '22023', 'closing every section to new works');
select test.fails(format('select public.admin_save_themes(%L, %s)',
  jsonb_set(test.section_rows(), '{1,letter}', '"D"'), test.sections_base()), '22023', 'two sections, one letter');
select test.fails(format('select public.admin_save_themes(%L, %s)',
  jsonb_set(test.section_rows(), '{1,palette}', '"Không hợp lệ"'), test.sections_base()),
  '23514', 'a palette name the table refuses');
select test.eq((select count(*) from public.audit_log where action = 'save_themes'), 1,
  'a refused save writes nothing');

-- Moving a section's works, edits waiting included, then back.
select count(*) as game_works from public.artworks where theme = 'game' \gset
select test.yes(:game_works > 0, 'the section to move has works');
select test.eq(public.admin_move_theme_works('game', 'danh-nhan'), :game_works, 'an admin moves a section''s works');
select test.eq((select count(*) from public.artworks where theme = 'game')
  + (select count(*) from public.artwork_edits where theme = 'game'), 0, 'nothing is left in the old section');
select test.yes((select note = format('game -> danh-nhan (%s)', :game_works) from public.audit_log
  where action = 'move_theme_works'),
  'moving works is in the audit log');
select test.fails($$select public.admin_move_theme_works('game', 'khong-co')$$, 'P0002',
  'moving works to a section that does not exist');
select public.admin_move_theme_works('danh-nhan', 'game');

-- Deleting: only an empty section, never the last one taking new works.
select test.fails($$select public.admin_delete_theme('game')$$, '23503', 'deleting a section with works');
select test.fails($$select public.admin_delete_theme('khong-co')$$, 'P0002', 'deleting a section that does not exist');
select public.admin_delete_theme('danh-nhan');
select test.eq((select count(*) from public.themes), 4, 'an admin deletes an empty section');
select test.yes((select note = 'danh-nhan' from public.audit_log where action = 'delete_theme'),
  'deleting a section is in the audit log');
select public.admin_save_themes(
  (select jsonb_agg(jsonb_set(r, '{accepting}', to_jsonb(r ->> 'id' = 'chan-dung')))
    from jsonb_array_elements(test.section_rows()) r),
  (select max(updated_at) from public.themes));
select test.fails($$select public.admin_delete_theme('chan-dung')$$, 'P0001',
  'deleting the only section taking new works');

-- Back as schema.sql made them, for the tests after this file (rerun.sql).
select public.admin_save_themes(
  (select jsonb_agg(jsonb_set(jsonb_set(jsonb_set(r, '{accepting}', 'true'), '{letter}',
    to_jsonb(case r ->> 'id' when 'manga' then 'M' when 'game' then 'G' else r ->> 'letter' end)), '{label}',
    to_jsonb(case r ->> 'id' when 'anime' then 'Anime' else r ->> 'label' end))
    order by case r ->> 'id' when 'anime' then 1 when 'manga' then 2 when 'game' then 3 else 4 end)
    from jsonb_array_elements(test.section_rows()) r),
  (select max(updated_at) from public.themes));
select test.yes((select string_agg(id || ':' || letter || ':' || accepting, ' ' order by position) from public.themes)
  = 'anime:A:true manga:M:true game:G:true chan-dung:C:true', 'the sections are as they started');

-- DB.12: palettes admins make.
select public.admin_save_palette('tim-mong', ' Tím mộng ', jsonb_build_object('wall', '#efe6f7', 'accent', '#6b3fa0',
  'floor', '#8d7a6a', 'floor_line', '#76655a', 'ceiling', '#f8f3fc', 'skirting', '#d8cbe6', 'light', '#fff0d6',
  'laylight', '#fbf7ff', 'background', '#1f1a28', 'banner_text', '#ffffff', 'banner_sub', '#e3d4f5'), null);
select test.yes((select label = 'Tím mộng' and not builtin and position = 11
  from public.palettes where id = 'tim-mong'),
  'an admin makes a palette, after the built-in ones');
select test.yes((select note = 'tim-mong' from public.audit_log where action = 'save_palette'),
  'making a palette is in the audit log');
select test.fails($$select public.admin_save_palette('tim-mong', 'x', '{"wall": "#000000"}', null)$$, '22023',
  'a palette without all its colours');
select test.fails(format('select public.admin_save_palette(%L, %L, %L, null)', 'tim-2', 'x',
  (select jsonb_build_object('wall', 'red') || (jsonb_build_object('accent', '#000000', 'floor', '#000000',
    'floor_line', '#000000', 'ceiling', '#000000', 'skirting', '#000000', 'light', '#000000', 'laylight', '#000000',
    'background', '#000000', 'banner_text', '#000000', 'banner_sub', '#000000')))),
  '22023', 'a colour that is not #rrggbb');
select test.fails(format('select public.admin_save_palette(%L, %L, %L, null)', 'tim-mong', 'Tím',
  test.palette_colours('tim-mong')), '40001', 'making a palette someone already made');
select test.fails(format('select public.admin_save_palette(%L, %L, %L, %L)', 'tim-mong', 'Tím',
  test.palette_colours('tim-mong'), '2026-01-01 00:00:00+00'), '40001', 'saving an old palette');
select test.fails(format('select public.admin_save_palette(%L, %L, %L, %L)', 'pastel', 'Pastel',
  test.palette_colours('pastel'), (select updated_at from public.palettes where id = 'pastel')),
  'P0001', 'repainting a built-in palette');
select test.fails($$select public.admin_delete_palette('pastel')$$, 'P0001', 'deleting a built-in palette');

-- One section saved from its own page: its introduction, a custom palette, a work of it on show as its picture.
-- (two003 is in Manga since its student's edit was accepted, above.)
select set_config('test.manga', (select description from public.themes where id = 'manga'), false);
select public.admin_save_theme('manga', 'Manga', 'Manga', current_setting('test.manga'), ' Thế giới truyện. ',
  'Comic worlds.', 'M', 'tim-mong', true, 'two003', null, (select updated_at from public.themes where id = 'manga'));
select test.yes((select intro = 'Thế giới truyện.' and palette = 'tim-mong' and cover_code = 'two003'
  from public.themes where id = 'manga'), 'an admin saves a section''s introduction, palette and picture');
select test.yes((select note = 'manga' from public.audit_log where action = 'save_theme'),
  'saving a section is in the audit log');
select test.fails($$select public.admin_delete_palette('tim-mong')$$, '23503', 'deleting a palette a section uses');
select test.fails(format('select public.admin_save_theme(%L, %L, %L, null, null, null, %L, %L, true, null, null, %L)',
  'manga', 'Manga', 'Manga', 'M', 'pastel', '2026-01-01 00:00:00+00'), '40001',
  'saving a section on top of an old one');
select test.fails(format('select public.admin_save_theme(%L, %L, %L, null, null, null, %L, %L, true, %L, null, %L)',
  'game', 'Game', 'Games', 'G', 'game-toi', 'two004', (select updated_at from public.themes where id = 'game')),
  '22023', 'a hidden work as the section''s picture');
select test.fails(format('select public.admin_save_theme(%L, %L, %L, null, null, null, %L, %L, true, %L, null, %L)',
  'anime', 'Anime', 'Anime', 'A', 'pastel', 'two003', (select updated_at from public.themes where id = 'anime')),
  '22023', 'another section''s work as the section''s picture');
select test.fails(format('select public.admin_save_theme(%L, %L, %L, null, null, null, %L, %L, true, null, %L, %L)',
  'manga', 'Manga', 'Manga', 'M', 'pastel', 'manga/khong-co.webp',
  (select updated_at from public.themes where id = 'manga')), 'P0002', 'a picture that was not uploaded');
select test.fails(format('select public.admin_save_theme(%L, %L, %L, null, null, null, %L, %L, true, null, null, %L)',
  'manga', 'Manga', 'Manga', 'M', 'khong-co', (select updated_at from public.themes where id = 'manga')),
  '23503', 'a palette that does not exist');
-- An uploaded picture replaces the work; the work back gives the file to delete.
insert into storage.objects (bucket_id, name) values ('sections', 'manga/anh-bia.webp');
select public.admin_save_theme('manga', 'Manga', 'Manga', current_setting('test.manga'), null, null, 'M', 'tim-mong',
  true, null, 'manga/anh-bia.webp', (select updated_at from public.themes where id = 'manga'));
select test.yes((select cover_path = 'manga/anh-bia.webp' and cover_code is null and intro is null
  from public.themes where id = 'manga'), 'an uploaded picture for a section');
select test.yes((select public.admin_save_theme('manga', 'Manga', 'Manga', current_setting('test.manga'), null, null,
  'M', 'tim-mong', true, 'two003', null, (select updated_at from public.themes where id = 'manga'))
  ->> 'replaced_picture'
  = 'manga/anh-bia.webp'), 'the uploaded picture it no longer uses is given back to delete');

-- Moving one work: its line in the audit log, and it is no longer its old section's picture.
select test.eq(public.admin_move_works(array['two003', 'khong01'], 'anime'), 1, 'an admin moves one work');
select test.yes((select theme = 'anime' from public.artworks where code = 'two003'), 'the work is in its new section');
select test.yes((select note = 'manga -> anime' and artwork_id = '10000000-0000-0000-0000-000000000003'
  from public.audit_log where action = 'move_work'), 'moving a work is in the audit log, by work');
select test.yes((select cover_code is null from public.themes where id = 'manga'),
  'a moved work is no longer a picture');
select test.eq(public.admin_move_works(array['two003'], 'anime'), 0, 'a work already there is not moved again');
select test.fails($$select public.admin_move_works(array[]::text[], 'anime')$$, '22023', 'moving no work');
select test.fails($$select public.admin_move_works(array['two003'], 'khong-co')$$, 'P0002',
  'moving a work to a section that does not exist');
select public.admin_move_works(array['two003'], 'manga');
-- A waiting edit goes along when it left the section alone, and keeps the one the student asked for (P1.24).
reset role;
insert into public.artwork_edits (artwork_id, status, submitted_at, title, theme) values
  ('10000000-0000-0000-0000-000000000003', 'pending', now(), 'Sửa tên', 'manga')
  on conflict (artwork_id) do update set status = 'pending', theme = 'manga';
set role authenticated;
select public.admin_move_works(array['two003'], 'anime');
select test.yes((select theme = 'anime' from public.artwork_edits
  where artwork_id = '10000000-0000-0000-0000-000000000003'), 'a waiting edit follows its work');
reset role;
update public.artwork_edits set theme = 'game' where artwork_id = '10000000-0000-0000-0000-000000000003';
set role authenticated;
select public.admin_move_works(array['two003'], 'manga');
select public.admin_move_works(array['two003'], 'manga');
select test.yes((select theme = 'game' from public.artwork_edits
  where artwork_id = '10000000-0000-0000-0000-000000000003'), 'a waiting edit keeps the section the student asked for');
reset role;
delete from public.artwork_edits where artwork_id = '10000000-0000-0000-0000-000000000003';
set role authenticated;

-- Deleting a section gives back its uploaded picture, for the server to delete.
select public.admin_save_themes(test.section_rows() || jsonb_build_array(jsonb_build_object('id', 'tam', 'label', 'Tạm',
  'label_en', 'Temp', 'letter', 'T', 'palette', 'co-dien', 'accepting', true, 'new', true)),
  (select max(updated_at) from public.themes));
insert into storage.objects (bucket_id, name) values ('sections', 'tam/anh.webp');
select public.admin_save_theme('tam', 'Tạm', 'Temp', null, null, null, 'T', 'co-dien', true, null, 'tam/anh.webp',
  (select updated_at from public.themes where id = 'tam'));
select test.yes(public.admin_delete_theme('tam') = 'tam/anh.webp', 'deleting a section gives back its picture');

-- Back to the built-in palette, the custom one deleted.
select public.admin_save_theme('manga', 'Manga', 'Manga', current_setting('test.manga'), null, null, 'M',
  'trang-den', true, null, null, (select updated_at from public.themes where id = 'manga'));
select public.admin_delete_palette('tim-mong');
select test.eq((select count(*) from public.palettes), 10, 'an admin deletes a palette no section uses');
reset role;
set role anon;
select set_config('test.uid', '', false);
select test.yes((select title = 'Của Hai, bản sửa' from public.list_public_artworks() where code = 'two003'),
  'visitors see the accepted edit');
reset role;

set role authenticated;
select set_config('test.uid', '00000000-0000-0000-0000-0000000000aa', false);
-- P3.14: the mediums, from /admin/mediums. One save renames one, closes one and adds one, first.
select set_config('test.mediums', test.medium_rows()::text, false);
select public.admin_save_mediums(
  jsonb_build_array(jsonb_build_object('id', 'mau-sap', 'label', ' Màu sáp ', 'label_en', 'Crayons',
    'ai_hint', 'wax crayons', 'looking', '  ', 'looking_en', null, 'accepting', true, 'new', true))
  || (select jsonb_agg(case r ->> 'id'
      when 'chi-than' then jsonb_set(r, '{label}', '"Chì than, chì đen"')
      when 'mau-nuoc' then jsonb_set(r, '{accepting}', 'false')
      else r end order by o)
    from jsonb_array_elements(test.medium_rows()) with ordinality e(r, o)),
  (select max(updated_at) from public.mediums));
select test.yes((select string_agg(id || ':' || position || ':' || accepting, ' ' order by position)
  from public.mediums) = 'mau-sap:1:true but-bi-xanh:2:true but-bi-mau:3:true chi-mau:4:true chi-than:5:true '
  'mau-nuoc:6:false', 'an admin adds a medium first and closes one');
select test.yes((select label = 'Màu sáp' and looking is null and looking_en is null
  from public.mediums where id = 'mau-sap'), 'a new medium''s names are trimmed, an empty text is none');
select test.yes((select label = 'Chì than, chì đen' from public.mediums where id = 'chi-than'),
  'an admin renames a medium');
select test.yes((select note = 'but-bi-mau,but-bi-xanh,chi-mau,chi-than,mau-nuoc,mau-sap'
  from public.audit_log where action = 'save_mediums'), 'saving the mediums is in the audit log, by medium');
select test.fails(format('select public.admin_save_mediums(%L, %L)', test.medium_rows(),
  '2026-01-01 00:00:00+00'), '40001', 'saving the mediums on top of an old list');
select test.fails(format('select public.admin_save_mediums(%L, %L)', test.medium_rows() - 0,
  (select max(updated_at) from public.mediums)), '40001', 'saving the mediums without one that exists');
select test.fails(format('select public.admin_save_mediums(%L, %L)',
  jsonb_set(test.medium_rows(), '{0,new}', 'true'), (select max(updated_at) from public.mediums)), '40001',
  'adding a medium someone already added');
select test.fails(format('select public.admin_save_mediums(%L, %L)',
  test.medium_rows() || (test.medium_rows() -> 0), (select max(updated_at) from public.mediums)), '22023',
  'one medium twice');
select test.fails(format('select public.admin_save_mediums(%L, %L)', jsonb_set(test.medium_rows(), '{0,accepting}',
  '"yes"'), (select max(updated_at) from public.mediums)), '22023', 'a medium that is not shaped so');
select test.fails(format('select public.admin_save_mediums(%L, %L)', jsonb_set(test.medium_rows(), '{0,label}',
  to_jsonb(repeat('x', 41))), (select max(updated_at) from public.mediums)), '23514', 'a medium''s name too long');
select test.fails($$select public.admin_delete_medium('chi-mau')$$, '23503', 'deleting a medium a work uses');
select test.fails($$select public.admin_delete_medium('chi-than')$$, '23503',
  'deleting a medium an edit (of a hidden work) uses');
select test.fails($$select public.admin_delete_medium('khong-co')$$, 'P0002',
  'deleting a medium that does not exist');
select public.admin_delete_medium('mau-sap');
select test.yes((select note = 'mau-sap' from public.audit_log where action = 'delete_medium'),
  'deleting a medium is in the audit log');
-- Back as schema.sql made them, for the tests after this file (rerun.sql).
select public.admin_save_mediums(current_setting('test.mediums')::jsonb,
  (select max(updated_at) from public.mediums));
select test.yes((select string_agg(id || ':' || label || ':' || accepting, ' ' order by position)
  from public.mediums) = 'but-bi-xanh:Bút bi xanh:true but-bi-mau:Bút bi màu:true chi-mau:Chì màu:true '
  'chi-than:Chì than:true mau-nuoc:Màu nước:true', 'the mediums are as they started');

-- P3.14: the site's settings, from /admin/settings.
select set_config('test.settings_at', (select updated_at from public.site_settings)::text, false);
select public.admin_save_settings(test.settings() || '{"accepting": false, "notice": " Nghỉ Tết. ",
  "submissions_per_day": 3}', current_setting('test.settings_at')::timestamptz);
select test.yes((select not accepting and notice = 'Nghỉ Tết.' and notice_en is null and submissions_per_day = 3
  and ai_budget_usd = 5 from public.site_settings), 'an admin stops new works, with a notice and a lower limit');
select test.yes((select note = 'accepting,notice,submissions_per_day' from public.audit_log
  where action = 'save_settings'), 'saving the settings is in the audit log, by setting');
select test.yes(public.admin_save_settings(test.settings(), (select updated_at from public.site_settings))
  = (select updated_at from public.site_settings), 'saving the settings unchanged changes nothing');
select test.eq((select count(*) from public.audit_log where action = 'save_settings'), 1,
  'saving the settings unchanged writes no log line');
select test.fails(format('select public.admin_save_settings(%L, %L)', test.settings(),
  current_setting('test.settings_at')), '40001', 'saving the settings on top of old ones');
select test.fails(format('select public.admin_save_settings(%L, %L)', test.settings() - 'notice_en',
  (select updated_at from public.site_settings)), '22023', 'settings without one of them');
select test.fails(format('select public.admin_save_settings(%L, %L)',
  test.settings() || '{"submissions_per_day": 2.5}',
  (select updated_at from public.site_settings)), '22023', 'a limit that is not a whole number');
select test.fails(format('select public.admin_save_settings(%L, %L)',
  test.settings() || '{"submissions_per_day": "4"}',
  (select updated_at from public.site_settings)), '22023', 'a limit that is not a number');
select test.fails(format('select public.admin_save_settings(%L, %L)', test.settings() || '{"submissions_per_day": 0}',
  (select updated_at from public.site_settings)), '23514', 'a limit of no works a day');
select test.fails(format('select public.admin_save_settings(%L, %L)', test.settings() || '{"ai_budget_usd": 1000}',
  (select updated_at from public.site_settings)), '23514', 'an AI budget out of range');
select test.fails(format('select public.admin_save_settings(%L, %L)', test.settings()
  || jsonb_build_object('notice', repeat('x', 301)), (select updated_at from public.site_settings)), '23514',
  'a notice too long');
select public.admin_save_settings(test.settings() || '{"accepting": true, "notice": "", "submissions_per_day": 10}',
  (select updated_at from public.site_settings));
select test.yes((select accepting and notice is null and submissions_per_day = 10 from public.site_settings),
  'an admin opens new works again; an empty notice is none');
reset role;

-- ─── the super admin ────────────────────────────────────────────────────────────────────────────────────
set role authenticated;
select set_config('test.uid', '00000000-0000-0000-0000-0000000000a5', false);
select public.set_role('00000000-0000-0000-0000-0000000000a1', 'admin');
select test.yes((select role = 'admin' from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'),
  'the super admin makes someone admin');
reset role;

-- ─── a teacher asking for admin rights at the welcome step (P3.12) ──────────────────────────────────────
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000b1', 'teacher-new@example.com'),
  ('00000000-0000-0000-0000-0000000000b2', 'teacher-other@example.com');
set role authenticated;
select set_config('test.uid', '00000000-0000-0000-0000-0000000000b1', false);
insert into public.profiles (id, display_name, rules_version, wants_admin)
  values ('00000000-0000-0000-0000-0000000000b1', 'Cô Mới', 'v', true);
select test.yes((select status = 'pending' and role = 'student' and wants_admin from public.profiles
  where id = '00000000-0000-0000-0000-0000000000b1'), 'asking for admin rights grants nothing yet');
select test.yes(not public.is_admin(), 'a teacher waiting for admin rights is not an admin');
select test.refused($$update public.profiles set wants_admin = false where id = '00000000-0000-0000-0000-0000000000b1'$$,
  'a person changes their own admin request');
select set_config('test.uid', '00000000-0000-0000-0000-0000000000b2', false);
select test.refused($$insert into public.profiles (id, display_name, rules_version, role)
  values ('00000000-0000-0000-0000-0000000000b2', 'Thầy Khác', 'v', 'admin')$$, 'a new account makes itself admin');
insert into public.profiles (id, display_name, rules_version, wants_admin)
  values ('00000000-0000-0000-0000-0000000000b2', 'Thầy Khác', 'v', true);

select set_config('test.uid', '00000000-0000-0000-0000-0000000000aa', false);
select test.yes((select wants_admin from public.admin_list_accounts() where id = '00000000-0000-0000-0000-0000000000b1'),
  'an admin sees who asks for admin rights');
select test.eq((public.admin_stats() -> 'waiting' -> 'admin_requests' ->> 'count')::int, 2, 'the statistics count admin requests');
select test.refused($$select public.set_role('00000000-0000-0000-0000-0000000000b1', 'admin')$$,
  'an admin (not the super admin) answers an admin request');

select set_config('test.uid', '00000000-0000-0000-0000-0000000000a5', false);
select public.set_role('00000000-0000-0000-0000-0000000000b1', 'admin');
select test.yes((select role = 'admin' and status = 'active' and not wants_admin from public.profiles
  where id = '00000000-0000-0000-0000-0000000000b1'), 'granting an admin request confirms the account in one step');
select public.set_role('00000000-0000-0000-0000-0000000000b2', 'student');
select test.yes((select role = 'student' and status = 'pending' and not wants_admin from public.profiles
  where id = '00000000-0000-0000-0000-0000000000b2'), 'turning an admin request down leaves a new student account');
do $$
begin
  perform public.set_role('00000000-0000-0000-0000-0000000000b2', 'admin');
  raise exception 'FAIL: the super admin made an unconfirmed account admin without a request';
exception when no_data_found then null;
end $$;
select test.eq((select count(*) from public.audit_log where action = 'set_role'), 3, 'role changes are in the audit log');
reset role;

-- ─── similar works (P4.8) ───────────────────────────────────────────────────────────────────────────────
-- Works of their own, rolled back afterwards: e1 to e3 on show, nearest to e1 in that order; e4 hidden; e5 on show
-- but by a locked account; e6 on show with another model's embedding.
reset role;
begin;
create function test.vec(a real, b real) returns extensions.vector language sql as $$
  select (array[a, b] || array_fill(0::real, array[766]))::extensions.vector
$$;
insert into public.artworks (code, owner_id, title, theme, status, display_path) values
  ('emb001', null, 'E1', 'anime', 'approved', 'emb001/v1/display.webp'),
  ('emb002', null, 'E2', 'anime', 'approved', 'emb002/v1/display.webp'),
  ('emb003', null, 'E3', 'manga', 'approved', 'emb003/v1/display.webp'),
  ('emb004', null, 'E4', 'anime', 'hidden', null),
  ('emb005', '00000000-0000-0000-0000-0000000000a4', 'E5', 'anime', 'approved', 'emb005/v1/display.webp'),
  ('emb006', null, 'E6', 'anime', 'approved', 'emb006/v1/display.webp');
insert into public.artwork_embeddings (code, model, source_hash, embedding) values
  ('emb001', 'm', repeat('a', 64), test.vec(1, 0)),
  ('emb002', 'm', repeat('a', 64), test.vec(1, 0.1)),
  ('emb003', 'm', repeat('a', 64), test.vec(1, 1)),
  ('emb004', 'm', repeat('a', 64), test.vec(1, 0)),
  ('emb005', 'm', repeat('a', 64), test.vec(1, 0)),
  ('emb006', 'other', repeat('a', 64), test.vec(1, 0));

set role anon;
select set_config('test.uid', '', false);
select test.refused('select 1 from public.artwork_embeddings', 'visitor reads embeddings');
select test.yes((select array_agg(code order by similarity desc) = array['emb002', 'emb003']
  from public.similar_artworks('emb001')),
  'similar works: nearest first, only works on show by active accounts, same model, not the work itself');
select test.yes((select similarity > 0.99 from public.similar_artworks('emb001') where code = 'emb002'),
  'similar works: cosine similarity');
select test.eq((select count(*) from public.similar_artworks('emb001', 1)), 1, 'similar works: as many as asked');
select test.eq((select count(*) from public.similar_artworks('emb004')), 0, 'similar works of a hidden work');
select test.eq((select count(*) from public.similar_artworks('nope00')), 0, 'similar works of an unknown code');
reset role;
set role authenticated;
select set_config('test.uid', '00000000-0000-0000-0000-0000000000a1', false);
select test.refused('select 1 from public.artwork_embeddings', 'student reads embeddings');
select test.refused($$insert into public.artwork_embeddings (code, model, source_hash, embedding)
  values ('two003', 'm', repeat('a', 64), test.vec(1, 0))$$, 'student writes an embedding');
select set_config('test.uid', '00000000-0000-0000-0000-0000000000aa', false);
select test.refused('select 1 from public.artwork_embeddings', 'admin reads embeddings');
reset role;
set role service_role;
select test.eq(test.changed($$update public.artwork_embeddings set model = 'm' where code = 'emb006' returning 1$$),
  1, 'the server writes embeddings');
reset role;
delete from public.artworks where code = 'emb002';
select test.eq((select count(*) from public.artwork_embeddings where code = 'emb002'), 0,
  'a deleted work''s embedding goes with it');

-- ─── what the AI costs (P1.24) ──────────────────────────────────────────────────────────────────────────
set role service_role;
select public.count_ai_calls('review-check', 0.25);
select public.count_ai_calls('review-check', 0.5);
select public.count_ai_calls('embeddings', 0.125, 3);
reset role;
set role authenticated;
select set_config('test.uid', '00000000-0000-0000-0000-0000000000aa', false);
select test.refused('select 1 from public.ai_spend', 'an admin reads the sums past the statistics');
select test.refused($$select public.count_ai_calls('x', 1)$$, 'an admin adds an AI cost');
select test.yes((select (m ->> 'checks')::int = 5 and (m ->> 'cost_usd')::numeric = 0.875
  from jsonb_array_elements(public.admin_stats() -> 'ai_by_month') m), 'the statistics add up every AI call');
reset role;

-- ─── deciding on what was looked at ─────────────────────────────────────────────────────────────────────
-- A work, a name change and an account that waits, each decided by a teacher whose page may be stale.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c1', 'seen@example.com');
insert into public.profiles (id, display_name, role, status, rules_version, public_code, pending_display_name) values
  ('00000000-0000-0000-0000-0000000000c1', 'Bạn Chờ', 'student', 'pending', 'v', 'seen01', 'Tên Đã Đọc');
insert into public.artworks (id, code, owner_id, title, theme, status, original_path, image_width, image_height,
  submitted_at, edited_at) values
  ('10000000-0000-0000-0000-0000000000c1', 'seen01', '00000000-0000-0000-0000-0000000000a2', 'Bản đã xem',
    (select id from public.themes order by position limit 1), 'pending', 'a2/c1/original.jpg', 800, 600, now(),
    '2026-12-20 08:00:00.123456+00');
set role authenticated;
select set_config('test.uid', '00000000-0000-0000-0000-0000000000aa', false);

-- The student saves again after the teacher's page was made: the decision on the older copy is refused.
do $$
begin
  perform public.review_artwork('10000000-0000-0000-0000-0000000000c1', 'approve', null, 1, 'seen01/v1/display.webp',
    'seen01/v1/texture.webp', 'seen01/v1/share.jpg', '2026-12-20 07:59:00+00');
  raise exception 'FAIL: an admin approved a work changed after they looked at it';
exception when sqlstate 'P0004' then null;
end $$;
do $$
begin
  perform public.review_artwork('10000000-0000-0000-0000-0000000000c1', 'reject', 'Không phải tranh tự vẽ', null, null,
    null, null, '2026-12-20 07:59:00+00');
  raise exception 'FAIL: an admin refused a work changed after they looked at it';
exception when sqlstate 'P0004' then null;
end $$;
select test.yes((select status = 'pending' and display_path is null from public.artworks where code = 'seen01'),
  'a work changed since it was looked at stays waiting');
select test.yes(public.review_artwork('10000000-0000-0000-0000-0000000000c1', 'approve', null, 1,
  'seen01/v1/display.webp', 'seen01/v1/texture.webp', 'seen01/v1/share.jpg', '2026-12-20 08:00:00.123456+00')
  = 'seen01', 'an admin approves the copy of the work they looked at');

-- The same for a name and bio waiting for review.
do $$
begin
  perform public.admin_review_profile('00000000-0000-0000-0000-0000000000c1', true,
    '{"name": "Tên Cũ Hơn", "bio": null}');
  raise exception 'FAIL: an admin accepted a name they had not read';
exception when sqlstate 'P0004' then null;
end $$;
select test.yes((select display_name = 'Bạn Chờ' and pending_display_name = 'Tên Đã Đọc' from public.profiles
  where id = '00000000-0000-0000-0000-0000000000c1'), 'a name changed since it was read stays waiting');
select public.admin_review_profile('00000000-0000-0000-0000-0000000000c1', true, '{"name": "Tên Đã Đọc", "bio": null}');
select test.yes((select display_name = 'Tên Đã Đọc' and pending_display_name is null from public.profiles
  where id = '00000000-0000-0000-0000-0000000000c1'), 'an admin accepts the name they read');

-- Locking then unlocking an account that still waits for a teacher does not confirm it.
select test.yes(public.admin_set_account_status('00000000-0000-0000-0000-0000000000c1', 'locked', 'Tên không phù hợp')
  = 'locked', 'an admin locks an account that waits');
do $$
begin
  perform public.admin_set_account_status('00000000-0000-0000-0000-0000000000c1', 'active', null, 'pending');
  raise exception 'FAIL: a stale page confirmed a locked account';
exception when no_data_found then null;
end $$;
select test.yes(public.admin_set_account_status('00000000-0000-0000-0000-0000000000c1', 'active', null, 'locked')
  = 'pending', 'unlocking gives a never confirmed account its wait back');
select test.yes((select status = 'pending' and locked_from is null and status_note is null from public.profiles
  where id = '00000000-0000-0000-0000-0000000000c1'), 'the unlocked account still waits for a teacher');
select test.yes(public.admin_set_account_status('00000000-0000-0000-0000-0000000000c1', 'active', null, 'pending')
  = 'active', 'an admin confirms it');
select public.admin_set_account_status('00000000-0000-0000-0000-0000000000c1', 'locked', 'Lý do');
select test.yes(public.admin_set_account_status('00000000-0000-0000-0000-0000000000c1', 'active', null, 'locked')
  = 'active', 'unlocking a confirmed account makes it active again');
reset role;
rollback;

-- ─── a commentary keeps the student's voice unless an admin drops it (P1.19) ────────────────────────────
begin;
set role authenticated;
select set_config('test.uid', '00000000-0000-0000-0000-0000000000aa', false);
select public.admin_save_narration('voice1', 'Lời sửa', null, '');
select test.yes((select narration = 'Lời sửa' and audio_path is null and not drops_own_audio from public.narrations
  where code = 'voice1'), 'editing the words keeps the work''s own recording');
select public.admin_save_narration('voice1', 'Lời sửa', null, '',
  (select updated_at from public.narrations where code = 'voice1'), false, true);
select test.yes((select drops_own_audio from public.narrations where code = 'voice1'), 'an admin drops the recording');
select public.admin_save_narration('voice1', 'Lời sửa', null, '',
  (select updated_at from public.narrations where code = 'voice1'));
select test.yes((select not drops_own_audio from public.narrations where code = 'voice1'), 'and takes it back');
set role anon;
select test.eq((select count(drops_own_audio) from public.narrations where code = 'voice1'), 1,
  'a visitor''s page reads whether the recording plays');
reset role;
rollback;

-- ─── removing a work takes everything about it ──────────────────────────────────────────────────────────
begin;
insert into public.artworks (id, code, owner_id, title, theme, status, original_path, image_width, image_height,
  image_version, display_path, texture_path, process_steps, audio_path) values
  ('10000000-0000-0000-0000-0000000000d1', 'gone01', '00000000-0000-0000-0000-0000000000a2', 'Sẽ gỡ',
    (select id from public.themes order by position limit 1), 'approved', 'a2/d1/original.jpg', 800, 600, 1,
    'gone01/v1/display.webp', 'gone01/v1/texture.webp', 2,
    '00000000-0000-0000-0000-0000000000a2/10000000-0000-0000-0000-0000000000d1/voice.webm');
insert into public.narrations (code, narration) values ('gone01', 'Lời kể'), ('stay01', 'Lời kể khác');
insert into public.artwork_edits (artwork_id, title, theme) values
  ('10000000-0000-0000-0000-0000000000d1', 'Bản sửa', (select id from public.themes order by position limit 1));
insert into public.tours (id, title, stops, updated_at) values
  ('t-many', 'Nhiều điểm', '[{"code":"stay01","note":"a"},{"code":"gone01","note":"b"},{"code":"stay02"}]', '2026-12-01'),
  ('t-only', 'Một điểm', '[{"code":"gone01","note":"b"}]', '2026-12-01'),
  ('t-other', 'Tour khác', '[{"code":"stay01"}]', '2026-12-01');
set role authenticated;
select set_config('test.uid', '00000000-0000-0000-0000-0000000000aa', false);

-- Hiding keeps it all: the work can be shown again.
select public.admin_set_artwork_status('10000000-0000-0000-0000-0000000000d1', 'hidden');
select test.yes((select process_steps = 2 and audio_path is not null and files_due_at is null from public.artworks
  where code = 'gone01'), 'a hidden work keeps its recording and process photos');
select test.eq((select count(*) from public.narrations where code = 'gone01'), 1, 'a hidden work keeps its commentary');

select public.admin_set_artwork_status('10000000-0000-0000-0000-0000000000d1', 'removed');
select test.yes((select process_steps = 0 and audio_path is null and files_due_at is not null from public.artworks
  where code = 'gone01'), 'a removed work''s files are due for deletion');
select test.yes((select string_agg(code, ' ') = 'stay01' from public.narrations where code in ('gone01', 'stay01')),
  'removing a work deletes its commentary, no other');
select test.eq((select count(*) from public.artwork_edits where artwork_id = '10000000-0000-0000-0000-0000000000d1'), 0,
  'removing a work deletes the edit waiting for it');
select test.yes((select stops = '[{"code":"stay01","note":"a"},{"code":"stay02"}]' and updated_at > '2026-12-02'
  from public.tours where id = 't-many'), 'the tour loses the removed stop, the others keep their order');
select test.yes((select stops = '[{"code":"gone01"}]' from public.tours where id = 't-only'),
  'a tour''s only stop stays, without its note');
select test.yes((select updated_at = '2026-12-01' from public.tours where id = 't-other'), 'another tour is not touched');
reset role;
rollback;

-- ─── group tours in the 3D room (3D.13) ──────────────────────────────────────────────────────────────────
select set_config('realtime.topic', 'museum:group:12345', false);
set role anon;
select set_config('test.uid', '', false);
select test.eq((select count(*) from realtime.messages), 0, 'a visitor may read a group tour channel');
insert into realtime.messages (topic, extension, payload) values ('museum:group:12345', 'presence', '{}');
select test.refused($$insert into realtime.messages (topic, extension, payload)
  values ('museum:group:12345', 'broadcast', '{}')$$, 'a visitor leads a group tour');
reset role;
set role authenticated;
-- a2: a1 became an admin in the section above.
select set_config('test.uid', '00000000-0000-0000-0000-0000000000a2', false);
insert into realtime.messages (topic, extension, payload) values ('museum:group:12345', 'presence', '{}');
select test.refused($$insert into realtime.messages (topic, extension, payload)
  values ('museum:group:12345', 'broadcast', '{}')$$, 'a student leads a group tour');
select set_config('test.uid', '00000000-0000-0000-0000-0000000000a4', false);
select test.refused($$insert into realtime.messages (topic, extension, payload)
  values ('museum:group:12345', 'broadcast', '{}')$$, 'a locked teacher leads a group tour');
select set_config('test.uid', '00000000-0000-0000-0000-0000000000aa', false);
insert into realtime.messages (topic, extension, payload) values ('museum:group:12345', 'broadcast', '{}');
select test.eq((select count(*) from realtime.messages where extension = 'broadcast'), 1, 'a teacher leads a group tour');
-- Other channels get nothing from these policies.
select set_config('realtime.topic', 'museum:room:anime', false);
select test.refused($$insert into realtime.messages (topic, extension, payload)
  values ('museum:room:anime', 'broadcast', '{}')$$, 'a teacher sends on another private channel');
select test.eq((select count(*) from realtime.messages), 0, 'another private channel is readable');
reset role;
select set_config('realtime.topic', '', false);

-- ─── numbers and reports that say what happened (P1.21) ─────────────────────────────────────────────────
-- Rolled back afterwards. now() stands still in one transaction, so every wait below is exact.
begin;
set role authenticated;
select set_config('test.uid', '00000000-0000-0000-0000-0000000000aa', false);
create temporary table before on commit drop as select public.admin_stats() as s;

-- A work imported from Drive: nobody sent it, nobody approved it.
reset role;
insert into public.artworks (code, owner_id, artist_name, title, theme, status, original_path, image_width,
  image_height, image_version, display_path, texture_path, submitted_at, approved_at)
  select 'drive1', null, 'Ẩn danh', 'Tranh nhập', id, 'approved', 'catalog/drive1.jpg', 800, 600, 1,
    'drive1/v1/display.webp', 'drive1/v1/texture.webp', now(), now() from public.themes order by position limit 1;
set role authenticated;
select test.yes((select s -> 'period' = public.admin_stats() -> 'period'
    and s -> 'works_by_status' = public.admin_stats() -> 'works_by_status'
    and s -> 'works_by_month' = public.admin_stats() -> 'works_by_month' from before),
  'a work imported from Drive is not counted as sent or approved');

-- A student's work, sent 5 hours ago, sent back; sent again 2 hours ago, approved; then deleted.
reset role;
insert into public.artworks (id, code, owner_id, title, theme, status, original_path, image_width, image_height,
  submitted_at) select '10000000-0000-0000-0000-0000000000d1', 'wait01', '00000000-0000-0000-0000-0000000000a2', 'Chờ',
    id, 'pending', 'a2/d1/original.jpg', 800, 600, now() - interval '5 hours' from public.themes order by position limit 1;
set role authenticated;
select public.review_artwork('10000000-0000-0000-0000-0000000000d1', 'request_changes', 'Chụp lại nhé');
reset role;
update public.artworks set status = 'pending', submitted_at = now() - interval '2 hours' where code = 'wait01';
set role authenticated;
select public.review_artwork('10000000-0000-0000-0000-0000000000d1', 'approve', null, 1, 'wait01/v1/display.webp',
  'wait01/v1/texture.webp', 'wait01/v1/share.jpg');
select test.eq((select count(*) from jsonb_array_elements(public.admin_stats() -> 'review_hours') h
  where h in ('5.0', '2.0')), 2, 'both waits of a work sent twice are counted');
select test.eq((public.admin_stats() -> 'period' ->> 'approved')::int,
  (select (s -> 'period' ->> 'approved')::int + 1 from before), 'a student''s work is counted as approved');
reset role;
delete from public.artworks where code = 'wait01';
set role authenticated;
select test.eq((select count(*) from jsonb_array_elements(public.admin_stats() -> 'review_hours') h
  where h in ('5.0', '2.0')), 2, 'the waits stay when the work is deleted');

-- Reports: the ones sent after the page was opened stay open.
reset role;
insert into public.reports (code, reason, first_at, last_at) values
  ('two003', 'bullying', now() - interval '3 hours', now() - interval '3 hours'),
  ('two003', 'personal_info', now() - interval '1 hour', now() - interval '1 hour');
delete from public.reports where code = 'two003' and reason = 'other';
set role authenticated;
select test.eq(public.admin_resolve_reports('two003', now() - interval '3 hours'), 1, 'only the report seen is closed');
select test.yes((select status = 'open' from public.reports where code = 'two003' and reason = 'personal_info'),
  'a report sent since stays open');
do $$
begin
  perform public.admin_resolve_reports('two003', now() - interval '2 hours');
  raise exception 'FAIL: an admin closed reports they had not seen';
exception when sqlstate 'P0004' then null;
end $$;
select test.eq(public.admin_resolve_reports('two003', now()), 1, 'once seen, it is closed');
select test.fails(format('select public.admin_resolve_reports(%L, %L)', 'two003', now()), 'P0002',
  'closing reports already closed');

-- A section whose picture was hidden since: saving lets the picture go instead of refusing everything.
reset role;
update public.artworks set theme = 'game' where code = 'two004';
update public.themes set cover_code = 'two004' where id = 'game';
set role authenticated;
select public.admin_save_theme('game', 'Game', 'Games', null, 'Lời mới', null, 'G', 'game-toi', true, 'two004', null,
  (select updated_at from public.themes where id = 'game'));
select test.yes((select intro = 'Lời mới' and cover_code is null from public.themes where id = 'game'),
  'a section whose picture is no longer on show can be saved');
rollback;
reset role;

-- ─── what a student, a visitor and an admin do every day, run for real (P1.26) ──────────────────────────
-- The checks above are mostly refusals, which a function that never works would pass too. Rolled back afterwards.
begin;
insert into public.artworks (id, code, owner_id, title, theme, status, original_path, image_width, image_height,
  image_version, display_path, texture_path, submitted_at) values
  ('10000000-0000-0000-0000-0000000000e1', 'own001', '00000000-0000-0000-0000-0000000000a2', 'Đang treo', 'anime',
    'approved', 'a2/e1/original.jpg', 800, 600, 1, 'own001/v1/display.webp', 'own001/v1/texture.webp', now()),
  ('10000000-0000-0000-0000-0000000000e2', 'own002', '00000000-0000-0000-0000-0000000000a2', 'Đang chờ', 'anime',
    'pending', 'a2/e2/original.jpg', 800, 600, 0, null, null, now()),
  ('10000000-0000-0000-0000-0000000000e3', 'own003', '00000000-0000-0000-0000-0000000000a2', 'Đã gỡ', 'anime',
    'removed', 'a2/e3/original.jpg', 800, 600, 1, null, null, now());

-- Asking to take down a work on show, then changing one's mind.
set role authenticated;
select set_config('test.uid', '00000000-0000-0000-0000-0000000000a1', false);
select test.fails($$select public.request_artwork_removal('own001')$$, 'P0002', 'asking for another''s work');
select set_config('test.uid', '00000000-0000-0000-0000-0000000000a2', false);
select test.fails($$select public.request_artwork_removal('own001', true)$$, 'P0002', 'taking back no request');
select public.request_artwork_removal('own001');
select test.yes((select removal_requested_at is not null and status = 'approved' from public.artworks
  where code = 'own001'), 'the owner asks for removal; the work stays on show until an admin decides');
select test.fails($$select public.request_artwork_removal('own001')$$, 'P0002', 'asking twice');
select public.request_artwork_removal('own001', true);
select test.yes((select removal_requested_at is null from public.artworks where code = 'own001'),
  'the owner takes the request back');
select test.fails($$select public.request_artwork_removal('own002')$$, 'P0002',
  'asking for a work never shown, which its owner deletes instead');
reset role;
select test.yes((select string_agg(action, ' ' order by id) = 'request_removal cancel_removal' from public.audit_log
  where artwork_id = '10000000-0000-0000-0000-0000000000e1'
  and actor_id = '00000000-0000-0000-0000-0000000000a2'), 'both are in the audit log');

-- A visitor's report, sent by the server: the same one again adds to the open row, and opens a new one once closed.
set role service_role;
select public.report_artwork('own001', 'other');
select public.report_artwork('own001', 'other');
select public.report_artwork('own001', 'bullying');
select test.fails($$select public.report_artwork('own001', 'vì ghét')$$, '23514', 'a reason not in the list');
reset role;
select test.yes((select string_agg(reason || ':' || count, ' ' order by reason) = 'bullying:1 other:2'
  from public.reports where code = 'own001' and status = 'open'), 'a report sent again is counted, not repeated');
set role authenticated;
select set_config('test.uid', '00000000-0000-0000-0000-0000000000aa', false);
select test.eq(public.admin_resolve_reports('own001'), 2, 'an admin closes both');
set role service_role;
select public.report_artwork('own001', 'other');
reset role;
select test.yes((select count(*) = 2 and count(*) filter (where status = 'open' and count = 1) = 1
  from public.reports where code = 'own001' and reason = 'other'), 'a report after closing opens a new row');

-- The tour.
set role authenticated;
select test.yes(public.admin_save_tour('t-test', ' Tour thử ', ' ', 'Test tour', null,
  '[{"code":"own001","note":"Nhìn mắt"}]') is not null, 'an admin saves a new tour');
select test.yes((select title = 'Tour thử' and intro is null and title_en = 'Test tour'
  and stops = '[{"code":"own001","note":"Nhìn mắt"}]' from public.tours where id = 't-test'),
  'the tour is saved, its texts trimmed, an empty one as none');
select test.fails($$select public.admin_save_tour('t-test', 'x', null, null, null, '[{"code":"own001"}]')$$, '40001',
  'saving over a tour someone made meanwhile');
select test.fails($$select public.admin_save_tour('t-test', 'x', null, null, null, '[{"code":"own001"}]',
  '2026-01-01 00:00:00+00')$$, '40001', 'saving on top of an old tour');
select public.admin_save_tour('t-test', 'Tour hai', null, null, null, '[{"code":"own002"},{"code":"own001"}]',
  (select updated_at from public.tours where id = 't-test'));
select test.yes((select title = 'Tour hai' and jsonb_array_length(stops) = 2 from public.tours where id = 't-test'),
  'an admin saves the tour they opened');
select test.fails(format('select public.admin_save_tour(%L, %L, null, null, null, %L, %L)', 't-test', 'x', stops,
  (select updated_at from public.tours where id = 't-test')), '22023', 'a tour with ' || what)
from (values ('[{"code":"own001"},{"code":"own001"}]', 'a stop twice'), ('[]', 'no stop'),
  ('[{"code":"OWN001"}]', 'a code that is none'), ('[{"code":"own001","ten":"x"}]', 'a field it does not know'))
  v(stops, what);

-- A work's commentary, with an audio file.
select test.fails($$select public.admin_save_narration('own001', 'Lời kể', null, 'own001/a.mp3')$$, 'P0002',
  'an audio file that was not uploaded');
reset role;
insert into storage.objects (bucket_id, name) values ('narrations', 'own001/a.mp3');
set role authenticated;
select test.yes(public.admin_save_narration('own001', ' Lời kể ', '', 'own001/a.mp3') -> 'replaced_audio' = 'null',
  'an admin saves a commentary');
select test.yes((select narration = 'Lời kể' and narration_en is null and audio_path = 'own001/a.mp3'
  from public.narrations where code = 'own001'), 'the commentary is saved with its audio');
select test.fails($$select public.admin_save_narration('own001', 'x', null, null)$$, '40001',
  'saving over a commentary someone wrote meanwhile');
select test.yes(public.admin_save_narration('own001', 'Lời mới', null, null,
  (select updated_at from public.narrations where code = 'own001')) ->> 'replaced_audio' = 'own001/a.mp3',
  'the audio file no longer used is given back to delete');
select public.admin_save_narration('own001', null, null, null,
  (select updated_at from public.narrations where code = 'own001'), true);
select test.eq((select count(*) from public.narrations where code = 'own001'), 0,
  'a reset commentary is the work''s own again');

-- A work's details and an account's name.
select test.yes(public.admin_edit_artwork('10000000-0000-0000-0000-0000000000e1', ' Tên mới ', 'game', '', ' ',
  ' Giới thiệu ') = 'own001', 'an admin edits a work');
select test.yes((select title = 'Tên mới' and theme = 'game' and medium is null and fandom is null
  and description = 'Giới thiệu' and status = 'approved' from public.artworks where code = 'own001'),
  'the details are saved, trimmed, the empty ones as none');
select test.fails($$select public.admin_edit_artwork('10000000-0000-0000-0000-0000000000e3', 'x', 'game', null, null,
  null)$$, 'P0002', 'editing a removed work');
reset role;
update public.profiles set pending_display_name = 'Tên xin đổi' where id = '00000000-0000-0000-0000-0000000000a2';
set role authenticated;
select public.admin_rename_account('00000000-0000-0000-0000-0000000000a2', ' Bạn Mới ');
select test.fails($$select public.admin_rename_account('00000000-0000-0000-0000-0000000000a5', 'x')$$, '42501',
  'an admin renames the super admin');
reset role;
select test.yes((select display_name = 'Bạn Mới' and pending_display_name is null from public.profiles
  where id = '00000000-0000-0000-0000-0000000000a2'), 'an admin renames an account; the name asked for is dropped');
select test.eq((select count(*) from public.audit_log where actor_id = '00000000-0000-0000-0000-0000000000aa'
  and ((action = 'edit_artwork' and artwork_id = '10000000-0000-0000-0000-0000000000e1')
    or (action = 'save_tour' and note = 't-test') or (action = 'save_narration' and note = 'own001')
    or (action = 'rename_account' and account_id = '00000000-0000-0000-0000-0000000000a2'))), 7, 'each save is in the audit log once');
rollback;
reset role;

\echo 'Access tests passed.'
