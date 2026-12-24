-- Run by `npm run test:db` after schema.sql ran a second time (see rerun.sql): what admins changed is still there.
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = warning;

select test.eq((select count(*) from public.themes where id = 'chan-dung'), 0,
  'running schema.sql again brought back a deleted section');
select test.yes((select label = 'Hoạt hình Nhật' and not accepting from public.themes where id = 'anime'),
  'running schema.sql again undid a section''s edit');
select test.yes((select letter = 'C' from public.themes where id = 'danh-nhan'),
  'running schema.sql again lost a new section');
select test.eq((select count(*) from pg_constraint where conrelid = 'public.artworks'::regclass
  and conname = 'artworks_theme_fkey'), 1, 'works still need a section that exists');
select test.yes((select not builtin and accent = '#222222' from public.palettes where id = 'rieng'),
  'running schema.sql again lost a custom palette');
select test.yes((select palette = 'rieng' from public.themes where id = 'danh-nhan'),
  'running schema.sql again took a section''s custom palette away');
select test.yes((select accent <> '#000000' from public.palettes where id = 'co-dien'),
  'running schema.sql again did not bring a built-in palette back to its colours');
select test.eq((select count(*) from public.palettes where builtin), 10::bigint, 'the built-in palettes are all there');
select test.eq((select count(*) from public.mediums where id = 'mau-nuoc'), 0,
  'running schema.sql again brought back a deleted medium');
select test.yes((select label = 'Chì đen' and not accepting from public.mediums where id = 'chi-than'),
  'running schema.sql again undid a medium''s edit');
select test.eq((select count(*) from pg_constraint where conrelid = 'public.artworks'::regclass
  and conname = 'artworks_medium_fkey'), 1, 'works still need a medium that exists');
select test.yes((select not accepting and notice = 'Nghỉ Tết' and submissions_per_day = 3 and ai_budget_usd = 2
  from public.site_settings), 'running schema.sql again reset the settings');
select test.eq((select count(*) from public.site_settings), 1, 'the settings are one row');
select test.yes((select waiting_since = '2026-12-01 00:00:00+00' from public.audit_log
  where artwork_id = '10000000-0000-0000-0000-0000000000e1'), 'an old decision learns when its work was sent');
select test.yes((select waiting_since is null from public.audit_log
  where artwork_id = '10000000-0000-0000-0000-0000000000e2'), 'a work sent again since leaves an old wait unknown');
select test.yes((select calls = 1 and cost_usd = 0.5 from public.ai_spend
  where month = '2026-12' and task = 'review-check'), 'the AI cost starts from the looks kept, by month in Vietnam');
