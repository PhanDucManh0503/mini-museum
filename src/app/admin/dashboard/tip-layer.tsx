"use client";

import { useRef, useState } from "react";
import { TONE_COLOR } from "@/lib/admin/stats/thresholds";
import type { Tip } from "./tip";

/**
 * One tooltip for every mark inside: any element with `data-tip` shows it on hover, on touch and on keyboard focus.
 * Text only (React renders it, so names typed by students cannot inject markup). Hovering a mark also fades the
 * others: see MARKS_FADE in ./tip.
 */
export function TipLayer({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState<{ tip: Tip; x: number; y: number } | null>(null);

  function show(target: EventTarget | null, clientX?: number, clientY?: number) {
    const mark = target instanceof Element ? target.closest("[data-tip]") : null;
    const area = box.current;
    if (!mark || !area || !area.contains(mark)) return setShown(null);
    const outer = area.getBoundingClientRect();
    const rect = mark.getBoundingClientRect();
    const x = (clientX ?? rect.left + rect.width / 2) - outer.left;
    const y = (clientY ?? rect.top) - outer.top;
    setShown({ tip: JSON.parse(mark.getAttribute("data-tip")!) as Tip, x: Math.min(Math.max(x, 90), outer.width - 90), y });
  }

  return (
    <div
      ref={box}
      className={`relative ${className}`}
      onPointerMove={(e) => show(e.target, e.clientX, e.clientY)}
      onPointerLeave={() => setShown(null)}
      onFocus={(e) => show(e.target)}
      onBlur={() => setShown(null)}
    >
      {children}
      {shown && (
        <div
          role="tooltip"
          className="pointer-events-none absolute z-30 max-w-80 min-w-32 border border-[#C7CCD4] bg-white px-2.5 py-2 text-[11px] shadow-[0_6px_18px_rgba(12,34,98,0.14)]"
          style={{ left: shown.x, top: shown.y, transform: "translate(-50%, calc(-100% - 12px))" }}
        >
          <p className="text-xs font-bold text-ink">{shown.tip.title}</p>
          {shown.tip.sub && <p className="text-ink-soft">{shown.tip.sub}</p>}
          <dl className="mt-1 space-y-0.5">
            {shown.tip.rows.map(([label, value, tone], i) => (
              <div key={i} className="flex items-baseline justify-between gap-4">
                <dt className="flex items-center gap-1.5 text-ink-soft">
                  {tone && <span className="size-2 rounded-full" style={{ background: TONE_COLOR[tone] }} />}
                  {label}
                </dt>
                <dd className={`tabular-nums ${i === 0 ? "font-bold" : "font-semibold"} text-ink`}>{value}</dd>
              </div>
            ))}
          </dl>
          {shown.tip.hint && <p className="mt-1 border-t border-ink/10 pt-1 text-[10px] text-ink-soft">{shown.tip.hint}</p>}
        </div>
      )}
    </div>
  );
}
