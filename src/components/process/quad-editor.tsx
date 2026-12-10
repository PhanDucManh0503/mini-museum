"use client";

import { useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import type { Pt, Quad } from "@/lib/process/homography";

const CORNERS = ["trên trái", "trên phải", "dưới phải", "dưới trái"] as const;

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
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef<Quad>(quad);

  const move = (i: number, p: Pt) => {
    const q = latest.current.map((c, j) => (j === i ? p : c)) as Quad;
    latest.current = q;
    onChange(q);
  };

  const toImage = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return {
      x: Math.min(width, Math.max(0, ((e.clientX - r.left) / r.width) * width)),
      y: Math.min(height, Math.max(0, ((e.clientY - r.top) / r.height) * height)),
    };
  };

  const onKey = (i: number) => (e: KeyboardEvent) => {
    const d = e.shiftKey ? 10 : 1;
    const delta = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
    if (!delta) return;
    e.preventDefault();
    latest.current = quad;
    move(i, { x: quad[i].x + delta[0], y: quad[i].y + delta[1] });
  };

  const pct = (p: Pt) => ({ left: `${(p.x / width) * 100}%`, top: `${(p.y / height) * 100}%` });

  return (
    <div ref={box} className="relative select-none" style={{ aspectRatio: `${width} / ${height}` }}>
      {children}
      <svg viewBox={`0 0 ${width} ${height}`} className="pointer-events-none absolute inset-0 size-full" aria-hidden>
        <polygon
          points={quad.map((p) => `${p.x},${p.y}`).join(" ")}
          fill="rgba(154,59,46,0.08)"
          stroke="#e8553f"
          strokeWidth={Math.max(width, height) / 400}
          strokeDasharray={`${Math.max(width, height) / 80} ${Math.max(width, height) / 160}`}
        />
      </svg>
      {quad.map((p, i) => (
        <button
          key={i}
          type="button"
          aria-label={`${label}: góc ${CORNERS[i]} (dùng phím mũi tên để chỉnh)`}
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
