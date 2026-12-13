"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Pause, Trash2, Upload, Volume2 } from "lucide-react";
import { useSpeechSupported, utteranceIn } from "@/components/speech";
import { saveNarrationAction, startAudioUploadAction, type NarrationState } from "@/lib/admin/narration/actions";
import { audioFileProblem, NARRATION_MAX } from "@/lib/admin/narration/form";
import type { NarrationEditor as Editor, NarrationFields } from "@/lib/admin/narration/read";
import { NARRATION_BUCKET } from "@/lib/artworks/buckets";
import { browserSupabase } from "@/lib/supabase/browser";

const FIELD = "mt-1 w-full rounded-lg border border-ink/20 bg-white px-3 py-2 text-sm";
const SMALL =
  "inline-flex items-center gap-1.5 rounded-full border border-ink/15 px-3 py-1.5 text-xs font-semibold transition " +
  "hover:bg-wall-deep disabled:opacity-40";

/**
 * One work's commentary (P3.7). Keeps the last save's message while the fields below start over from what the server
 * now has: after a save the page reloads its data, and `base` changes with it.
 */
export function NarrationEditor({ editor }: { editor: Editor }) {
  const [message, setMessage] = useState<NarrationState>({});
  return <Fields key={editor.base} editor={editor} message={message} onMessage={setMessage} />;
}

/** The recording the commentary will have: the one saved, a file picked and not uploaded yet, or none. */
type Audio = { kind: "saved"; path: string; url: string } | { kind: "new"; file: File; url: string } | null;

function Fields({
  editor,
  message,
  onMessage,
}: {
  editor: Editor;
  message: NarrationState;
  onMessage: (m: NarrationState) => void;
}) {
  const { current } = editor;
  const [narration, setNarration] = useState(current.narration);
  const [narrationEn, setNarrationEn] = useState(current.narrationEn);
  const [audio, setAudio] = useState<Audio>(savedAudio(current));
  const [fileProblem, setFileProblem] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);

  const dirty =
    narration.trim() !== current.narration.trim() ||
    narrationEn.trim() !== current.narrationEn.trim() ||
    (audio?.kind === "saved" ? audio.path : audio ? "new" : "") !== current.audioPath;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // A picked file plays from memory until it is saved; free that copy when another replaces it or the page closes.
  useEffect(() => {
    if (audio?.kind !== "new") return;
    return () => URL.revokeObjectURL(audio.url);
  }, [audio]);

  const pick = (file: File | undefined) => {
    if (!file) return;
    const problem = audioFileProblem(file);
    setFileProblem(problem);
    if (!problem) setAudio({ kind: "new", file, url: URL.createObjectURL(file) });
    if (fileInput.current) fileInput.current.value = "";
  };

  const save = (reset: boolean) =>
    startTransition(async () => {
      onMessage({});
      let audioPath = audio?.kind === "saved" ? audio.path : "";
      if (!reset && audio?.kind === "new") {
        const uploaded = await upload(editor.work.code, audio.file);
        if ("error" in uploaded) return onMessage({ error: uploaded.error });
        audioPath = uploaded.path;
      }
      const form = new FormData();
      form.set("code", editor.work.code);
      form.set("narration", reset ? "" : narration);
      form.set("narrationEn", reset ? "" : narrationEn);
      form.set("audioPath", reset ? "" : audioPath);
      form.set("base", editor.base);
      form.set("reset", reset ? "1" : "");
      onMessage(await saveNarrationAction(form).catch(() => ({ error: "Mất kết nối với máy chủ, thử lại sau." })));
    });

  return (
    <form
      className="mt-6 space-y-8"
      onSubmit={(e) => {
        e.preventDefault();
        save(false);
      }}
    >
      <p className="text-sm text-ink-soft">
        {editor.own
          ? "Thuyết minh này do admin sửa ở đây, thay cho thuyết minh gốc của tranh."
          : "Tranh đang dùng thuyết minh gốc của nó (học sinh viết, hoặc nhập từ Drive). Lưu ở đây thì thay bản gốc."}
      </p>

      <section aria-labelledby="narration-audio">
        <h3 id="narration-audio" className="font-display text-xl font-semibold">
          File ghi âm
        </h3>
        <p className="mt-1 text-sm text-ink-soft">
          Có file thì người xem nghe file này, ở trang tranh, tour và phòng 3D. MP3, M4A, AAC, OGG, WEBM hoặc WAV,
          tối đa 10 MB (MP3 khoảng 5 phút).
        </p>
        {audio ? (
          <div className="mt-3 rounded-2xl border border-ink/10 bg-white/70 p-3">
            <p className="mb-2 text-xs text-ink-soft">
              {audio.kind === "new"
                ? `File mới: ${audio.file.name}. Nghe thử; bấm "Lưu thuyết minh" thì file mới được tải lên.`
                : "File đang dùng."}
            </p>
            <audio controls preload="metadata" src={audio.url} className="w-full" aria-label="Nghe thử file ghi âm" />
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className={SMALL} onClick={() => fileInput.current?.click()} disabled={pending}>
                <Upload aria-hidden className="size-3.5" /> Chọn file khác
              </button>
              <button type="button" className={SMALL} onClick={() => setAudio(null)} disabled={pending}>
                <Trash2 aria-hidden className="size-3.5" /> Bỏ file ghi âm
              </button>
              {audio.kind === "new" && current.audioPath && (
                <button type="button" className={SMALL} onClick={() => setAudio(savedAudio(current))} disabled={pending}>
                  Giữ file cũ
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" className={SMALL} onClick={() => fileInput.current?.click()} disabled={pending}>
              <Upload aria-hidden className="size-3.5" /> Chọn file ghi âm
            </button>
            {current.audioPath && (
              <button type="button" className={SMALL} onClick={() => setAudio(savedAudio(current))} disabled={pending}>
                Giữ file cũ
              </button>
            )}
          </div>
        )}
        <input
          ref={fileInput}
          type="file"
          accept="audio/*"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => pick(e.target.files?.[0])}
        />
        {fileProblem && (
          <p role="alert" className="mt-2 rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">
            {fileProblem}
          </p>
        )}
      </section>

      <section aria-labelledby="narration-text">
        <h3 id="narration-text" className="font-display text-xl font-semibold">
          Lời thuyết minh
        </h3>
        <p className="mt-1 text-sm text-ink-soft">
          Hiện dưới tranh và làm phụ đề trong phòng 3D. Không có file ghi âm thì trình duyệt của người xem đọc lời này.
        </p>
        <label className="mt-3 block text-sm">
          Tiếng Việt
          <textarea
            rows={6}
            maxLength={NARRATION_MAX}
            value={narration}
            onChange={(e) => setNarration(e.target.value)}
            className={FIELD}
          />
        </label>
        <SpeakButton lang="vi" text={narration} />
        <label className="mt-4 block text-sm">
          Tiếng Anh <span className="text-ink-soft">(khi người xem chọn EN; để trống thì dùng lời tiếng Việt)</span>
          <textarea
            rows={4}
            maxLength={NARRATION_MAX}
            value={narrationEn}
            onChange={(e) => setNarrationEn(e.target.value)}
            className={FIELD}
          />
        </label>
        <SpeakButton lang="en" text={narrationEn} />
      </section>

      <div className="sticky bottom-0 -mx-4 border-t border-ink/10 bg-wall/95 px-4 py-3 backdrop-blur">
        {message.error && (
          <p role="alert" className="mb-2 rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent">
            {message.error}
          </p>
        )}
        {message.saved && (
          <p role="status" className="mb-2 rounded-lg bg-wall-deep px-3 py-2 text-sm">
            {message.saved}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={pending || !dirty}
            className="rounded-full bg-accent px-5 py-2 font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
          >
            {pending ? "Đang lưu…" : "Lưu thuyết minh"}
          </button>
          {editor.own && (
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                if (window.confirm("Bỏ thuyết minh sửa ở đây và dùng lại thuyết minh gốc của tranh?")) save(true);
              }}
              className={SMALL}
            >
              Dùng lại thuyết minh gốc
            </button>
          )}
          {dirty && !pending && <span className="text-xs text-ink-soft">Có thay đổi chưa lưu.</span>}
        </div>
      </div>
    </form>
  );
}

function savedAudio(fields: NarrationFields): Audio {
  return fields.audioPath ? { kind: "saved", path: fields.audioPath, url: fields.audioUrl } : null;
}

/** Uploads a picked file straight to storage, through a signed link the server makes for one new path. */
async function upload(code: string, file: File): Promise<{ path: string } | { error: string }> {
  const started = await startAudioUploadAction(code, { type: file.type, size: file.size }).catch(() => ({
    error: "Mất kết nối với máy chủ, thử lại sau.",
  }));
  if ("error" in started) return started;
  const supabase = browserSupabase();
  if (!supabase) return { error: "Chưa tải file lên được, thử lại sau ít phút." };
  const { error } = await supabase.storage
    .from(NARRATION_BUCKET)
    .uploadToSignedUrl(started.path, started.token, file, { contentType: file.type });
  if (error) return { error: "Chưa tải file lên được (mạng chậm hoặc file lỗi), thử lại." };
  return { path: started.path };
}

/** Reads the text with this browser's voice: roughly what a visitor without a recording hears. */
function SpeakButton({ lang, text }: { lang: "vi" | "en"; text: string }) {
  const supported = useSpeechSupported();
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);
  if (!supported) return null;

  const toggle = () => {
    const synth = window.speechSynthesis;
    synth.cancel();
    if (speaking) return setSpeaking(false);
    const utterance = utteranceIn(lang, text);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    synth.speak(utterance);
    setSpeaking(true);
  };
  return (
    <button type="button" className={`${SMALL} mt-2`} onClick={toggle} disabled={!text.trim()} aria-pressed={speaking}>
      {speaking ? <Pause aria-hidden className="size-3.5" /> : <Volume2 aria-hidden className="size-3.5" />}
      {speaking ? "Dừng" : "Nghe thử giọng máy đọc"}
    </button>
  );
}
