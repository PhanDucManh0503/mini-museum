"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Shuffle, Users } from "lucide-react";
import { AvatarPreview } from "@/components/gallery-3d/avatar-preview";
import { EMOTES, type Emote } from "@/components/gallery-3d/live-visitors";
import { useCanLeadGroups, type GroupRole, type GroupStatus } from "@/components/gallery-3d/group-tour";
import { cleanGroupCode, isGroupCode, newGroupCode } from "@/lib/gallery-3d/group";
import { T } from "@/components/i18n/t";
import { useLang, useT } from "@/components/i18n/use-lang";
import { AVATARS, avatarLabel, avatarThumb, type AvatarId } from "@/lib/gallery-3d/avatars";

/** The panel for visiting together: who else is in the room, emotes, and touring as a group (group-tour.ts). */

/**
 * Visiting together: how many people are in this room; open it for your name, emotes, and to turn it off.
 * Turning it off leaves the room's channel, so you neither see others nor are seen.
 */
export function LivePanel({
  on,
  connected,
  others,
  name,
  avatar,
  picked,
  onPick,
  onToggle,
  onEmote,
  group,
  groupStatus,
  followers,
  onGroup,
  strayed,
  onRejoin,
}: {
  on: boolean;
  connected: boolean;
  others: number;
  name: string;
  /** The character others see this visitor as. */
  avatar: AvatarId;
  /** Chosen by the visitor (otherwise given at random). */
  picked: boolean;
  onPick: (id: AvatarId | null) => void;
  onToggle: () => void;
  onEmote: (emoji: Emote) => boolean;
  group: GroupRole | null;
  groupStatus: GroupStatus;
  followers: number;
  onGroup: (group: GroupRole | null) => void;
  /** Following a group, but gone somewhere by themselves since the leader's last move. */
  strayed: boolean;
  onRejoin: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const [sent, setSent] = useState<Emote | null>(null);
  const sentTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(sentTimer.current), []);

  const t = useT();
  const lang = useLang();
  const alone = strayed && group?.kind === "follow" && groupStatus === "on";
  const label = group
    ? alone
      ? t("Đang xem riêng", "On your own")
      : groupLabel(group, groupStatus, followers, t)
    : !on
    ? t("Không hiện người xem khác", "Other visitors hidden")
    : !connected
      ? t("Đang kết nối…", "Connecting…")
      : others === 0
        ? t("Chưa có ai khác đang xem khu này", "No one else visiting this section")
        : t(`${others + 1} người đang xem khu này`, `${others + 1} people visiting this section`);
  const emote = (emoji: Emote) => {
    if (!onEmote(emoji)) return;
    setSent(emoji);
    clearTimeout(sentTimer.current);
    sentTimer.current = setTimeout(() => setSent(null), 1500);
  };

  return (
    // Above the minimap, which its list can reach down to on short screens.
    <div className="absolute left-2.5 top-12 z-10 sm:left-4 sm:top-16 [@media(max-height:500px)]:top-12">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white/85 px-2.5 py-1.5 text-xs font-medium shadow-sm backdrop-blur hover:bg-white sm:px-3 sm:text-sm"
      >
        <Users aria-hidden className={`size-4 ${on && connected && others > 0 ? "text-accent" : "text-ink-soft"}`} />
        {/* On phones the button beside it needs the room. */}
        <span className={alone ? "max-sm:sr-only" : undefined}>{label}</span>
      </button>
      {alone && (
        <button
          type="button"
          onClick={onRejoin}
          className="ml-1.5 whitespace-nowrap rounded-full bg-accent px-2.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-accent/90 sm:px-3 sm:text-sm"
        >
          <T vi="Quay lại nhóm" en="Back to the group" />
        </button>
      )}
      {open && (
        <div className="mt-2 max-h-[calc(100dvh-12rem)] w-[min(86vw,19rem)] overflow-y-auto rounded-2xl bg-white/95 p-3 text-sm shadow-lg backdrop-blur">
          <p className="text-ink-soft">
            <T
              vi="Ai đang mở phòng tranh cùng khu sẽ thấy nhau đi lại, có tên trên đầu. Các nhân vật không có tên (đứng xem tranh, đi dạo) là người mẫu của phòng tranh, không phải người thật."
              en="Everyone in the same section of the gallery sees each other walk around, with a name above their head. The figures without a name (looking at works, strolling) are part of the gallery, not real people."
            />
            {on && (
              <>
                {" "}
                <T vi="Bạn là" en="You are" /> <span className="font-semibold text-ink">{name}</span>.
              </>
            )}
          </p>
          <div className="mt-2 flex items-center gap-2 rounded-xl bg-wall-deep/60 p-1.5">
            <Image src={avatarThumb(avatar)} alt="" width={44} height={44} className="size-11 shrink-0" unoptimized />
            <p className="min-w-0 flex-1 text-xs leading-snug text-ink-soft">
              {on ? <T vi="Mọi người thấy bạn là" en="Others see you as" /> : <T vi="Nhân vật của bạn" en="Your character" />}
              <br />
              <span className="font-semibold text-ink">{avatarLabel(avatar, lang)}</span>
              {!picked && <T vi=" (ngẫu nhiên)" en=" (random)" />}
            </p>
            <button
              type="button"
              onClick={() => setPicking((v) => !v)}
              aria-expanded={picking}
              className="shrink-0 rounded-full bg-white px-2.5 py-1 text-xs font-semibold shadow-sm hover:bg-wall"
            >
              {picking ? <T vi="Xong" en="Done" /> : <T vi="Đổi" en="Change" />}
            </button>
          </div>
          {picking && (
            <div className="mt-2">
              <AvatarPreview
                avatar={avatar}
                label={t(`Nhân vật của bạn: ${avatarLabel(avatar, lang)}`, `Your character: ${avatarLabel(avatar, lang)}`)}
              />
              <p className="mb-1.5 mt-1 text-[11px] leading-snug text-ink-soft">
                <T
                  vi="Muốn thấy mình đi lại trong phòng: bấm nút hình người ở thanh dưới (phím V) để nhìn từ sau lưng."
                  en="To see yourself walk around the room: press the person button at the bottom (or V) to view from behind."
                />
              </p>
              <div className="grid grid-cols-5 gap-1" role="radiogroup" aria-label={t("Chọn nhân vật", "Choose a character")}>
                {AVATARS.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    role="radio"
                    aria-checked={picked && a.id === avatar}
                    aria-label={avatarLabel(a.id, lang)}
                    title={avatarLabel(a.id, lang)}
                    onClick={() => onPick(a.id)}
                    className={`rounded-lg p-0.5 hover:bg-wall-deep ${picked && a.id === avatar ? "bg-accent-soft ring-2 ring-accent" : ""}`}
                  >
                    <Image src={avatarThumb(a.id)} alt="" width={44} height={44} className="size-11" unoptimized />
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onPick(null)}
                aria-pressed={!picked}
                className={`mt-1.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold hover:bg-wall-deep ${!picked ? "bg-accent-soft" : ""}`}
              >
                <Shuffle aria-hidden className="size-3.5" /> <T vi="Để máy chọn ngẫu nhiên" en="Pick one at random" />
              </button>
            </div>
          )}
          {on && (
            <div className="mt-2 flex items-center gap-1" role="group" aria-label={t("Gửi biểu cảm cho mọi người", "Send a reaction to everyone")}>
              {EMOTES.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => emote(e)}
                  disabled={!connected}
                  aria-label={t(`Gửi ${e}`, `Send ${e}`)}
                  className="rounded-full p-1.5 text-xl leading-none hover:bg-wall-deep disabled:opacity-40"
                >
                  {e}
                </button>
              ))}
              {sent && <span className="ml-1 text-xs text-ink-soft">{t(`Đã gửi ${sent}`, `Sent ${sent}`)}</span>}
            </div>
          )}
          <label className="mt-2 flex cursor-pointer items-center gap-2 text-ink-soft">
            <input type="checkbox" checked={on} onChange={onToggle} className="size-4 accent-accent" />
            <T vi="Tham quan cùng mọi người" en="Visit together with others" />
          </label>
          <GroupSection group={group} status={groupStatus} followers={followers} onGroup={onGroup} />
        </div>
      )}
    </div>
  );
}

function groupLabel(group: GroupRole, status: GroupStatus, followers: number, t: (vi: string, en: string) => string) {
  if (group.kind === "lead") {
    if (status !== "on") return t(`Đang kết nối nhóm ${group.code}…`, `Connecting group ${group.code}…`);
    return t(`Nhóm ${group.code} · ${followers} người theo`, `Group ${group.code} · ${followers} following`);
  }
  if (status === "no-leader") return t("Nhóm đã kết thúc", "The group has ended");
  if (status === "connecting") return t(`Đang vào nhóm ${group.code}…`, `Joining group ${group.code}…`);
  return t(`Đang theo nhóm ${group.code}`, `Following group ${group.code}`);
}

/**
 * Visiting as a group (3D.13): a teacher leads one (and reads its code out to the class); anyone types a code to
 * follow. The code box takes digits only and is never shown to anyone else.
 */
function GroupSection({
  group,
  status,
  followers,
  onGroup,
}: {
  group: GroupRole | null;
  status: GroupStatus;
  followers: number;
  onGroup: (group: GroupRole | null) => void;
}) {
  const t = useT();
  const canLead = useCanLeadGroups();
  const [typed, setTyped] = useState("");
  const button = "rounded-full px-3 py-1 text-xs font-semibold";

  return (
    <div className="mt-3 border-t border-ink/10 pt-2.5">
      <p className="font-semibold">
        <T vi="Tham quan theo nhóm" en="Visit as a group" />
      </p>
      {!group && (
        <>
          <p className="mt-0.5 text-xs text-ink-soft">
            {canLead ? (
              <T
                vi="Thầy cô dẫn, cả nhóm cùng sang phòng, tới tranh và nghe thuyết minh."
                en="You lead; the whole group moves to the same rooms and works and hears the same narration."
              />
            ) : (
              <T
                vi="Nhập mã thầy cô đọc để cùng cả nhóm sang phòng, tới tranh và nghe thuyết minh."
                en="Type the code your teacher reads out to move to the same rooms and works and hear the same narration as the group."
              />
            )}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {canLead && (
              <button
                type="button"
                onClick={() => onGroup({ kind: "lead", code: newGroupCode(secureRandom) })}
                className={`${button} bg-accent text-white hover:bg-accent/90`}
              >
                <T vi="Dẫn nhóm" en="Lead a group" />
              </button>
            )}
            <form
              className="flex items-center gap-1"
              onSubmit={(e) => {
                e.preventDefault();
                if (isGroupCode(typed)) onGroup({ kind: "follow", code: typed });
              }}
            >
              <input
                value={typed}
                onChange={(e) => setTyped(cleanGroupCode(e.target.value))}
                inputMode="numeric"
                autoComplete="off"
                aria-label={t("Mã nhóm", "Group code")}
                placeholder={t("Mã nhóm", "Code")}
                className="w-20 rounded-full border border-ink/15 bg-white px-2.5 py-1 text-[16px] tabular-nums sm:text-xs"
              />
              <button
                type="submit"
                disabled={!isGroupCode(typed)}
                className={`${button} bg-ink text-white hover:bg-ink/85 disabled:opacity-40`}
              >
                <T vi="Vào nhóm" en="Join" />
              </button>
            </form>
          </div>
        </>
      )}
      {group?.kind === "lead" && (
        <>
          <p className="mt-1 text-xs text-ink-soft">
            <T vi="Đọc mã này cho cả nhóm:" en="Read this code out to the group:" />
          </p>
          <p className="font-display text-3xl font-bold tracking-[0.2em] tabular-nums">{group.code}</p>
          {status === "on" ? (
            <p className="text-xs text-ink-soft">
              <T
                vi={`${followers} người đang theo. Bạn sang phòng, tới tranh hay bật thuyết minh thì cả nhóm làm theo.`}
                en={`${followers} following. When you change rooms, go to a work or play its narration, the group does too.`}
              />
            </p>
          ) : (
            <p role="status" className="text-xs font-semibold text-danger">
              <T
                vi="Chưa kết nối được, đang thử lại. Lúc này cả nhóm chưa theo được bạn."
                en="Not connected, trying again. The group cannot follow you yet."
              />
            </p>
          )}
          <button
            type="button"
            onClick={() => onGroup(null)}
            className={`${button} mt-2 border border-ink/15 hover:bg-wall-deep`}
          >
            <T vi="Kết thúc nhóm" en="End the group" />
          </button>
        </>
      )}
      {group?.kind === "follow" && (
        <>
          <p className="mt-0.5 text-xs text-ink-soft">
            {status === "no-leader" ? (
              <T
                vi="Không còn nghe thấy người dẫn. Bạn có thể rời nhóm và tự tham quan tiếp."
                en="The leader can no longer be heard. Leave the group to carry on by yourself."
              />
            ) : (
              <T
                vi={`Bạn đang theo nhóm ${group.code}: phòng, tranh và thuyết minh đổi theo người dẫn. Tự đi chỗ khác thì bấm “Quay lại nhóm”, hoặc đợi người dẫn sang chỗ mới.`}
                en={`You are following group ${group.code}: rooms, works and narration follow the leader. If you wander off, press “Back to the group”, or wait for the leader's next move.`}
              />
            )}
          </p>
          <button
            type="button"
            onClick={() => onGroup(null)}
            className={`${button} mt-2 border border-ink/15 hover:bg-wall-deep`}
          >
            <T vi="Rời nhóm, tự tham quan" en="Leave, visit by myself" />
          </button>
        </>
      )}
    </div>
  );
}

function secureRandom(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
}
