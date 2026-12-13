"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { Sparkles } from "lucide-react";
import { askAssistantAction, type AssistantReply } from "@/lib/admin/assistant/actions";
import { QUESTION_MAX } from "@/lib/admin/assistant/form";

const PROVIDER = { gemini: "Gemini", claude: "Claude" } as const;

type Turn = { id: number; question: string; reply: AssistantReply | null };

/**
 * The questions asked on this page and their answers, newest last. Each question is answered on its own (the server
 * keeps no conversation); the list is only in this tab and is gone on reload.
 */
export function AssistantChat({ suggestions }: { suggestions: string[] }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState("");
  const [pending, startTransition] = useTransition();
  const nextId = useRef(0);

  function ask(text: string) {
    const q = text.trim();
    if (!q || pending) return;
    const id = nextId.current++;
    setTurns((t) => [...t, { id, question: q, reply: null }]);
    setQuestion("");
    startTransition(async () => {
      const reply = await askAssistantAction(q).catch(
        (): AssistantReply => ({ ok: false, error: "Mất kết nối với máy chủ, thử lại sau." }),
      );
      setTurns((t) => t.map((turn) => (turn.id === id ? { ...turn, reply } : turn)));
    });
  }

  return (
    <div className="mt-6">
      {turns.length === 0 && (
        <div>
          <p className="text-xs font-semibold text-ink-soft">Câu hỏi gợi ý</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => ask(s)}
                disabled={pending}
                className="rounded-full border border-ink/15 bg-white/70 px-3 py-1.5 text-left text-sm transition hover:bg-wall-deep disabled:opacity-50"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      <ol aria-live="polite" aria-label="Câu hỏi và câu trả lời" className="space-y-5">
        {turns.map((turn) => (
          <li key={turn.id} className="space-y-2">
            <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-ink px-4 py-2 text-sm text-white">
              {turn.question}
            </p>
            <Answer reply={turn.reply} />
          </li>
        ))}
      </ol>

      <form
        className="mt-6 flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          ask(question);
        }}
      >
        <textarea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              ask(question);
            }
          }}
          rows={2}
          maxLength={QUESTION_MAX}
          aria-label="Câu hỏi cho trợ lý"
          placeholder="Ví dụ: tuần này có bao nhiêu lượt xem?"
          className="min-h-12 flex-1 resize-y rounded-2xl border border-ink/15 bg-white px-4 py-2.5 text-sm"
        />
        <button
          type="submit"
          disabled={pending || question.trim().length === 0}
          className="rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/85 disabled:opacity-50"
        >
          Hỏi
        </button>
      </form>
      <p className="mt-1 text-[11px] text-ink-soft">Enter để gửi, Shift + Enter để xuống dòng.</p>
    </div>
  );
}

function Answer({ reply }: { reply: AssistantReply | null }) {
  if (!reply) {
    return (
      <p className="flex items-center gap-2 text-sm text-ink-soft">
        <Sparkles aria-hidden className="size-4 shrink-0 animate-pulse" /> Trợ lý đang đọc số liệu…
      </p>
    );
  }
  if (!reply.ok) {
    return <p className="max-w-[85%] rounded-2xl bg-accent-soft px-4 py-2 text-sm text-accent">{reply.error}</p>;
  }
  return (
    <div className="max-w-[85%] rounded-2xl rounded-bl-sm border border-ink/10 bg-white/70 px-4 py-3 text-sm">
      <p className="flex gap-2 leading-relaxed">
        <Sparkles aria-hidden className="mt-1 size-4 shrink-0 text-ink-soft" />
        <span className="whitespace-pre-line">{reply.text}</span>
      </p>
      <p className="mt-2 pl-6 text-[11px] text-ink-soft">
        {reply.sources.length > 0 && (
          <>
            Dựa trên:{" "}
            {reply.sources.map((s, i) => (
              <span key={s.href + s.title}>
                {i > 0 && " · "}
                <Link href={s.href} className="underline underline-offset-2">
                  {s.title}
                </Link>
              </span>
            ))}
            .{" "}
          </>
        )}
        AI ({PROVIDER[reply.provider]}) trả lời; mọi con số đã được đối chiếu với số liệu.
      </p>
    </div>
  );
}
