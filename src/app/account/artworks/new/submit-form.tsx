"use client";

import imageCompression from "browser-image-compression";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { finishSubmission, startSubmission } from "@/lib/artworks/actions";
import { MEDIUMS, THEMES } from "@/lib/artworks/schema";
import {
  DESCRIPTION_MAX,
  FANDOM_MAX,
  IMAGE_TYPES,
  MAX_IMAGE_SIDE,
  TITLE_MAX,
  submissionSchema,
} from "@/lib/artworks/submission";
import { browserSupabase } from "@/lib/supabase/browser";

type Step = "idle" | "compressing" | "uploading" | "checking";

const STEP_LABEL: Record<Step, string> = {
  idle: "Gửi tranh",
  compressing: "Đang thu nhỏ ảnh…",
  uploading: "Đang tải ảnh lên…",
  checking: "Đang kiểm tra ảnh…",
};

const TEXT_FIELDS = ["title", "theme", "medium", "fandom", "description", "confirmOwnWork"] as const;

export function SubmitForm({ fandoms }: { fandoms: string[] }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [step, setStep] = useState<Step>("idle");
  const [error, setError] = useState<string | null>(null);
  const [sentCode, setSentCode] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const busy = step !== "idle";

  // Free the preview's memory when it changes or the form goes away.
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  function pick(file: File | undefined) {
    setPreview(file && file.type in IMAGE_TYPES ? URL.createObjectURL(file) : null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    const data = new FormData(event.currentTarget);
    const picked = data.get("image");
    const fields: Record<string, string> = Object.fromEntries(TEXT_FIELDS.map((k) => [k, String(data.get(k) ?? "")]));

    if (!(picked instanceof File) || picked.size === 0) return setError("Em chưa chọn ảnh.");
    if (!(picked.type in IMAGE_TYPES)) return setError("Chỉ nhận ảnh JPG, PNG hoặc WebP.");
    // The text first, so a typo is reported before waiting for the picture. The server checks everything again.
    const early = submissionSchema.safeParse({ ...fields, imageType: picked.type, imageBytes: "1" });
    if (!early.success) return setError(early.error.issues[0].message);

    try {
      setStep("compressing");
      // On the main thread: the web worker would load the library from a CDN. A few seconds on a phone at most.
      const file = await imageCompression(picked, { maxWidthOrHeight: MAX_IMAGE_SIDE, maxSizeMB: 5, useWebWorker: false });

      setStep("uploading");
      const started = await startSubmission({ ...fields, imageType: file.type, imageBytes: String(file.size) });
      if ("error" in started) return setError(started.error);
      const supabase = browserSupabase();
      if (!supabase) return setError("Chưa gửi được, em thử lại sau ít phút nhé.");
      const upload = await supabase.storage
        .from("originals")
        .uploadToSignedUrl(started.path, started.token, file, { contentType: file.type });
      if (upload.error) return setError("Ảnh chưa tải lên được. Em kiểm tra mạng rồi gửi lại nhé.");

      setStep("checking");
      const finished = await finishSubmission(started.artworkId, file.type);
      if ("error" in finished) return setError(finished.error);
      setSentCode(finished.code);
    } catch {
      setError("Chưa gửi được. Em kiểm tra mạng rồi gửi lại nhé.");
    } finally {
      setStep("idle");
    }
  }

  function another() {
    formRef.current?.reset();
    setPreview(null);
    setDescription("");
    setSentCode(null);
  }

  if (sentCode) {
    return (
      <div role="status" className="mt-8 rounded-xl border border-ink/10 bg-white/60 p-5">
        <p className="font-semibold">Đã gửi tranh, đang chờ giáo viên duyệt.</p>
        <p className="mt-2 text-sm text-ink-soft">
          Mã tranh: <span className="font-mono">{sentCode}</span>. Khi được duyệt, tranh sẽ có trong triển lãm.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={another}
            className="rounded-full bg-accent px-6 py-3 font-semibold text-white transition hover:bg-accent/90"
          >
            Đăng tranh khác
          </button>
          <Link
            href="/account/artworks"
            className="rounded-full border border-ink/15 px-6 py-3 font-semibold transition hover:bg-wall-deep"
          >
            Xem tranh của em
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form ref={formRef} onSubmit={submit} className="mt-8 space-y-8" aria-busy={busy}>
      <div>
        <label htmlFor="image" className="block font-semibold">
          Ảnh bức tranh
        </label>
        <p id="image-hint" className="mt-1 text-sm text-ink-soft">
          Chụp hoặc scan cả bức tranh, thẳng và đủ sáng. Ảnh JPG, PNG hoặc WebP. Đừng để lộ tên, lớp, trường hay mặt
          người thật trong ảnh.
        </p>
        <input
          id="image"
          name="image"
          type="file"
          required
          accept={Object.keys(IMAGE_TYPES).join(",")}
          onChange={(e) => pick(e.target.files?.[0])}
          aria-describedby="image-hint"
          className="mt-2 block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-wall-deep file:px-4 file:py-2 file:font-semibold"
        />
        {preview && (
          // eslint-disable-next-line @next/next/no-img-element -- a local file the student just picked, not yet uploaded
          <img src={preview} alt="Ảnh em vừa chọn" className="mt-3 max-h-72 rounded-lg border border-ink/10" />
        )}
      </div>

      <div>
        <label htmlFor="title" className="block font-semibold">
          Tên tranh
        </label>
        <input
          id="title"
          name="title"
          required
          maxLength={TITLE_MAX}
          autoComplete="off"
          className="mt-2 w-full rounded-lg border border-ink/20 bg-white px-4 py-3 text-base"
        />
      </div>

      <fieldset>
        <legend className="font-semibold">Khu trưng bày</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {THEMES.map((t) => (
            <label key={t.id} className="cursor-pointer">
              <input type="radio" name="theme" value={t.id} required className="peer sr-only" />
              <span className="block rounded-full border-2 border-ink/10 px-4 py-2 text-sm peer-checked:border-accent peer-checked:font-semibold peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-accent">
                {t.label}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor="medium" className="block font-semibold">
          Vẽ bằng <span className="font-normal text-ink-soft">(không bắt buộc)</span>
        </label>
        <select
          id="medium"
          name="medium"
          defaultValue=""
          className="mt-2 w-full rounded-lg border border-ink/20 bg-white px-4 py-3 text-base"
        >
          <option value="">Không chọn</option>
          {MEDIUMS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="fandom" className="block font-semibold">
          Nhân vật từ <span className="font-normal text-ink-soft">(không bắt buộc)</span>
        </label>
        <p id="fandom-hint" className="mt-1 text-sm text-ink-soft">
          Tên game, anime hay truyện có nhân vật em vẽ. Chọn tên có sẵn nếu đúng, để tranh vào chung bộ sưu tập.
        </p>
        <input
          id="fandom"
          name="fandom"
          list="fandom-list"
          maxLength={FANDOM_MAX}
          autoComplete="off"
          aria-describedby="fandom-hint"
          className="mt-2 w-full rounded-lg border border-ink/20 bg-white px-4 py-3 text-base"
        />
        <datalist id="fandom-list">
          {fandoms.map((f) => (
            <option key={f} value={f} />
          ))}
        </datalist>
      </div>

      <div>
        <label htmlFor="description" className="block font-semibold">
          Giới thiệu bức tranh <span className="font-normal text-ink-soft">(không bắt buộc)</span>
        </label>
        <p id="description-hint" className="mt-1 text-sm text-ink-soft">
          Em vẽ gì, vẽ trong bao lâu, thích nhất chỗ nào. Không ghi email, số điện thoại hay đường link.
        </p>
        <textarea
          id="description"
          name="description"
          rows={4}
          maxLength={DESCRIPTION_MAX}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          aria-describedby="description-hint description-count"
          className="mt-2 w-full rounded-lg border border-ink/20 bg-white px-4 py-3 text-base"
        />
        <p id="description-count" className="mt-1 text-right text-xs text-ink-soft">
          {description.length}/{DESCRIPTION_MAX}
        </p>
      </div>

      <label className="flex items-start gap-3">
        <input type="checkbox" name="confirmOwnWork" required className="mt-1 size-5 shrink-0 accent-accent" />
        <span>
          Em là người vẽ bức tranh này và đồng ý chia sẻ tranh trên Mini Museum theo{" "}
          <Link href="/rules" className="underline underline-offset-2" target="_blank">
            quy định
          </Link>
          .
        </span>
      </label>

      {error && (
        <p role="alert" className="rounded-lg bg-accent-soft px-4 py-3 text-sm text-accent">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-full bg-accent px-6 py-3 font-semibold text-white transition hover:bg-accent/90 disabled:opacity-60"
      >
        {STEP_LABEL[step]}
      </button>
    </form>
  );
}
