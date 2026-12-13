"use client";

import imageCompression from "browser-image-compression";
import { useRef, useState, useTransition } from "react";
import type { ArtworkSuggestion } from "@/lib/ai";
import {
  helpWithIntroduction,
  suggestFromPicture,
  type DescriptionHelp,
  type PictureSuggestionResult,
} from "@/lib/artworks/ai-actions";
import { mediumLabel, themeLabel } from "@/lib/artworks/schema";
import { DESCRIPTION_MAX } from "@/lib/artworks/submission";

/**
 * The AI in the upload and edit forms (P4.2, P4.5): suggestions the student reads and picks from. Nothing is written
 * into a field until they press a button, and they can still change it before sending. Server side:
 * src/lib/artworks/ai-actions.ts.
 */

const SMALL = "rounded-full border border-ink/15 px-3 py-1 text-sm font-semibold transition hover:bg-wall-deep disabled:opacity-60";
const MAYBE_WRONG = "AI chỉ gợi ý và có thể sai. Em xem lại rồi quyết định nhé.";

/** The form the element sits in, to read or fill its fields. */
function formOf(el: HTMLElement | null): HTMLFormElement | null {
  return el?.closest("form") ?? null;
}

function field(form: HTMLFormElement, name: string): HTMLInputElement | HTMLSelectElement | null {
  const el = form.elements.namedItem(name);
  return el instanceof HTMLInputElement || el instanceof HTMLSelectElement ? el : null;
}

type PictureState = { status: "idle" } | { status: "looking" } | { status: "done"; result: PictureSuggestionResult };

/**
 * Asks for a suggestion when the student picks a picture: a 1024 px copy goes to the server, which asks the AI.
 * `look` is called from the file field's change handler; a newer pick replaces an older answer still on its way.
 */
export function usePictureSuggestion() {
  const [state, setState] = useState<PictureState>({ status: "idle" });
  const latest = useRef(0);

  async function look(file: File | undefined) {
    const id = ++latest.current;
    if (!file) return setState({ status: "idle" });
    setState({ status: "looking" });
    let result: PictureSuggestionResult;
    try {
      const small = await imageCompression(file, {
        maxWidthOrHeight: 1024,
        maxSizeMB: 0.4,
        fileType: "image/jpeg",
        useWebWorker: false,
      });
      const form = new FormData();
      form.set("picture", small, "picture.jpg");
      result = await suggestFromPicture(form);
    } catch {
      result = { note: "AI chưa gợi ý được cho ảnh này. Em tự điền nhé." };
    }
    if (id === latest.current) setState({ status: "done", result });
  }

  return { state, look };
}

/** What the AI suggests for the picked picture, each with its own "Dùng" button, and one for all. */
export function PictureSuggestionBox({ state }: { state: PictureState }) {
  const box = useRef<HTMLDivElement>(null);
  const [used, setUsed] = useState<Set<string>>(new Set());

  if (state.status === "idle") return null;
  if (state.status === "looking") {
    return (
      <p role="status" className="mt-3 rounded-lg bg-wall-deep px-4 py-3 text-sm text-ink-soft">
        AI đang xem tranh để gợi ý tên, khu và chất liệu…
      </p>
    );
  }
  if ("off" in state.result) return null;
  if ("note" in state.result) {
    return (
      <p role="status" className="mt-3 rounded-lg bg-wall-deep px-4 py-3 text-sm text-ink-soft">
        {state.result.note}
      </p>
    );
  }

  const s: ArtworkSuggestion = state.result.suggestion;
  const rows = [
    { key: "title", label: "Tên tranh", value: s.title, shown: s.title },
    { key: "theme", label: "Khu", value: s.theme, shown: themeLabel(s.theme) },
    s.medium && { key: "medium", label: "Vẽ bằng", value: s.medium, shown: mediumLabel(s.medium) },
    s.fandom && { key: "fandom", label: "Nhân vật từ", value: s.fandom, shown: s.fandom },
  ].filter((r): r is { key: string; label: string; value: string; shown: string } => Boolean(r));

  function use(keys: string[]) {
    const form = formOf(box.current);
    if (!form) return;
    for (const r of rows.filter((row) => keys.includes(row.key))) {
      if (r.key === "theme") {
        const radio = form.querySelector<HTMLInputElement>(`input[name="theme"][value="${CSS.escape(r.value)}"]`);
        if (radio) radio.checked = true;
      } else {
        const el = field(form, r.key);
        if (el) el.value = r.value;
      }
    }
    setUsed((prev) => new Set([...prev, ...keys]));
  }

  return (
    <div ref={box} role="status" className="mt-3 rounded-xl border border-accent/30 bg-white/70 p-4 text-sm">
      <p className="font-semibold">AI gợi ý</p>
      <dl className="mt-2 space-y-2">
        {rows.map((r) => (
          <div key={r.key} className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <dt className="text-ink-soft">{r.label}:</dt>
            <dd className="min-w-0 flex-1 font-semibold">{r.shown}</dd>
            <dd>
              <button type="button" onClick={() => use([r.key])} disabled={used.has(r.key)} className={SMALL}>
                {used.has(r.key) ? "Đã dùng" : "Dùng"}
              </button>
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => use(rows.map((r) => r.key))}
          disabled={rows.every((r) => used.has(r.key))}
          className={SMALL}
        >
          Dùng tất cả
        </button>
        <span className="text-xs text-ink-soft">{MAYBE_WRONG}</span>
      </div>
    </div>
  );
}

/** Two buttons under the introduction: fix the spelling of what the student wrote, or suggest ways to start it. */
export function DescriptionHelpBox({
  description,
  setDescription,
}: {
  description: string;
  setDescription: (text: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [pending, startTransition] = useTransition();
  const [answer, setAnswer] = useState<DescriptionHelp | null>(null);

  function ask(kind: "fix" | "ideas") {
    const form = formOf(box.current);
    if (!form) return;
    const theme = form.querySelector<HTMLInputElement>('input[name="theme"]:checked')?.value ?? "";
    const fields = {
      kind,
      title: field(form, "title")?.value ?? "",
      theme,
      medium: field(form, "medium")?.value ?? "",
      fandom: field(form, "fandom")?.value ?? "",
      description,
    };
    setAnswer(null);
    startTransition(async () => {
      try {
        setAnswer(await helpWithIntroduction(fields));
      } catch {
        setAnswer({ error: "AI đang bận, em thử lại sau ít phút nhé." });
      }
    });
  }

  function add(idea: string) {
    const next = description.trim() ? `${description.trimEnd()}\n${idea}` : idea;
    setDescription(next.slice(0, DESCRIPTION_MAX));
  }

  return (
    <div ref={box} className="mt-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => ask("fix")} disabled={pending || !description.trim()} className={SMALL}>
          AI sửa chính tả
        </button>
        <button type="button" onClick={() => ask("ideas")} disabled={pending} className={SMALL}>
          AI gợi ý câu mở đầu
        </button>
      </div>

      {pending && (
        <p role="status" className="mt-2 text-sm text-ink-soft">
          AI đang đọc…
        </p>
      )}
      {answer && "error" in answer && (
        <p role="status" className="mt-2 rounded-lg bg-wall-deep px-4 py-3 text-sm">
          {answer.error}
        </p>
      )}
      {answer && "text" in answer && (
        <div role="status" className="mt-2 rounded-xl border border-accent/30 bg-white/70 p-4 text-sm">
          {answer.unchanged ? (
            <p>AI không thấy lỗi chính tả nào.</p>
          ) : (
            <>
              <p className="font-semibold">Bản AI đã sửa chính tả</p>
              <p className="mt-2 whitespace-pre-line">{answer.text}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDescription(answer.text);
                    setAnswer(null);
                  }}
                  className={SMALL}
                >
                  Dùng bản đã sửa
                </button>
                <button type="button" onClick={() => setAnswer(null)} className={SMALL}>
                  Giữ bản của em
                </button>
              </div>
            </>
          )}
          <p className="mt-2 text-xs text-ink-soft">{MAYBE_WRONG}</p>
        </div>
      )}
      {answer && "ideas" in answer && (
        <div role="status" className="mt-2 rounded-xl border border-accent/30 bg-white/70 p-4 text-sm">
          <p className="font-semibold">Câu mở đầu AI gợi ý</p>
          <p className="mt-1 text-xs text-ink-soft">Chỗ “…” là phần chỉ em biết: em tự viết tiếp cho đúng ý mình.</p>
          <ul className="mt-2 space-y-2">
            {answer.ideas.map((idea) => (
              <li key={idea} className="flex flex-wrap items-start gap-x-3 gap-y-1">
                <span className="min-w-0 flex-1">{idea}</span>
                <button type="button" onClick={() => add(idea)} className={SMALL}>
                  Thêm vào
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-ink-soft">{MAYBE_WRONG}</p>
        </div>
      )}
    </div>
  );
}
