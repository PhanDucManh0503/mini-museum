/**
 * The thresholds the admin dashboards colour by (P3.9). One place, so the legend text and the colour code can never
 * disagree. Red, yellow, green and purple mean a judgement only; plain amounts are drawn in indigo.
 *
 * Kinds of threshold (docs/PLAN.md, P3.9): internal targets the organisers set (review within 2 days, AI budget),
 * and, for changes over time, the usual scale of ±10% / +25% against the period before.
 */

export type Tone = "vgood" | "good" | "mid" | "bad" | "none";

export const TONE_COLOR: Record<Tone, string> = {
  vgood: "#6B4BA6",
  good: "#1B7F45",
  mid: "#D9A30A",
  bad: "#D63D34",
  none: "#8A93A3",
};

/** Amounts (views, works): this period, and the period before or "the rest" (checked against the page background). */
export const SERIES = { main: "#3D5AB8", other: "#7B93E0" } as const;

/** Worst first, for sorting the "to do" list. */
export const TONE_ORDER: Tone[] = ["bad", "mid", "none", "good", "vgood"];

// ─── waiting for an admin ────────────────────────────────────────────────────────────────────────────────────

/** A work or an account should get an answer within 2 days; after 1 day it is getting close. Internal target. */
export const WAIT_HOURS = { mid: 24, bad: 48 } as const;

export function waitTone(hours: number | null): Tone {
  if (hours === null) return "none";
  if (hours >= WAIT_HOURS.bad) return "bad";
  return hours >= WAIT_HOURS.mid ? "mid" : "good";
}

export const WAIT_LEGEND: [Tone, string][] = [
  ["good", `Kịp: dưới ${WAIT_HOURS.mid} giờ`],
  ["mid", `Sắp trễ: ${WAIT_HOURS.mid}–${WAIT_HOURS.bad} giờ`],
  ["bad", `Trễ: từ ${WAIT_HOURS.bad} giờ (mục tiêu: trả lời trong 2 ngày)`],
];

// ─── AI budget ───────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The monthly AI budget in USD is an admin setting (site_settings.ai_budget_usd, /admin/settings, P3.14), 5 at first
 * (D6: 2–5 USD a month). The share of it spent; with no budget (0), anything spent is over it.
 */
export function budgetShare(spentUsd: number, budgetUsd: number): number {
  if (budgetUsd > 0) return spentUsd / budgetUsd;
  return spentUsd > 0 ? Infinity : 0;
}

export function budgetTone(spentUsd: number, budgetUsd: number): Tone {
  const share = budgetShare(spentUsd, budgetUsd);
  if (share >= 1) return "bad";
  return share >= 0.8 ? "mid" : "good";
}

/** "40% ngân sách 5 USD", or "ngân sách 0 USD" when there is none to divide by. */
export function budgetUse(spentUsd: number, budgetUsd: number): string {
  if (budgetUsd <= 0) return "ngân sách 0 USD";
  return `${Math.round((spentUsd / budgetUsd) * 100)}% ngân sách ${budgetUsd} USD`;
}

export function budgetLegend(budgetUsd: number): [Tone, string][] {
  return [
    ["good", `Dưới 80% ngân sách ${budgetUsd} USD/tháng`],
    ["mid", "80–100%"],
    ["bad", "Vượt ngân sách"],
  ];
}

// ─── change against the period before ────────────────────────────────────────────────────────────────────────

/** Below this many in the period before, a percentage change says more about chance than about the exhibition. */
export const MIN_BASE = 10;

/** Change in percent against the period before; null when the base is too small to compare. */
export function changePct(now: number, before: number): number | null {
  if (before < MIN_BASE) return null;
  return ((now - before) / before) * 100;
}

/** More is better (views, works sent). */
export function changeTone(pct: number | null): Tone {
  if (pct === null) return "none";
  if (pct >= 25) return "vgood";
  if (pct >= 10) return "good";
  return pct > -10 ? "mid" : "bad";
}

export const CHANGE_LEGEND: [Tone, string][] = [
  ["vgood", "Tăng mạnh: từ +25%"],
  ["good", "Tăng: +10% đến +25%"],
  ["mid", "Gần như cũ: −10% đến +10%"],
  ["bad", "Giảm: từ −10%"],
  ["none", `Chưa so được: kỳ trước dưới ${MIN_BASE}`],
];
