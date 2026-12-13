"use client";

import { useState } from "react";

/** Every chart has its numbers as a table too, one click away ("Biểu đồ | Bảng"): exact values, and for screen readers. */
export function ChartOrTable({ chart, table }: { chart: React.ReactNode; table: React.ReactNode }) {
  const [view, setView] = useState<"chart" | "table">("chart");
  return (
    <div>
      <div role="group" aria-label="Cách xem" className="mb-2 flex justify-end gap-1 text-[11px] font-semibold">
        {(["chart", "table"] as const).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            onClick={() => setView(v)}
            className="rounded-full border border-ink/15 px-2.5 py-0.5 text-ink-soft transition hover:bg-wall-deep aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white"
          >
            {v === "chart" ? "Biểu đồ" : "Bảng"}
          </button>
        ))}
      </div>
      {view === "chart" ? chart : table}
    </div>
  );
}
