import { int, pct, signedPct, usd, waited } from "@/lib/admin/format";
import type { PublicArtwork } from "@/lib/artworks/schema";
import { aiSpentThisMonth, periodViews, type DbStats } from "./read";
import { reviewTime, themeRows, worksWithViews } from "./report";
import { AI_BUDGET_USD, MIN_BASE, WAIT_HOURS } from "./thresholds";

/**
 * The statistics in words (P4.6). The facts are worked out here, from the same functions as the dashboard, so every
 * number in them is a number on the page. The AI may only turn them into a short paragraph
 * (src/lib/ai/stats-summary.ts), and a paragraph with a number that is not in the facts is thrown away (`groundedIn`):
 * it may reword, never count.
 */

/** One thing worth knowing, as a sentence, most important first. */
export type Fact = { id: string; text: string };

/** What is sent to the AI: the period and the facts. No pictures, no student names; titles are public. */
export type SummaryInput = { period: string; facts: string[] };

export function summaryFacts(stats: DbStats, works: PublicArtwork[]): Fact[] {
  const facts: Fact[] = [];
  const ky = `${stats.days} ngày`;

  const { views, change } = periodViews(stats);
  facts.push({
    id: "views",
    text:
      change === null
        ? `Lượt xem ${ky}: ${int(views)}; kỳ trước có ${int(stats.views_prev)} lượt, dưới ${MIN_BASE} nên chưa so được.`
        : `Lượt xem ${ky}: ${int(views)}, ${signedPct(change)} so với ${ky} trước đó (${int(stats.views_prev)}).`,
  });

  const { sent, sent_prev, approved, approved_prev } = stats.period;
  facts.push({
    id: "works",
    text:
      `Học sinh gửi ${int(sent)} tranh, ${int(approved)} tranh được duyệt` +
      ` (kỳ trước: gửi ${int(sent_prev)}, duyệt ${int(approved_prev)}).`,
  });

  const review = reviewTime(stats.review_hours);
  if (review.decided > 0 && review.medianHours !== null && review.onTime !== null) {
    facts.push({
      id: "review",
      text:
        `${int(review.decided)} tranh có quyết định; chờ trung vị ${waited(review.medianHours)}, ` +
        `${pct(review.onTime)} được trả lời trong ${WAIT_HOURS.bad} giờ (mục tiêu).`,
    });
  }

  const { works: waiting, accounts, profiles } = stats.waiting;
  const pending = [
    waiting.count > 0 &&
      `${int(waiting.count)} tranh chờ duyệt` +
        (waiting.over_48h > 0 ? ` (${int(waiting.over_48h)} tranh quá ${WAIT_HOURS.bad} giờ)` : ""),
    waiting.flagged > 0 && `${int(waiting.flagged)} tranh AI gắn cờ cần xem kỹ`,
    accounts.count > 0 && `${int(accounts.count)} tài khoản chờ xác nhận`,
    profiles > 0 && `${int(profiles)} hồ sơ chờ duyệt`,
  ].filter(Boolean);
  facts.push({
    id: "waiting",
    text: pending.length ? `Đang chờ admin: ${pending.join(", ")}.` : "Không có việc nào đang chờ admin.",
  });

  const sections = themeRows(works, stats).filter((r) => r.works > 0);
  const [top] = sections;
  if (top && top.views > 0) {
    facts.push({
      id: "top-section",
      text: `Khu xem nhiều nhất: ${top.label}, ${int(top.views)} lượt cho ${int(top.works)} tranh.`,
    });
  }
  // Only sections the period before had enough views for, and only a change past ±10% (the dashboard's "about the
  // same" band): smaller ones are not news.
  const compared = sections
    .flatMap((r) => (r.change === null ? [] : [{ label: r.label, change: r.change }]))
    .sort((a, b) => b.change - a.change);
  const rising = compared[0];
  const falling = compared.at(-1);
  if (rising && rising.change >= 10) {
    facts.push({ id: "rising", text: `Khu tăng nhiều nhất: ${rising.label}, ${signedPct(rising.change)} lượt xem.` });
  }
  if (falling && falling.change <= -10) {
    const text = `Khu giảm nhiều nhất: ${falling.label}, ${signedPct(falling.change)} lượt xem.`;
    facts.push({ id: "falling", text });
  }

  const viewed = worksWithViews(works, stats.views_by_code);
  if (viewed[0] && viewed[0].recent > 0) {
    facts.push({ id: "top-work", text: `Tranh xem nhiều nhất: “${viewed[0].title}”, ${int(viewed[0].recent)} lượt.` });
  }
  const unseen = viewed.filter((w) => w.recent === 0).length;
  if (works.length > 0 && unseen > 0) {
    facts.push({ id: "unseen", text: `${int(unseen)}/${int(works.length)} tranh chưa có lượt xem nào trong kỳ.` });
  }

  const spent = aiSpentThisMonth(stats);
  if (spent > 0) {
    facts.push({
      id: "ai-cost",
      text: `Chi phí AI tháng này: ${usd(spent)}, ${pct(spent / AI_BUDGET_USD)} ngân sách ${AI_BUDGET_USD} USD.`,
    });
  }
  return facts;
}

export function summaryInput(stats: DbStats, facts: Fact[]): SummaryInput {
  return { period: `${stats.days} ngày, từ ${stats.since} đến ${stats.today}`, facts: facts.map((f) => f.text) };
}

/**
 * The numbers written in a text, as they read: "1,234" and "1234" are the same, "40.6%" is 40.6. Digits inside a
 * title such as "Go Beyond 2" count too, which is fine: they are in the facts as well.
 */
export function numbersIn(text: string): string[] {
  return (text.match(/\d[\d,.]*/g) ?? []).map((n) => n.replace(/[.,]+$/, "").replace(/,(?=\d{3}\b)/g, ""));
}

/** Whether every number in `text` is one of the input's: the AI reworded the facts, it did not make a number up. */
export function groundedIn(text: string, input: SummaryInput): boolean {
  const known = new Set(numbersIn([input.period, ...input.facts].join(" ")));
  return numbersIn(text).every((n) => known.has(n));
}
