"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Mic, Pause, Sparkles, Trash2, Upload, Volume2 } from "lucide-react";
import { useSpeechSupported, utteranceIn } from "@/components/speech";
import {
  makeAiVoiceAction,
  saveNarrationAction,
  startAudioUploadAction,
  type NarrationState,
} from "@/lib/admin/narration/actions";
import { audioFileProblem, NARRATION_MAX } from "@/lib/admin/narration/form";
import type { NarrationEditor as Editor } from "@/lib/admin/narration/read";
import { VOICES, type VoiceId } from "@/lib/ai/providers";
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
export function NarrationEditor({ editor, voiceOn }: { editor: Editor; voiceOn: boolean }) {
  const [message, setMessage] = useState<NarrationState>({});
  return <Fields key={editor.base} editor={editor} voiceOn={voiceOn} message={message} onMessage={setMessage} />;
}

/**
 * The recording the commentary will have: the one saved, a file picked and not uploaded yet, the AI voice made for
 * these words (already in storage, 3D.8), the work's own (the student's voice, 3D.7), or none.
 */
type Audio =
  | { kind: "own"; url: string }
  | { kind: "saved"; path: string; url: string }
  | { kind: "new"; file: File; url: string }
  | { kind: "ai"; path: string; url: string; text: string; voice: VoiceId }
  | null;

function Fields({
  editor,
  voiceOn,
  message,
  onMessage,
}: {
  editor: Editor;
  /** The AI voice can be made on this site (a Gemini key is set). */
  voiceOn: boolean;
  message: NarrationState;
  onMessage: (m: NarrationState) => void;
}) {
  const { current } = editor;
  const [narration, setNarration] = useState(current.narration);
  const [narrationEn, setNarrationEn] = useState(current.narrationEn);
  const [audio, setAudio] = useState<Audio>(() => savedAudio(editor));
  const [fileProblem, setFileProblem] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [voicing, startVoicing] = useTransition();
  const [voice, setVoice] = useState<VoiceId>(VOICES[0].id);
  const [voiceProblem, setVoiceProblem] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const busy = pending || voicing;

  const dirty =
    narration.trim() !== current.narration.trim() ||
    narrationEn.trim() !== current.narrationEn.trim() ||
    audioKey(audio) !== audioKey(savedAudio(editor));

  const makeVoice = () =>
    startVoicing(async () => {
      setVoiceProblem(null);
      const replacing = audio?.kind === "ai" ? audio.path : "";
      const made = await makeAiVoiceAction(editor.work.code, narration, voice, replacing).catch(() => ({
        error: "Mất kết nối với máy chủ, thử lại sau.",
      }));
      if ("error" in made) return setVoiceProblem(made.error);
      setFileProblem(null);
      setAudio({ kind: "ai", path: made.path, url: made.url, text: narration.trim(), voice });
    });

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
      let audioPath = audio?.kind === "saved" || audio?.kind === "ai" ? audio.path : "";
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
      form.set("audioKind", audio?.kind ?? "");
      form.set("dropOwnAudio", !reset && !audio && editor.ownAudioUrl ? "1" : "");
      form.set("base", editor.base);
      form.set("reset", reset ? "1" : "");
      onMessage(await saveNarrationAction(form).catch(() => ({ error: "Mất kết nối với máy chủ, thử lại sau." })));
    });

  const ownButton = editor.ownAudioUrl && (
    <button
      type="button"
      className={SMALL}
      onClick={() => setAudio({ kind: "own", url: editor.ownAudioUrl })}
      disabled={busy}
    >
      <Mic aria-hidden className="size-3.5" /> Dùng bản thu của học sinh
    </button>
  );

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
          : "Tranh đang dùng thuyết minh gốc của nó (học sinh viết, hoặc nhập từ Drive). Lưu ở đây thì thay lời gốc."}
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
                : audio.kind === "ai"
                  ? `Giọng đọc AI (${voiceLabel(audio.voice)}). Nghe thử; bấm "Lưu thuyết minh" thì người xem nghe ` +
                    "giọng này."
                  : audio.kind === "own"
                    ? "Bản thu gốc của tranh, giọng học sinh tự giới thiệu. Người xem nghe bản này kể cả khi sửa lời " +
                      "bên dưới: nghe lại xem còn khớp với lời không."
                    : "File đang dùng."}
            </p>
            {audio.kind === "ai" && audio.text !== narration.trim() && (
              <p className="mb-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
                Lời tiếng Việt đã sửa sau khi tạo giọng đọc: giọng đọc này vẫn đọc lời cũ. Tạo lại nếu cần.
              </p>
            )}
            <audio controls preload="metadata" src={audio.url} className="w-full" aria-label="Nghe thử file ghi âm" />
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className={SMALL} onClick={() => fileInput.current?.click()} disabled={busy}>
                <Upload aria-hidden className="size-3.5" /> Chọn file khác
              </button>
              <button type="button" className={SMALL} onClick={() => setAudio(null)} disabled={busy}>
                <Trash2 aria-hidden className="size-3.5" />{" "}
                {audio.kind === "own" ? "Bỏ bản thu của học sinh" : "Bỏ file ghi âm"}
              </button>
              {audio.kind !== "saved" && current.audioPath && (
                <button type="button" className={SMALL} onClick={() => setAudio(savedAudio(editor))} disabled={busy}>
                  Giữ file cũ
                </button>
              )}
              {audio.kind !== "own" && ownButton}
            </div>
          </div>
        ) : (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" className={SMALL} onClick={() => fileInput.current?.click()} disabled={busy}>
              <Upload aria-hidden className="size-3.5" /> Chọn file ghi âm
            </button>
            {current.audioPath && (
              <button type="button" className={SMALL} onClick={() => setAudio(savedAudio(editor))} disabled={busy}>
                Giữ file cũ
              </button>
            )}
            {ownButton}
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
          <p role="alert" className="mt-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {fileProblem}
          </p>
        )}
        <AiVoice
          on={voiceOn}
          voice={voice}
          onVoice={setVoice}
          canMake={Boolean(narration.trim()) && !busy}
          voicing={voicing}
          problem={voiceProblem}
          onMake={makeVoice}
        />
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
          <p role="alert" className="mb-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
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
            disabled={busy || !dirty}
            className="rounded-full bg-accent px-5 py-2 font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
          >
            {pending ? "Đang lưu…" : "Lưu thuyết minh"}
          </button>
          {editor.own && (
            <button
              type="button"
              disabled={busy}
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

const voiceLabel = (id: VoiceId) => VOICES.find((v) => v.id === id)?.label.toLowerCase() ?? id;

/** Makes the AI voice (3D.8) from the Vietnamese words below, for the admin to hear before saving it. */
function AiVoice({
  on,
  voice,
  onVoice,
  canMake,
  voicing,
  problem,
  onMake,
}: {
  on: boolean;
  voice: VoiceId;
  onVoice: (v: VoiceId) => void;
  canMake: boolean;
  voicing: boolean;
  problem: string | null;
  onMake: () => void;
}) {
  return (
    <div className="mt-4 rounded-2xl border border-dashed border-ink/20 p-3">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Sparkles aria-hidden className="size-4" /> Giọng đọc AI
      </p>
      {on ? (
        <>
          <p className="mt-1 text-xs text-ink-soft">
            Không có bản ghi âm thì cho AI đọc lời tiếng Việt bên dưới thành file. Nghe thử trước, chưa lưu thì người
            xem chưa nghe thấy.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <label className="text-xs">
              Giọng{" "}
              <select
                value={voice}
                onChange={(e) => onVoice(e.target.value as VoiceId)}
                disabled={voicing}
                className="ml-1 rounded-full border border-ink/15 bg-white px-2 py-1 text-xs"
              >
                {VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className={SMALL} onClick={onMake} disabled={!canMake}>
              <Sparkles aria-hidden className="size-3.5" />
              {voicing ? "AI đang đọc…" : "Tạo giọng đọc AI"}
            </button>
          </div>
          {voicing && (
            <p role="status" className="mt-2 text-xs text-ink-soft">
              Lời dài thì mất khoảng nửa phút đến một phút.
            </p>
          )}
          {problem && (
            <p role="alert" className="mt-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
              {problem}
            </p>
          )}
        </>
      ) : (
        <p className="mt-1 text-xs text-ink-soft">Chưa bật trên trang này: cần khóa Gemini (GEMINI_API_KEY).</p>
      )}
    </div>
  );
}

function savedAudio({ current, ownAudioUrl, keepsOwnAudio }: Editor): Audio {
  if (current.audioPath) return { kind: "saved", path: current.audioPath, url: current.audioUrl };
  return ownAudioUrl && keepsOwnAudio ? { kind: "own", url: ownAudioUrl } : null;
}

/** Tells two choices apart: a picked file or a made voice always differs from what is saved. */
const audioKey = (audio: Audio) => (audio?.kind === "saved" ? audio.path : (audio?.kind ?? ""));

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
