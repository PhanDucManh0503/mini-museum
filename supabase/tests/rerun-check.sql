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
