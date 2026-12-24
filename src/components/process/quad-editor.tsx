"use client";

import { useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { useT } from "@/components/i18n/use-lang";
import type { Pt, Quad } from "@/lib/process/homography";

const CORNERS = [
  ["trên trái", "top left"],
  ["trên phải", "top right"],
  ["dưới phải", "bottom right"],
  ["dưới trái", "bottom left"],
] as const;

/**
 * A picture with four draggable corner handles (mouse, touch, or arrow keys once a handle is focused).
 * `onChange` fires while dragging, `onCommit` when the handle is let go.
 */
export function QuadEditor({
  width,
  height,
  quad,
  onChange,
  onCommit,
  children,
  label,
}: {
  width: number;
  height: number;
  quad: Quad;
  onChange: (q: Quad) => void;
  onCommit: (q: Quad) => void;
  children: ReactNode;
  label: string;
}) {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef<Quad>(quad);

  const move = (i: number, p: Pt) => {
    const q = latest.current.map((c, j) => (j === i ? p : c)) as Quad;
    latest.current = q;
    onChange(q);
  };

  const inside = (p: Pt): Pt => ({
    x: Math.min(width, Math.max(0, p.x)),
    y: Math.min(height, Math.max(0, p.y)),
  });

  const toImage = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return inside({ x: ((e.clientX - r.left) / r.width) * width, y: ((e.clientY - r.top) / r.height) * height });
  };

  const onKey = (i: number) => (e: KeyboardEvent) => {
    // A step you can see, whatever the photo's size: about 2 px of a 400 px wide view, five times that with Shift.
    const d = (Math.max(width, height) / 200) * (e.shiftKey ? 5 : 1);
    const delta = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
    if (!delta) return;
    e.preventDefault();
    latest.current = quad;
    move(i, inside({ x: quad[i].x + delta[0], y: quad[i].y + delta[1] }));
  };

  const pct = (p: Pt) => ({ left: `${(p.x / width) * 100}%`, top: `${(p.y / height) * 100}%` });

  return (
    <div ref={box} className="relative select-none" style={{ aspectRatio: `${width} / ${height}` }}>
      {children}
      <svg viewBox={`0 0 ${width} ${height}`} className="pointer-events-none absolute inset-0 size-full" aria-hidden>
        <polygon
          points={quad.map((p) => `${p.x},${p.y}`).join(" ")}
          fill="rgba(39,71,184,0.08)"
          stroke="#e8553f"
          strokeWidth={Math.max(width, height) / 400}
          strokeDasharray={`${Math.max(width, height) / 80} ${Math.max(width, height) / 160}`}
        />
      </svg>
      {quad.map((p, i) => (
        <button
          key={i}
          type="button"
          aria-label={t(
            `${label}: góc ${CORNERS[i][0]} (phím mũi tên để chỉnh, giữ Shift để đi xa hơn)`,
            `${label}: ${CORNERS[i][1]} corner (arrow keys to move, Shift for bigger steps)`,
          )}
          className="absolute size-7 -translate-x-1/2 -translate-y-1/2 touch-none rounded-full border-2 border-white bg-[#e8553f]/80 text-[10px] font-bold text-white shadow-md outline-none ring-accent focus-visible:ring-4 sm:size-6"
          style={pct(p)}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            latest.current = quad;
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) move(i, toImage(e));
          }}
          onPointerUp={() => onCommit(latest.current)}
          onKeyDown={onKey(i)}
          onKeyUp={(e) => e.key.startsWith("Arrow") && onCommit(latest.current)}
        >
          {i + 1}
        </button>
      ))}
    </div>
  );
}
