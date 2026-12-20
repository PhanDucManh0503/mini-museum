"use client";

import { Sparkles, TriangleExclamationPoint } from "lucide-react";
import { useEffect, useState } from "react";
import type { AiNote } from "@/lib/admin/review/ai";
import { mediumLabel, type Medium } from "@/lib/artworks/mediums";
import type { ThemeId } from "@/lib/artworks/schema";
import { sectionLabel, type Section } from "@/lib/artworks/sections";

/**
 * The AI's look at a work in the review queue (P4.3). Shown from what was kept; when there is none yet and AI is on,
 * the page asks for one. Works are asked for one after another, so a long queue does not send many calls at once
 * (free tiers allow only a few a minute), and the admin can decide on other works meanwhile.
 */

let line: Promise<unknown> = Promise.resolve();

function inLine<T>(job: () => Promise<T>): Promise<T> {
  const next = line.then(job, job);
  line = next.catch(() => undefined);
  return next;
}

async function askForNote(artworkId: string): Promise<AiNote | null> {
  const response = await fetch("/api/admin/ai-check", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ artworkId }),
  });
  if (!response.ok) return null;
  const body = (await response.json()) as { note?: AiNote };
  return body.note ?? null;
}

type Shown = AiNote | "asking" | "failed" | null;

const BOX = "border-ink/10 bg-white/60";

export function AiNoteBox({
  artworkId,
  kept,
  canAsk,
  chosenTheme,
  sections,
  mediums,
}: {
  artworkId: string;
  kept: AiNote | null;
  /** AI is on for this site. */
  canAsk: boolean;
  /** The section the student picked, to point out when the AI sees another. */
  chosenTheme: ThemeId;
  /** For the sections' and mediums' names. */
  sections: Section[];
  mediums: Medium[];
}) {
  const [shown, setShown] = useState<Shown>(kept ?? (canAsk ? "asking" : null));

  useEffect(() => {
    if (kept || !canAsk) return;
    let live = true;
    inLine(() => (live ? askForNote(artworkId) : Promise.resolve(null))).then(
      (note) => live && setShown(note ?? "failed"),
      () => live && setShown("failed"),
    );
    return () => {
      live = false;
    };
  }, [artworkId, kept, canAsk]);

  if (shown === null) return null;
  if (shown === "asking" || shown === "failed") {
    return (
      <p className="mt-4 flex items-center gap-2 text-sm text-ink-soft" aria-live="polite">
        <Sparkles aria-hidden className="size-4 shrink-0" />
        {shown === "asking" ? "AI đang xem tranh…" : "AI chưa xem được tranh này. Tải lại trang để thử lại."}
      </p>
    );
  }

  const warn = shown.state === "flagged" || shown.state === "refused";
  const suggestion = shown.state === "flagged" || shown.state === "fine" ? shown.suggestion : undefined;
  return (
    <div
      aria-live="polite"
      className={`mt-4 rounded-lg border p-3 text-sm ${warn ? "border-amber-600/40 bg-amber-50" : BOX}`}
    >
      <p className={`flex items-start gap-2 ${warn ? "font-semibold text-amber-900" : "text-ink-soft"}`}>
        {warn ? (
          <TriangleExclamationPoint aria-hidden className="mt-0.5 size-4 shrink-0" />
        ) : (
          <Sparkles aria-hidden className="mt-0.5 size-4 shrink-0" />
        )}
        <span>
          {shown.state === "flagged" && <>AI: cần xem kỹ. {shown.reason ?? "AI không nói lý do."}</>}
          {shown.state === "refused" && <>AI: cần xem kỹ. Bộ lọc an toàn của AI không chịu xem tranh này.</>}
          {shown.state === "fine" && <>AI không thấy gì cần chú ý.</>}
          {shown.state === "unusable" && <>AI không trả lời được cho tranh này.</>}
        </span>
      </p>
      {suggestion && (
        <p className="mt-1 pl-6 text-ink-soft">
          AI đoán: khu {sectionLabel(sections, suggestion.theme)}
          {suggestion.medium && <>, {mediumLabel(mediums, suggestion.medium).toLowerCase()}</>}
          {suggestion.fandom && <>, nhân vật từ {suggestion.fandom}</>}.
          {suggestion.theme !== chosenTheme && <> Học sinh chọn khu {sectionLabel(sections, chosenTheme)}.</>}
        </p>
      )}
      <p className="mt-1 pl-6 text-xs text-ink-soft">Chỉ là gợi ý, người duyệt quyết định.</p>
    </div>
  );
}
