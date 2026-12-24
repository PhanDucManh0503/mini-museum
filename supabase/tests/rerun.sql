-- Run by `npm run test:db` after rls.sql, before schema.sql runs a second time over the same data, as it does on the
-- real project after every change (DB.10). Changes what an admin may change, for rerun-check.sql to find unchanged.
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = warning;

-- Sections (DB.11): delete one without works, rename one, give the deleted one's letter to a new section.
delete from public.themes where id = 'chan-dung';
update public.themes set label = 'Hoạt hình Nhật', accepting = false where id = 'anime';
insert into public.themes (id, label, label_en, letter, palette, position)
  values ('danh-nhan', 'Danh nhân', 'Famous people', 'C', 'co-dien', 5);

-- Palettes (DB.12): a custom palette used by a section, a built-in one repainted by hand.
insert into public.palettes (id, label, position, wall, accent, floor, floor_line, ceiling, skirting, light, laylight,
  background, banner_text, banner_sub)
  values ('rieng', 'Riêng', 20, '#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#777777',
    '#888888', '#999999', '#ffffff', '#eeeeee');
update public.themes set palette = 'rieng' where id = 'danh-nhan';
update public.palettes set accent = '#000000' where id = 'co-dien';

-- Mediums and settings (P3.14): one medium deleted, one renamed, the settings changed.
delete from public.mediums where id = 'mau-nuoc';
update public.mediums set label = 'Chì đen', accepting = false where id = 'chi-than';
update public.site_settings set accepting = false, notice = 'Nghỉ Tết', submissions_per_day = 3, ai_budget_usd = 2;

-- What the AI cost before ai_spend (P1.24): only the looks at works, kept one per work.
delete from public.ai_spend;
delete from public.artwork_checks;
insert into public.artwork_checks (artwork_id, original_path, outcome, provider, cost_usd, checked_at)
  select id, 'x', 'ok', 'gemini', 0.5, '2026-11-30 20:00:00+00' from public.artworks order by code limit 1;

-- Decisions logged before audit_log.waiting_since (P1.21): one on a work not sent again since, one on a work that was.
insert into public.artworks (id, code, owner_id, title, theme, status, original_path, image_width, image_height,
  submitted_at) values
  ('10000000-0000-0000-0000-0000000000e1', 'log001', '00000000-0000-0000-0000-0000000000a2', 'Một lần', 'anime',
    'rejected', 'a2/e1/original.jpg', 800, 600, '2026-12-01 00:00:00+00'),
  ('10000000-0000-0000-0000-0000000000e2', 'log002', '00000000-0000-0000-0000-0000000000a2', 'Gửi lại', 'anime',
    'pending', 'a2/e2/original.jpg', 800, 600, '2026-12-05 00:00:00+00');
insert into public.audit_log (action, artwork_id, at) values
  ('reject', '10000000-0000-0000-0000-0000000000e1', '2026-12-02 00:00:00+00'),
  ('request_changes', '10000000-0000-0000-0000-0000000000e2', '2026-12-02 00:00:00+00');
