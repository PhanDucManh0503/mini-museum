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
