/**
 * How numbers and dates read on the admin dashboards: 1,234 with a comma for thousands, 12.50%, signed changes with a
 * real minus sign, dates as 2026-12-13. One style across every card, chart, table and the Excel file.
 */

const INT = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

export function int(n: number): string {
  return INT.format(n).replace("-", "−");
}

/** Decimals as the data needs, at most 2, the same for every number shown side by side. */
export function decimalsFor(values: number[]): 0 | 1 | 2 {
  let most: 0 | 1 | 2 = 0;
  for (const v of values) {
    const rounded = Math.round(v * 100) / 100;
    if (Math.round(rounded) === rounded) continue;
    most = Math.max(most, Math.round(rounded * 10) === rounded * 10 ? 1 : 2) as 1 | 2;
  }
  return most;
}

export function num(n: number, decimals: 0 | 1 | 2 = 0): string {
  return new Intl.NumberFormat("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    .format(n)
    .replace("-", "−");
}

/** A change: "+12.5%" or "−3.0%"; "—" when there is nothing to compare with. */
export function signedPct(pct: number | null, decimals: 0 | 1 | 2 = 1): string {
  if (pct === null) return "—";
  const sign = pct > 0 ? "+" : pct < 0 ? "−" : "±";
  return `${sign}${num(Math.abs(pct), decimals)}%`;
}

export function pct(share: number, decimals: 0 | 1 | 2 = 0): string {
  return `${num(share * 100, decimals)}%`;
}

export function usd(amount: number): string {
  // Small amounts (a few cents a month) keep up to 4 decimals so they do not read as 0.
  const decimals = amount === 0 ? 2 : amount < 0.01 ? 4 : 2;
  const text = new Intl.NumberFormat("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return `${text.format(amount)} USD`;
}

/** Hours waited, the way people say it: "5 giờ", "3 ngày". */
export function waited(hours: number): string {
  if (hours < 1) return "dưới 1 giờ";
  if (hours < 48) return `${Math.floor(hours)} giờ`;
  return `${Math.floor(hours / 24)} ngày`;
}

const VN_DAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const VN_TIME = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit" });

/** 2026-12-13, Vietnam time. */
export function day(at: Date | string): string {
  return VN_DAY.format(new Date(at));
}

/** 2026-12-13 14:05, Vietnam time. */
export function dayTime(at: Date | string): string {
  return `${day(at)} ${VN_TIME.format(new Date(at))}`;
}

/** "12-13" for dense day axes, where the year is in the subtitle. */
export function shortDay(isoDay: string): string {
  return isoDay.slice(5);
}
