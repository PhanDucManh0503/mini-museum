import Link from "next/link";
import { ArrowRight, CircleCheck, CircleMinus, OctagonX, Star, TriangleExclamationPoint } from "lucide-react";
import { int, shortDay } from "@/lib/admin/format";
import type { Alert } from "@/lib/admin/stats/alerts";
import { SERIES, TONE_COLOR, type Tone } from "@/lib/admin/stats/thresholds";
import { Sparkline } from "./sparkline";
import { MARKS_FADE, tipAttr, type Tip } from "./tip";
import { TipLayer } from "./tip-layer";

/**
 * The building blocks of the admin dashboards, drawn on the server: no chart library, just HTML and SVG with the
 * rules of the chart-selection playbook (thin marks from a zero baseline, numbers always written, a tooltip on every
 * mark, colour legends that state their thresholds, a table for every chart).
 */

const TONE_NAME: Record<Tone, string> = {
  vgood: "Rất tốt",
  good: "Tốt",
  mid: "Cần chú ý",
  bad: "Xấu",
  none: "Chưa có",
};

/** A judgement as a shape and a colour, so it reads without colour too. */
export function ToneIcon({ tone, className = "size-4" }: { tone: Tone; className?: string }) {
  const Icon = { vgood: Star, good: CircleCheck, mid: TriangleExclamationPoint, bad: OctagonX, none: CircleMinus }[tone];
  return (
    <Icon role="img" aria-label={TONE_NAME[tone]} className={`shrink-0 ${className}`} style={{ color: TONE_COLOR[tone] }} />
  );
}

/** What each colour means, with its threshold. */
export function Legend({ items, title }: { items: [Tone, string][]; title?: string }) {
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-soft">
      {title && <span className="font-semibold">{title}</span>}
      {items.map(([tone, label]) => (
        <span key={label} className="inline-flex items-center gap-1">
          <ToneIcon tone={tone} className="size-3" />
          {label}
        </span>
      ))}
    </p>
  );
}

/** A section of a dashboard: its question as the heading, what is measured under it, how it is counted at the end. */
export function Section({
  id,
  title,
  lead,
  how,
  children,
}: {
  id: string;
  title: string;
  /** Measure · unit · period · scope. */
  lead?: string;
  /** How the numbers are counted and where they come from. */
  how?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="mt-10 scroll-mt-24">
      <h2 id={id} className="font-display text-xl font-semibold">
        {title}
      </h2>
      {lead && <p className="mt-0.5 text-xs text-ink-soft">{lead}</p>}
      <div className="mt-4">{children}</div>
      {how && (
        <details className="mt-3 text-[11px] text-ink-soft">
          <summary className="cursor-pointer select-none">Cách tính</summary>
          <div className="mt-1 max-w-3xl space-y-1">{how}</div>
        </details>
      )}
    </section>
  );
}

/**
 * A card with one number: its name, the number, how it compares, and its trend when there is one. A judged number
 * colours the card's edge with its tone; a card with `href` opens the part of the report behind it.
 */
export function Kpi({
  label,
  value,
  tone,
  compare,
  spark,
  href,
  children,
}: {
  label: string;
  value: string;
  tone?: Tone;
  /** "+12% so 30 ngày trước", "mục tiêu dưới 48 giờ". */
  compare?: string;
  spark?: number[];
  href?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      className="relative flex flex-col rounded-xl border border-l-4 border-ink/10 bg-white px-4 py-3.5 shadow-sm transition has-[a:hover]:shadow-md"
      style={{ borderLeftColor: tone ? TONE_COLOR[tone] : "#3D5AB8" }}
    >
      <dt className="text-[10.5px] font-semibold tracking-wide text-ink-soft uppercase">
        {href ? (
          <Link href={href} className="after:absolute after:inset-0 hover:text-ink">
            {label}
          </Link>
        ) : (
          label
        )}
      </dt>
      <dd className="mt-1 flex items-center gap-2 font-display text-3xl font-bold tabular-nums">
        {tone && <ToneIcon tone={tone} className="size-5" />}
        {value}
      </dd>
      {compare && <dd className="mt-0.5 text-xs text-ink-soft">{compare}</dd>}
      {spark && spark.length > 1 && (
        <dd className="mt-2">
          <Sparkline values={spark} />
        </dd>
      )}
      {children}
    </div>
  );
}

/**
 * "Việc cần làm": what is late or waiting, worst first, each with where to fix it. `unread`: the lists that could not
 * be read, said first; then nothing claims that all is done.
 */
export function AlertList({ alerts, unread }: { alerts: Alert[]; unread: string[] }) {
  if (alerts.length === 0 && unread.length === 0) {
    return (
      <p className="flex items-center gap-2 rounded-xl border border-ink/10 bg-white/70 px-4 py-3 text-sm">
        <ToneIcon tone="good" />
        Không có việc gì đang chờ admin.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-ink/10 overflow-hidden rounded-xl border border-ink/10 bg-white/70">
      {unread.length > 0 && (
        <li className="flex items-center gap-x-4 px-4 py-3">
          <ToneIcon tone="mid" className="size-5" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Chưa đọc được danh sách {unread.join(", ")}</p>
            <p className="text-xs text-ink-soft">Có thể vẫn có việc đang chờ. Tải lại trang để thử lại.</p>
          </div>
        </li>
      )}
      {alerts.map((a) => (
        <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
          <ToneIcon tone={a.tone} className="size-5" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{a.title}</p>
            <p className="text-xs text-ink-soft">{a.detail}</p>
          </div>
          <Link
            href={a.href}
            className="inline-flex items-center gap-1 rounded-full border border-ink/15 px-3 py-1 text-xs font-semibold transition hover:bg-wall-deep"
          >
            {a.action} <ArrowRight aria-hidden className="size-3.5" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** One column per day from a zero baseline, with the period's average as a dashed reference line. */
export function DailyColumns({
  days,
  unit,
  previousAverage,
}: {
  days: { day: string; views: number }[];
  unit: string;
  /** The average of the period before, drawn as a second reference. */
  previousAverage?: number;
}) {
  const total = days.reduce((s, d) => s + d.views, 0);
  const average = total / Math.max(1, days.length);
  const max = Math.max(1, ...days.map((d) => d.views), previousAverage ?? 0);
  const peak = days.reduce((best, d) => (d.views > best.views ? d : best), days[0]);
  const at = (v: number) => `${(v / max) * 100}%`;
  return (
    <TipLayer>
      <div className="relative h-44 border-b border-ink/25">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 border-t border-dashed border-ink/50" style={{ bottom: at(average) }}>
          <span className="absolute -top-4 right-0 bg-wall px-1 text-[11px] text-ink-soft tabular-nums">
            TB {average.toFixed(1)} {unit}/ngày
          </span>
        </div>
        {previousAverage !== undefined && (
          <div aria-hidden className="pointer-events-none absolute inset-x-0 border-t border-dotted" style={{ bottom: at(previousAverage), borderColor: SERIES.other }}>
            <span className="absolute -top-4 left-0 bg-wall px-1 text-[11px] tabular-nums" style={{ color: SERIES.other }}>
              Kỳ trước {previousAverage.toFixed(1)}/ngày
            </span>
          </div>
        )}
        {/* One picture to a screen reader and no stop for the keyboard: up to 90 days, all in the table view. */}
        <div
          role="img"
          aria-label={
            `Biểu đồ từng ngày, ${days[0].day} đến ${days[days.length - 1].day}: tổng ${int(total)} ${unit}, ` +
            `cao nhất ${int(peak.views)} ${unit} (${peak.day}). Số từng ngày ở chế độ Bảng.`
          }
          className={`absolute inset-0 flex items-end justify-center gap-0.5 ${MARKS_FADE}`}
        >
          {days.map((d) => (
            <div
              key={d.day}
              data-mark
              data-tip={tipAttr({
                title: d.day,
                rows: [
                  [unit, int(d.views)],
                  ["So trung bình kỳ", `${d.views >= average ? "+" : "−"}${Math.abs(d.views - average).toFixed(1)}`],
                ],
              })}
              className="flex h-full max-w-6 flex-1 items-end outline-none transition-opacity"
            >
              <div className="w-full rounded-t" style={{ height: at(d.views), minHeight: d.views > 0 ? 2 : 0, background: SERIES.main }} />
            </div>
          ))}
        </div>
      </div>
      <div aria-hidden className="mt-1 flex justify-between text-[11px] text-ink-soft tabular-nums">
        <span>{shortDay(days[0].day)}</span>
        {peak.views > 0 && (
          <span>
            Cao nhất {shortDay(peak.day)}: <b className="text-ink">{int(peak.views)}</b>
          </span>
        )}
        <span>{shortDay(days[days.length - 1].day)}</span>
      </div>
    </TipLayer>
  );
}

export type BarRow = { id: string; label: React.ReactNode; sub?: string; value: number; tone?: Tone; tip: Tip };

/** Horizontal bars from zero, sorted by the caller, each number written at its end. */
export function HBars({ rows, valueText }: { rows: BarRow[]; valueText?: (v: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <TipLayer>
      <ul className={`space-y-2 text-xs ${MARKS_FADE}`}>
        {rows.map((r) => (
          <li key={r.id} data-mark tabIndex={0} data-tip={tipAttr(r.tip)} className="outline-none transition-opacity">
            <div className="flex items-baseline justify-between gap-3">
              <span className="flex min-w-0 items-center gap-1.5 truncate">
                {r.tone && <ToneIcon tone={r.tone} className="size-3.5" />}
                {r.label}
                {r.sub && <span className="text-ink-soft"> · {r.sub}</span>}
              </span>
              <span className="font-medium tabular-nums">{valueText ? valueText(r.value) : int(r.value)}</span>
            </div>
            <div className="mt-1 h-2 rounded-full bg-ink/5">
              <div
                className="h-2 rounded-full"
                style={{
                  width: `${(r.value / max) * 100}%`,
                  minWidth: r.value > 0 ? 6 : 0,
                  background: r.tone ? TONE_COLOR[r.tone] : SERIES.main,
                }}
              />
            </div>
          </li>
        ))}
      </ul>
    </TipLayer>
  );
}

/** Spend against a budget: the bar is what was spent, the tick is the budget. */
export function Bullet({ value, target, tone }: { value: number; target: number; tone: Tone }) {
  // Nothing spent of a budget of 0: an empty bar, not a division by zero.
  const scale = Math.max(value, target) * 1.1 || 1;
  return (
    <div aria-hidden className="relative mt-2 h-2.5 max-w-40 rounded-full bg-ink/5">
      <div className="h-2.5 rounded-full" style={{ width: `${(value / scale) * 100}%`, background: TONE_COLOR[tone], minWidth: value > 0 ? 4 : 0 }} />
      <div className="absolute -top-1 h-4.5 w-0.5 bg-ink" style={{ left: `${(target / scale) * 100}%` }} />
    </div>
  );
}

/** The period choice, one row above everything it changes. */
