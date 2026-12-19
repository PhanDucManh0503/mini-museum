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
