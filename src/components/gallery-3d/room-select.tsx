"use client";

import { useEffect, useRef, useState } from "react";
import type { RoomId } from "@/lib/gallery-3d/layout";

/** How long the arrow keys must rest on a room before going there. */
const KEY_SETTLE_MS = 900;

/**
 * The menu of rooms. A pick with the mouse or a finger goes there at once. A closed menu on Windows and Linux changes
 * at every arrow key, so a choice made with the keyboard waits until the keys rest (or Enter, or leaving the menu):
 * otherwise the visitor, and the group they lead, would be dragged through every room on the way.
 */
export function RoomSelect({
  value,
  onGo,
  className,
  children,
}: {
  value: RoomId;
  onGo: (id: RoomId) => void;
  className: string;
  children: React.ReactNode;
}) {
  const [pending, setPending] = useState<RoomId | null>(null);
  const byKey = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const go = (id: RoomId) => {
    clearTimeout(timer.current);
    setPending(null);
    if (id !== value) onGo(id);
  };
  const goPending = () => {
    if (pending !== null) go(pending);
  };
  return (
    <select
      value={pending ?? value}
      onPointerDown={() => (byKey.current = false)}
      onKeyDown={(e) => {
        byKey.current = true;
        if (e.key === "Enter") goPending();
      }}
      onChange={(e) => {
        const id = e.target.value;
        if (!byKey.current) return go(id);
        setPending(id);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => go(id), KEY_SETTLE_MS);
      }}
      onBlur={goPending}
      className={className}
    >
      {children}
    </select>
  );
}
