"use client";

import { useActionState, useState } from "react";
import { ProfileAvatar } from "@/components/profile-avatar";
import { updateProfile, type ProfileFormState } from "@/lib/auth/actions";
import { AVATAR_ANIMALS, AVATAR_COLORS, BIO_MAX, DISPLAY_NAME_MAX, parseAvatar } from "@/lib/profile/fields";

type Fields = { displayName: string; bio: string; avatar: string };

export function ProfileForm({
  initial,
  approved,
  waiting,
}: {
  initial: Fields;
  approved: { displayName: string; bio: string };
  waiting: { displayName: boolean; bio: boolean };
}) {
  const [state, action, pending] = useActionState<ProfileFormState, FormData>(updateProfile, {});
  const values = { ...initial, ...state.values };
  const [animal, setAnimal] = useState(parseAvatar(values.avatar)!.animal);
  const [color, setColor] = useState(parseAvatar(values.avatar)!.color);
  const [bio, setBio] = useState(values.bio);

  return (
    <form action={action} className="mt-8 space-y-8">
      <input type="hidden" name="avatar" value={`${animal}:${color}`} />

      <fieldset>
        <legend className="font-semibold">Hình đại diện</legend>
        <div className="mt-3 flex items-center gap-4">
          <ProfileAvatar avatar={{ animal, color }} size={72} labelled />
          <p className="text-sm text-ink-soft">Chọn một con vật và một màu. Mini Museum không dùng ảnh chụp.</p>
        </div>
        <fieldset className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-6">
          <legend className="sr-only">Con vật</legend>
          {AVATAR_ANIMALS.map((a) => (
            <label key={a.id} className="cursor-pointer">
              <input
                type="radio"
                name="animal"
                value={a.id}
                checked={animal === a.id}
                onChange={() => setAnimal(a.id)}
                className="peer sr-only"
              />
              <span className="flex flex-col items-center gap-1 rounded-lg border-2 border-transparent p-1.5 text-xs text-ink-soft peer-checked:border-accent peer-checked:text-ink peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-accent">
                <ProfileAvatar avatar={{ animal: a.id, color }} size={40} />
                {a.label}
              </span>
            </label>
          ))}
        </fieldset>
        <fieldset className="mt-3 flex flex-wrap gap-2">
          <legend className="sr-only">Màu</legend>
          {AVATAR_COLORS.map((c) => (
            <label key={c.id} className="cursor-pointer">
              <input
                type="radio"
                name="color"
                value={c.id}
                checked={color === c.id}
                onChange={() => setColor(c.id)}
                className="peer sr-only"
              />
              <span className="flex items-center gap-1.5 rounded-full border-2 border-ink/10 px-3 py-1.5 text-sm peer-checked:border-accent peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-accent">
                <span aria-hidden className="size-4 rounded-full" style={{ backgroundColor: c.fg }} />
                {c.label}
              </span>
            </label>
          ))}
        </fieldset>
      </fieldset>

      <div>
        <label htmlFor="displayName" className="block font-semibold">
          Tên hiển thị
        </label>
        <p id="displayName-hint" className="mt-1 text-sm text-ink-soft">
          Biệt danh, không ghi họ tên đầy đủ, lớp, trường hay số điện thoại.
          {waiting.displayName && <> Đang chờ giáo viên duyệt; mọi người vẫn thấy “{approved.displayName}”.</>}
        </p>
        <input
          id="displayName"
          name="displayName"
          required
          minLength={2}
          maxLength={DISPLAY_NAME_MAX}
          autoComplete="off"
          defaultValue={values.displayName}
          aria-describedby="displayName-hint"
          className="mt-2 w-full rounded-lg border border-ink/20 bg-white px-4 py-3 text-base"
        />
      </div>

      <div>
        <label htmlFor="bio" className="block font-semibold">
          Giới thiệu ngắn <span className="font-normal text-ink-soft">(không bắt buộc)</span>
        </label>
        <p id="bio-hint" className="mt-1 text-sm text-ink-soft">
          Em thích vẽ gì, vẽ bằng gì. Không ghi email, số điện thoại hay đường link.
          {waiting.bio && <> Bản mới đang chờ giáo viên duyệt.</>}
        </p>
        <textarea
          id="bio"
          name="bio"
          rows={3}
          maxLength={BIO_MAX}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          aria-describedby="bio-hint bio-count"
          className="mt-2 w-full rounded-lg border border-ink/20 bg-white px-4 py-3 text-base"
        />
        <p id="bio-count" className="mt-1 text-right text-xs text-ink-soft">
          {bio.length}/{BIO_MAX}
        </p>
      </div>

      {state.error && (
        <p role="alert" className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
          {state.error}
        </p>
      )}
      {state.saved && (
        <p role="status" className="rounded-lg bg-wall-deep px-4 py-3 text-sm">
          Đã lưu hồ sơ.
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-full bg-accent px-6 py-3 font-semibold text-white transition hover:bg-accent/90 disabled:opacity-60"
      >
        {pending ? "Đang lưu…" : "Lưu hồ sơ"}
      </button>
    </form>
  );
}
