"use client";

/**
 * Visiting together (docs/PLAN.md, 3D.12): everyone in the same room of the 3D gallery sees the others walk
 * around, as one of the gallery's characters with a playful name.
 *
 * - One Supabase Realtime channel per room: Presence says who is there, Broadcast carries positions and emotes.
 * - A position is sent only when the visitor moves or turns (at most about 3 times a second), plus a heartbeat
 *   every few seconds so newcomers see people standing still; receivers smooth the motion.
 * - Nothing about a visitor is collected. A visitor is a random id kept for the browser tab; the name is worked
 *   out from that id on each screen, the character is one of a fixed list (picked by the visitor, otherwise
 *   from the id), and emotes are a fixed set: no one can show text of their own to children.
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { useLang } from "@/components/i18n/use-lang";
import type { Lang } from "@/lib/i18n/lang";
import { browserSupabase } from "@/lib/supabase/browser";
import type { RoomId } from "@/lib/gallery-3d/layout";
import { AVATARS, isAvatarId, type AvatarId } from "@/lib/gallery-3d/avatars";

/** Where a visitor stands and which way they look (camera yaw). */
export type Pose = { x: number; z: number; yaw: number };
export type RemotePose = Pose & { at: number };

export const EMOTES = ["👏", "❤️", "😮", "😂"] as const;
export type Emote = (typeof EMOTES)[number];
export type ShownEmote = { emoji: Emote; key: number };

const MAX_SHOWN = 20;
/** How soon someone who comes in is told where the others are. */
const GREET_WITHIN_MS = 1500;
const SEND_EVERY_MS = 350;
const HEARTBEAT_MS = 5000;
/**
 * Someone with no position for this long is not shown or counted: a tab that was killed (the server only
 * notices after about half a minute) or left in the background (browsers slow down its timers).
 */
const STALE_MS = 15000;
const MOVE_EPS_M = 0.05;
const TURN_EPS_RAD = 0.08;
const EMOTE_SHOW_MS = 3000;
const EMOTE_COOLDOWN_MS = 1200;
/** Positions from other visitors are ignored if they fall this far outside any room. */
const MAX_COORD_M = 100;

const ANIMALS = ["Mèo", "Cáo", "Gấu", "Thỏ", "Cú", "Sóc", "Rùa", "Cá heo", "Chim sẻ", "Hươu", "Gấu trúc", "Chim cánh cụt"];
const COLORS = ["xanh", "cam", "tím", "hồng", "vàng", "đỏ", "nâu", "trắng"];
// The same names in English, in the same order: each screen shows a visitor's name in its own interface language.
const ANIMALS_EN = ["Cat", "Fox", "Bear", "Rabbit", "Owl", "Squirrel", "Turtle", "Dolphin", "Sparrow", "Deer", "Panda", "Penguin"];
const COLORS_EN = ["Blue", "Orange", "Purple", "Pink", "Yellow", "Red", "Brown", "White"];

const ID_PATTERN = /^[a-z0-9-]{8,40}$/;

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The name a visitor shows as, and the character they get if they pick none: the same on every screen. */
export function visitorLook(id: string, lang: Lang = "vi"): { name: string; avatar: AvatarId } {
  const h = hash(id);
  const animal = h % ANIMALS.length;
  const color = Math.floor(h / ANIMALS.length) % COLORS.length;
  return {
    name: lang === "en" ? `${COLORS_EN[color]} ${ANIMALS_EN[animal]}` : `${ANIMALS[animal]} ${COLORS[color]}`,
    avatar: AVATARS[Math.floor(h / (ANIMALS.length * COLORS.length)) % AVATARS.length].id,
  };
}

const AVATAR_KEY = "mm-avatar";

/** The character this visitor picked on this device, if any. */
function savedAvatar(): AvatarId | null {
  try {
    const saved = localStorage.getItem(AVATAR_KEY);
    return isAvatarId(saved) ? saved : null;
  } catch {
    return null;
  }
}

/** A random id for this browser tab, kept across reloads of the tab. */
function tabVisitorId(): string {
  const KEY = "mm-visitor-id";
  try {
    const saved = sessionStorage.getItem(KEY);
    if (saved && ID_PATTERN.test(saved)) return saved;
    const id = crypto.randomUUID();
    sessionStorage.setItem(KEY, id);
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

function isFiniteCoord(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= MAX_COORD_M;
}

function round(v: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

export function useLiveVisitors({
  roomId,
  enabled,
  poseRef,
}: {
  roomId: RoomId;
  /** Off: leave the channel, so this visitor neither sees others nor is seen. */
  enabled: boolean;
  /** The camera's pose, kept up to date every frame by the scene. */
  poseRef: RefObject<Pose | null>;
}) {
  const available = browserSupabase() !== null;
  const [selfId] = useState(tabVisitorId);
  const [chosen, setChosen] = useState(savedAvatar);
  const selfAvatar = chosen ?? visitorLook(selfId).avatar;
  const selfAvatarRef = useRef(selfAvatar);
  /** In the room's presence list. */
  const [present, setPresent] = useState<string[]>([]);
  /** The character each of them shows as. */
  const [avatars, setAvatars] = useState<Record<string, AvatarId>>({});
  /** Of those, the ones that sent a position lately: shown and counted. */
  const [others, setOthers] = useState<string[]>([]);
  const [emotes, setEmotes] = useState<Record<string, ShownEmote>>({});
  const [connected, setConnected] = useState(false);
  /** Latest position of each other visitor, read every frame by the scene (no re-render per message). */
  const poses = useRef(new Map<string, RemotePose>());
  const channelRef = useRef<RealtimeChannel | null>(null);
  const lastSent = useRef<{ pose: Pose; at: number } | null>(null);
  const lastEmoteAt = useRef(0);
  const emoteKey = useRef(0);

  const sendPose = useCallback(
    (force: boolean) => {
      const channel = channelRef.current;
      const pose = poseRef.current;
      if (!channel || !pose) return;
      const now = performance.now();
      const last = lastSent.current;
      const changed =
        !last ||
        Math.hypot(pose.x - last.pose.x, pose.z - last.pose.z) > MOVE_EPS_M ||
        Math.abs(Math.atan2(Math.sin(pose.yaw - last.pose.yaw), Math.cos(pose.yaw - last.pose.yaw))) > TURN_EPS_RAD;
      if (!force && !changed && now - last.at < HEARTBEAT_MS) return;
      lastSent.current = { pose: { ...pose }, at: now };
      void channel.send({
        type: "broadcast",
        event: "pose",
        payload: { id: selfId, x: round(pose.x, 2), z: round(pose.z, 2), yaw: round(pose.yaw, 3) },
      });
    },
    [poseRef, selfId],
  );

  const showEmote = useCallback((id: string, emoji: Emote) => {
    const key = ++emoteKey.current;
    setEmotes((all) => ({ ...all, [id]: { emoji, key } }));
    setTimeout(() => {
      setEmotes((all) => {
        if (all[id]?.key !== key) return all;
        const rest = { ...all };
        delete rest[id];
        return rest;
      });
    }, EMOTE_SHOW_MS);
  }, []);

  useEffect(() => {
    const supabase = browserSupabase();
    if (!supabase || !enabled) return;
    const remotePoses = poses.current;
    let greeting: ReturnType<typeof setTimeout> | undefined;
    /** This room was left: its channel still reports CLOSED once the server answers, when the next one may be open. */
    let left = false;
    const channel = supabase.channel(`museum:room:${roomId}`, {
      config: { presence: { key: selfId }, broadcast: { self: false } },
    });

    channel
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState<{ avatar?: unknown }>();
        const ids = Object.keys(state).filter((id) => id !== selfId && ID_PATTERN.test(id));
        for (const id of remotePoses.keys()) if (!ids.includes(id)) remotePoses.delete(id);
        setPresent(ids.sort());
        // Only a character from the list is accepted; anything else falls back to the one from their id.
        setAvatars(
          Object.fromEntries(
            ids.map((id) => {
              const picked = state[id]?.at(-1)?.avatar;
              return [id, isAvatarId(picked) ? picked : visitorLook(id).avatar];
            }),
          ),
        );
      })
      // Someone came in: tell them where we are soon, rather than at the next heartbeat. Once for everyone who came,
      // and not all of us at the same moment: a class walking in together would send hundreds of messages at once.
      .on("presence", { event: "join" }, ({ key }) => {
        if (key === selfId || greeting) return;
        greeting = setTimeout(() => {
          greeting = undefined;
          sendPose(true);
        }, Math.random() * GREET_WITHIN_MS);
      })
      .on("broadcast", { event: "pose" }, ({ payload }) => {
        const { id, x, z, yaw } = (payload ?? {}) as Record<string, unknown>;
        if (typeof id !== "string" || !ID_PATTERN.test(id) || id === selfId) return;
        if (!isFiniteCoord(x) || !isFiniteCoord(z) || !isFiniteCoord(yaw)) return;
        remotePoses.set(id, { x, z, yaw, at: performance.now() });
      })
      .on("broadcast", { event: "emote" }, ({ payload }) => {
        const { id, emoji } = (payload ?? {}) as Record<string, unknown>;
        if (typeof id !== "string" || !ID_PATTERN.test(id) || id === selfId) return;
        if (!EMOTES.includes(emoji as Emote)) return;
        showEmote(id, emoji as Emote);
      })
      .subscribe((status) => {
        if (left) return;
        if (status === "SUBSCRIBED") {
          channelRef.current = channel;
          lastSent.current = null;
          setConnected(true);
          void channel.track({ avatar: selfAvatarRef.current });
          sendPose(true);
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          channelRef.current = null;
          setConnected(false);
        }
      });

    const timer = setInterval(() => sendPose(false), SEND_EVERY_MS);
    return () => {
      left = true;
      clearTimeout(greeting);
      clearInterval(timer);
      channelRef.current = null;
      remotePoses.clear();
      setPresent([]);
      setAvatars({});
      setOthers([]);
      setEmotes({});
      setConnected(false);
      void supabase.removeChannel(channel);
    };
  }, [roomId, enabled, selfId, sendPose, showEmote]);

  // Keep the shown list to visitors heard from lately (checked twice a second, updated only on change).
  useEffect(() => {
    const timer = setInterval(() => {
      const now = performance.now();
      const active = present
        .filter((id) => {
          const pose = poses.current.get(id);
          return pose !== undefined && now - pose.at < STALE_MS;
        })
        .slice(0, MAX_SHOWN);
      setOthers((shown) => (shown.length === active.length && shown.every((id, i) => id === active[i]) ? shown : active));
    }, 500);
    return () => clearInterval(timer);
  }, [present]);

  // A new pick shows to the others at once.
  useEffect(() => {
    selfAvatarRef.current = selfAvatar;
    void channelRef.current?.track({ avatar: selfAvatar });
  }, [selfAvatar]);

  /** Picks this visitor's character (null: back to the random one), remembered on this device. */
  const setAvatar = useCallback((id: AvatarId | null) => {
    try {
      if (id) localStorage.setItem(AVATAR_KEY, id);
      else localStorage.removeItem(AVATAR_KEY);
    } catch {
      // Private mode: the pick lasts for this visit only.
    }
    setChosen(id);
  }, []);

  /** Sends an emote to everyone in the room; returns false while the last one is too recent. */
  const sendEmote = useCallback((emoji: Emote) => {
    const channel = channelRef.current;
    const now = performance.now();
    if (!channel || now - lastEmoteAt.current < EMOTE_COOLDOWN_MS) return false;
    lastEmoteAt.current = now;
    void channel.send({ type: "broadcast", event: "emote", payload: { id: selfId, emoji } });
    return true;
  }, [selfId]);

  const live = available && enabled;
  const lang = useLang();
  return {
    available,
    connected: live && connected,
    self: { name: visitorLook(selfId, lang).name, avatar: selfAvatar, chosen },
    setAvatar,
    others: live ? others : [],
    avatars,
    poses,
    emotes,
    sendEmote,
  };
}
