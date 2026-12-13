import { mediumLabel, themeLabel, type PublicArtwork } from "@/lib/artworks/schema";
import { everyDay, monthRows, type DbStats } from "./read";
import { worksWithViews } from "./report";
import type { Sheet } from "./xlsx";

/** The spreadsheet: every work on show with its views, then the months, then the days. */
export function statsSheets(stats: DbStats | null, works: PublicArtwork[]): Sheet[] {
  const views = worksWithViews(works, stats?.views_by_code ?? []);
  const byCode = new Map(works.map((w) => [w.code, w]));
  const days = stats?.days ?? 30;
  const sheets: Sheet[] = [
    {
      name: "Tranh",
      rows: [
        ["Mã", "Tên tranh", "Người vẽ", "Khu", "Chất liệu", "Nhân vật từ"].concat(
          `Lượt xem ${days} ngày`,
          `Lượt xem ${days} ngày trước đó`,
          "Lượt xem từ đầu",
        ),
        ...views.map((v) => {
          const w = byCode.get(v.code)!;
          const medium = w.medium ? mediumLabel(w.medium) : null;
          return [v.code, v.title, v.artist, themeLabel(w.theme), medium, w.fandom ?? null, v.recent, v.prev, v.total];
        }),
      ],
    },
  ];
  if (stats) {
    sheets.push(
      {
        name: "Theo tháng",
        rows: [
          ["Tháng", "Tranh học sinh gửi", "Tranh được duyệt", "Lần AI xem tranh", "Chi phí AI (USD)"],
          ...monthRows(stats).map((m) => [m.month, m.sent, m.approved, m.aiChecks, m.aiCostUsd]),
        ],
      },
      {
        name: "Lượt xem theo ngày",
        rows: [
          ["Ngày", "Lượt xem"],
          ...everyDay(stats.since, stats.today, stats.views_by_day).map((d) => [d.day, d.views]),
        ],
      },
    );
  }
  return sheets;
}
