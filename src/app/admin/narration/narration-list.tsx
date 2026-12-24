"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { FileAudio, MessageSquareOff, MessageSquareText } from "lucide-react";
import type { NarrationWork } from "@/lib/admin/narration/read";
import { normalizeForSearch } from "@/lib/artworks/search";

const HAS = {
  audio: { label: "Có file ghi âm", Icon: FileAudio, className: "bg-emerald-50 text-emerald-900 border-emerald-200" },
  text: { label: "Chỉ có lời (máy tự đọc)", Icon: MessageSquareText, className: "bg-wall-deep text-ink border-ink/10" },
  none: { label: "Chưa có thuyết minh", Icon: MessageSquareOff, className: "bg-amber-50 text-amber-950 border-amber-300" },
} as const;

/** On a phone only the icon shows, so each kind has its own. */
function HasBadge({ has }: { has: NarrationWork["has"] }) {
  const { label, Icon, className } = HAS[has];
  return (
    <span className={`flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs ${className}`}>
      <Icon aria-hidden className="size-3.5" />
      <span className="max-sm:sr-only">{label}</span>
    </span>
  );
}

/** Every work on show with what commentary it has; a search by title, code, artist or section. */
export function NarrationList({ works }: { works: NarrationWork[] }) {
  const [query, setQuery] = useState("");
  const shown = useMemo(() => {
    const q = normalizeForSearch(query);
    if (!q) return works;
    return works.filter((w) =>
      normalizeForSearch(`${w.title} ${w.code} ${w.artist} ${w.section}`).includes(q),
    );
  }, [query, works]);
  const count = (has: NarrationWork["has"]) => works.filter((w) => w.has === has).length;

  return (
    <div className="mt-6">
      <p className="text-sm">
        {works.length} tranh đang triển lãm: {count("audio")} có file ghi âm, {count("text")} chỉ có lời,{" "}
        {count("none")} chưa có thuyết minh.
      </p>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Tìm tranh theo tên, mã, người vẽ hoặc khu"
        placeholder="Tìm theo tên, mã, người vẽ hoặc khu"
        className="mt-3 w-full rounded-lg border border-ink/20 bg-white px-3 py-2 text-sm"
      />
      <ul className="mt-4 divide-y divide-ink/10 rounded-2xl border border-ink/10 bg-white/70" aria-label="Các tranh">
        {shown.length === 0 && <li className="p-4 text-sm text-ink-soft">Không có tranh nào khớp.</li>}
        {shown.map((w) => (
          <li key={w.code}>
            <Link
              href={`/admin/narration?ma=${w.code}`}
              className="flex items-center gap-3 p-3 transition hover:bg-wall-deep/60"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- a small admin thumbnail */}
              <img src={w.thumbUrl} alt="" className="size-12 shrink-0 rounded border border-ink/10 bg-wall-deep object-contain" />
              <span className="min-w-0 flex-1 text-sm">
                <span className="block truncate font-semibold">{w.title}</span>
                <span className="block truncate text-xs text-ink-soft">
                  {w.artist} · {w.section} · mã {w.code}
                  {w.source === "catalog" ? " · nhập từ Drive" : ""}
                </span>
              </span>
              <HasBadge has={w.has} />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
