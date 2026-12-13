"use client";

import Link from "next/link";
import { useState } from "react";
import { int, num, signedPct, usd } from "@/lib/admin/format";
import { TONE_COLOR, type Tone } from "@/lib/admin/stats/thresholds";
import { Sparkline } from "./sparkline";

/** A cell: plain text, a link, a number, a change with its judgement, or money. */
export type Cell =
  | string
  | number
  | null
  | { text: string; href: string; sub?: string }
  | { change: number | null; tone: Tone }
  | { usd: number }
  /** A small line of the period; sorts by its total. */
  | { spark: number[] };

export type Column = {
  key: string;
  label: string;
  /** Numbers are right-aligned; one column may carry a small bar so rows compare at a glance. */
  kind?: "text" | "number" | "change" | "usd" | "spark";
  bar?: boolean;
  decimals?: 0 | 1 | 2;
};

type Row = Record<string, Cell>;

/** What a column sorts by: the number behind the cell; "—" and empty cells always last. */
function sortValue(cell: Cell): number | string | null {
  if (cell === null) return null;
  if (typeof cell === "number" || typeof cell === "string") return cell;
  if ("text" in cell) return cell.text;
  if ("change" in cell) return cell.change;
  if ("spark" in cell) return cell.spark.reduce((s, v) => s + v, 0);
  return cell.usd;
}

/**
 * A table of the numbers behind a chart, or a list to act on (docs: the chart-selection rules for tables). Click a
 * header to sort: ascending, descending, back to the original order. Long tables scroll inside a box with the header
 * kept on top, so the page does not grow.
 */
export function DataTable({ columns, rows, caption }: { columns: Column[]; rows: Row[]; caption: string }) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const shown = sort
    ? [...rows].sort((a, b) => {
        const x = sortValue(a[sort.key]);
        const y = sortValue(b[sort.key]);
        if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
        return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y))) * sort.dir;
      })
    : rows;
  const barMax = Object.fromEntries(
    columns.filter((c) => c.bar).map((c) => [c.key, Math.max(1, ...rows.map((r) => Number(sortValue(r[c.key])) || 0))]),
  );

  function cycle(key: string) {
    setSort((s) => (s?.key !== key ? { key, dir: 1 } : s.dir === 1 ? { key, dir: -1 } : null));
  }

  return (
    <div>
      <div className="max-h-[480px] overflow-auto rounded-lg border border-ink/10 bg-white/70">
        <table className="w-full text-xs tabular-nums">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 z-10 bg-wall">
            <tr>
              {columns.map((c) => {
                const right = c.kind && c.kind !== "text";
                const state = sort?.key === c.key ? (sort.dir === 1 ? "ascending" : "descending") : "none";
                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={state}
                    className={`border-b border-ink/15 px-2 py-1.5 align-bottom text-[10.5px] font-semibold uppercase tracking-wide whitespace-nowrap ${right ? "text-right" : "text-left"}`}
                  >
                    <button
                      type="button"
                      onClick={() => cycle(c.key)}
                      className={`inline-flex items-center gap-1 uppercase ${state !== "none" ? "text-[#3D5AB8]" : "text-ink-soft"} hover:text-ink`}
                    >
                      {c.label}
                      <span aria-hidden className="text-[9px]">
                        {state === "ascending" ? "▲" : state === "descending" ? "▼" : "↕"}
                      </span>
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {shown.map((row, i) => (
              <tr key={i} className="border-b border-ink/5 last:border-0 hover:bg-[#EEF2FB]">
                {columns.map((c) => (
                  <td
                    key={c.key}
                    className={`px-2 py-1.5 ${c.kind && c.kind !== "text" ? "text-right whitespace-nowrap" : "text-left"}`}
                  >
                    <CellView cell={row[c.key]} column={c} barMax={barMax[c.key]} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > 12 && (
        <p className="mt-1 text-[10px] text-ink-soft">{rows.length} dòng · cuộn trong bảng để xem hết</p>
      )}
    </div>
  );
}

function CellView({ cell, column, barMax }: { cell: Cell; column: Column; barMax?: number }) {
  if (cell === null || cell === "") return <span className="text-ink-soft">—</span>;
  if (typeof cell === "string") return <>{cell}</>;
  if (typeof cell === "number") {
    const text = column.decimals ? num(cell, column.decimals) : int(cell);
    if (!column.bar || !barMax) return <>{text}</>;
    return (
      <span className="inline-flex items-center justify-end gap-2">
        <span aria-hidden className="h-2 w-24 rounded-full bg-ink/5">
          <span
            className="block h-2 rounded-full"
            style={{ width: `${(cell / barMax) * 100}%`, background: "#3D5AB8", opacity: 0.55 }}
          />
        </span>
        <span className="min-w-10">{text}</span>
      </span>
    );
  }
  if ("text" in cell) {
    return (
      <span>
        <Link href={cell.href} className="underline underline-offset-2">
          {cell.text}
        </Link>
        {cell.sub && <span className="text-ink-soft"> · {cell.sub}</span>}
      </span>
    );
  }
  if ("change" in cell) {
    return (
      <span className="inline-flex items-center justify-end gap-1.5">
        <span aria-hidden className="size-2 rounded-full" style={{ background: TONE_COLOR[cell.tone] }} />
        {signedPct(cell.change)}
      </span>
    );
  }
  if ("spark" in cell) {
    return (
      <span className="inline-block w-28 align-middle">
        <Sparkline values={cell.spark} />
      </span>
    );
  }
  return <>{usd(cell.usd)}</>;
}
