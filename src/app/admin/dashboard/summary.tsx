import { Suspense } from "react";
import { Sparkles } from "lucide-react";
import type { Fact, SummaryInput } from "@/lib/admin/stats/summary";
import { writtenSummary } from "@/lib/admin/stats/written";

const PROVIDER = { gemini: "Gemini", claude: "Claude" } as const;

/**
 * The statistics in words (P4.6): the facts, worked out by the server, always; above them a short paragraph the AI
 * wrote from those facts, when AI is on. The facts show at once; the paragraph streams in after, so the page never
 * waits on the AI.
 */
export function StatsSummary({ facts, input, aiOn }: { facts: Fact[]; input: SummaryInput; aiOn: boolean }) {
  return (
    <div className="rounded-2xl border border-ink/10 bg-white/70 p-4">
      {aiOn && (
        <Suspense
          fallback={
            <p className="flex items-center gap-2 text-sm text-ink-soft" aria-live="polite">
              <Sparkles aria-hidden className="size-4 shrink-0" /> AI đang viết tóm tắt…
            </p>
          }
        >
          <Written input={input} />
        </Suspense>
      )}
      <ul className={`space-y-1 text-sm ${aiOn ? "mt-3 border-t border-ink/10 pt-3" : ""}`}>
        {facts.map((f) => (
          <li key={f.id} className="flex gap-2">
            <span aria-hidden className="text-ink-soft">
              ·
            </span>
            {f.text}
          </li>
        ))}
      </ul>
    </div>
  );
}

async function Written({ input }: { input: SummaryInput }) {
  const written = await writtenSummary(input);
  if (!written) {
    return <p className="text-xs text-ink-soft">Chưa có đoạn tóm tắt của AI lúc này; các ý chính ở dưới.</p>;
  }
  return (
    <div>
      <p className="flex gap-2 leading-relaxed">
        <Sparkles aria-hidden className="mt-1 size-4 shrink-0 text-ink-soft" />
        <span>{written.text}</span>
      </p>
      <p className="mt-1 pl-6 text-[11px] text-ink-soft">
        AI ({PROVIDER[written.provider]}) viết lại từ các ý bên dưới; mọi con số đã được đối chiếu với số liệu.
      </p>
    </div>
  );
}
