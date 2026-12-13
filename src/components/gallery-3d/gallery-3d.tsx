"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Canvas } from "@react-three/fiber";
import { useProgress } from "@react-three/drei";
import {
  ArrowLeft,
  ArrowRight,
  Headphones,
  Info,
  Layers,
  MapPin,
  Maximize,
  Minimize,
  Pause,
  Play,
  Shuffle,
  Square,
  Users,
  Volume2,
  VolumeX,
  X,
  ZoomOut,
} from "lucide-react";
import { splitSentences, useVoice } from "@/components/speech";
import { useNarrator, type Segment } from "@/components/gallery-3d/narrator";
import { useFullscreen } from "@/components/gallery-3d/fullscreen";
import { ExhibitionMap, Minimap } from "@/components/gallery-3d/exhibition-map";
import { EMOTES, useLiveVisitors, type Emote, type Pose } from "@/components/gallery-3d/live-visitors";
import { useGroupTour, type GroupRole, type GroupStatus } from "@/components/gallery-3d/group-tour";
import { cleanGroupCode, isGroupCode, newGroupCode, type GroupState } from "@/lib/gallery-3d/group";
import {
  GalleryScene,
  useHoverCursorReset,
  type ProcessPlay,
  type SpawnRequest,
  type WalkRequest,
} from "@/components/gallery-3d/scene";
import type { PublicArtwork } from "@/lib/artworks/schema";
import { ANONYMOUS_ARTIST, mediumText, themeText } from "@/lib/artworks/schema";
import { T } from "@/components/i18n/t";
import { useLang, useT } from "@/components/i18n/use-lang";
import type { Lang } from "@/lib/i18n/lang";
import { localName } from "@/lib/i18n/names";
import {
  arrivalPoint,
  layoutGallery,
  roomById,
  roomLabel,
  stepBack,
  PHONE_STEP_BACK,
  type Door,
  type PlacedArtwork,
  type RoomLayout,
  type RoomId,
} from "@/lib/gallery-3d/layout";
import { demoEntries, demoSize } from "@/lib/gallery-3d/demo";
import { BASE_FOV } from "@/lib/gallery-3d/zoom";
import { AVATARS, avatarLabel, avatarThumb, type AvatarId } from "@/lib/gallery-3d/avatars";
import { paintingInFront } from "@/lib/gallery-3d/facing";
import { totalMs } from "@/lib/process/timeline";
import { artworkPath } from "@/lib/site";

export type Gallery3DEntry = { artwork: PublicArtwork; note?: string; noteEn?: string };

/** Set when the visitor turned off visiting together. */
const LIVE_OFF_KEY = "mm-live-off";

/** How often to check which painting the visitor is standing at. */
const FACING_CHECK_MS = 300;

/**
 * What the speaker button under a painting plays: an introduction, the drawing process if there is one (played on
 * the wall, `playProcess`), then the commentary or the student's words. Tour notes are left out: they are written
 * as stops of the web tour (/tour).
 *
 * In English (the interface's language) the student's words are spoken only when the work has an English
 * translation (`narrationEn`, `descriptionEn`); a recording by the artist is still played, said to be in Vietnamese.
 */
function narrationScript({ artwork, note }: PlacedArtwork, playProcess: () => void, lang: Lang): Segment[] {
  const en = lang === "en";
  const anonymous = artwork.artistName === ANONYMOUS_ARTIST;
  const sentences: string[] = [];
  if (en) {
    sentences.push(anonymous ? `This is ${artwork.title}.` : `This is ${artwork.title}, by ${artwork.artistName}.`);
    if (artwork.medium) sentences.push(`It is drawn in ${mediumText(artwork.medium).en.toLowerCase()}.`);
  } else {
    sentences.push(
      anonymous ? `Đây là bức tranh ${artwork.title}.` : `Đây là bức tranh ${artwork.title}, của bạn ${artwork.artistName}.`,
    );
    // Notes often name the medium already ("vẽ bằng màu nước"); only say it when they don't.
    const medium = artwork.medium && mediumText(artwork.medium).vi.toLowerCase();
    if (medium && !note?.toLowerCase().includes(medium)) sentences.push(`Tranh vẽ bằng ${medium}.`);
  }
  const segments: Segment[] = sentences.map((text) => ({ text }));

  if (artwork.processFrames) {
    segments.push({
      text: en
        ? "Let's watch it being drawn step by step, from the first lines to the finished work."
        : "Cùng xem bức tranh được vẽ qua từng bước, từ nét chì tới lúc hoàn thành.",
      onStart: playProcess,
      // Stay on this line until the reveal on the wall has finished.
      minMs: totalMs(artwork.processFrames.length) + 300,
    });
  }

  const narration = en ? artwork.narrationEn : artwork.narration;
  const description = en ? artwork.descriptionEn : artwork.description;
  if (artwork.audioUrl && !(en && narration)) {
    const fallback = en
      ? "The artist's own words, in Vietnamese."
      : anonymous
        ? "Lời giới thiệu của người vẽ."
        : `Lời giới thiệu của bạn ${artwork.artistName}.`;
    segments.push({ text: (en ? undefined : artwork.narration) ?? fallback, audioUrl: artwork.audioUrl });
  } else if (narration) {
    segments.push(...splitSentences(narration).map((text) => ({ text })));
  } else if (description) {
    const [first, ...rest] = splitSentences(description);
    const lead = en
      ? anonymous
        ? "The artist says"
        : `${artwork.artistName} says`
      : anonymous
        ? "Người vẽ chia sẻ"
        : `Bạn ${artwork.artistName} chia sẻ`;
    segments.push({ text: `${lead}: ${first}` }, ...rest.map((text) => ({ text })));
  }
  return segments;
}

export default function Gallery3D({ entries: realEntries }: { entries: Gallery3DEntry[] }) {
  // ?demo=300 on the dev server: a made-up big exhibition, to try sub-rooms (lib/gallery-3d/demo.ts).
  const [entries] = useState(() => {
    const size = demoSize();
    return size ? demoEntries(realEntries, size) : realEntries;
  });
  const layout = useMemo(() => layoutGallery(entries), [entries]);
  const total = layout.items.length;

  // The room on screen. Callbacks that fire later read the ref, so it mirrors the state.
  const [roomId, setRoomIdState] = useState<RoomId>("lobby");
  const roomRef = useRef<RoomId>("lobby");
  const [spawn, setSpawn] = useState<SpawnRequest | null>(null);
  /** Bumped on every room change, to replay the fade and the room title. */
  const [visit, setVisit] = useState(0);
  const spawnId = useRef(0);
  const room = roomById(layout, roomId);
  const lang = useLang();
  const t = useT();
  const nameOf = (r: Pick<RoomLayout, "title" | "code">) => localName(roomLabel(r), lang);
  // For the help: the sections' names, and whether any has rooms for its collections.
  const { sections, hasSubRooms } = useMemo(
    () => ({
      sections: layout.rooms.flatMap((r) => (r.kind === "section" && r.section ? [themeText(r.section)] : [])),
      hasSubRooms: layout.rooms.some((r) => r.kind === "sub"),
    }),
    [layout],
  );

  const [selected, setSelected] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [walkTo, setWalkTo] = useState<WalkRequest | null>(null);
  const [showHelp, setShowHelp] = useState(true);
  /** The plan of the whole exhibition (M key, or the minimap). */
  const [showMap, setShowMap] = useState(false);
  /** Zoomed in with two fingers or the mouse wheel; bumping zoomReset zooms back out. */
  const [zoomed, setZoomed] = useState(false);
  /** The first view has loaded: the loading screen is gone for good and background fetching may start. */
  const [loaded, setLoaded] = useState(false);
  const onLoaded = useCallback(() => setLoaded(true), []);
  const [zoomReset, setZoomReset] = useState(0);
  const [voiceOn, setVoiceOn] = useState(true);
  const [processPlay, setProcessPlay] = useState<ProcessPlay | null>(null);
  const requestId = useRef(0);
  const processId = useRef(0);
  useHoverCursorReset();

  // Visiting together: others in the same room, live (3D.12). Turning it off is remembered on this device.
  const poseRef = useRef<Pose | null>(null);
  const [liveOn, setLiveOn] = useState(() => {
    try {
      return localStorage.getItem(LIVE_OFF_KEY) !== "1";
    } catch {
      return true;
    }
  });
  const live = useLiveVisitors({ roomId, enabled: liveOn, poseRef });
  const toggleLive = useCallback(() => {
    setLiveOn((on) => {
      try {
        if (on) localStorage.setItem(LIVE_OFF_KEY, "1");
        else localStorage.removeItem(LIVE_OFF_KEY);
      } catch {
        // Private mode: the choice lasts for this visit only.
      }
      return !on;
    });
  }, []);

  // Narration is spoken in the interface language.
  const noVoice = useVoice(lang) === "no";
  const { caption, speak, stop: stopNarration, pause, resume } = useNarrator(voiceOn && !noVoice ? "voice" : "subtitles");

  /** Plays a painting's drawing process on the wall (restarts it if already playing). */
  const playProcess = useCallback((index: number) => {
    setProcessPlay({ index, id: ++processId.current });
  }, []);
  const onProcessDone = useCallback((id: number) => {
    setProcessPlay((p) => (p?.id === id ? null : p));
  }, []);

  /** Goes to another room at once (through a door, or to reach a painting there). */
  const enterRoom = useCallback(
    (to: RoomId) => {
      const from = roomRef.current;
      if (to === from) return;
      roomRef.current = to;
      setRoomIdState(to);
      setHovered(null);
      setProcessPlay(null);
      setSpawn({ ...arrivalPoint(layout, to, from), id: ++spawnId.current });
      setVisit((v) => v + 1);
    },
    [layout],
  );

  /** Glides to the viewing spot of a painting, in its room; returns the request id. */
  const walkToPainting = useCallback(
    (index: number) => {
      const item = layout.items[index];
      enterRoom(item.room);
      // Portrait phones see less width and the panel covers the bottom: stand further back and look slightly
      // down, so the whole painting shows.
      const narrow = window.matchMedia("(max-width: 639px)").matches;
      const id = ++requestId.current;
      setWalkTo({ ...(narrow ? stepBack(item.view, PHONE_STEP_BACK) : item.view), pitch: narrow ? -0.16 : 0, id });
      return id;
    },
    [layout, enterRoom],
  );

  /**
   * The painting whose narration is playing, chosen by the visitor. `seen` turns true once they
   * stand at it, so walking away afterwards stops it (but walking up to it after pressing the button does not).
   */
  const [listening, setListeningState] = useState<number | null>(null);
  const listenRef = useRef<{ index: number; seen: boolean } | null>(null);
  /** That narration is paused (it goes on from the start of the interrupted sentence). */
  const [paused, setPausedState] = useState(false);
  const pausedRef = useRef(false);
  const setNarrationPaused = useCallback(
    (on: boolean) => {
      if (!listenRef.current || pausedRef.current === on) return;
      pausedRef.current = on;
      setPausedState(on);
      if (on) pause();
      else resume();
    },
    [pause, resume],
  );
  const stopListening = useCallback(() => {
    if (!listenRef.current) return;
    listenRef.current = null;
    pausedRef.current = false;
    setPausedState(false);
    setListeningState(null);
    stopNarration();
  }, [stopNarration]);

  /** Plays the narration of one painting. */
  const listenTo = useCallback(
    (index: number) => {
      listenRef.current = { index, seen: false };
      pausedRef.current = false;
      setPausedState(false);
      setListeningState(index);
      speak(
        narrationScript(layout.items[index], () => playProcess(index), lang),
        () => {
          if (listenRef.current?.index !== index) return;
          listenRef.current = null;
          pausedRef.current = false;
          setPausedState(false);
          setListeningState(null);
        },
        lang,
      );
    },
    [layout, speak, playProcess, lang],
  );

  // Which painting the visitor stands at (polled from the per-frame pose, so React only
  // re-renders when it changes), and the end of a narration they walked away from.
  const [facing, setFacing] = useState<number | null>(null);
  useEffect(() => {
    const id = setInterval(() => {
      const pose = poseRef.current;
      const index = pose ? (paintingInFront(room.items, pose)?.index ?? null) : null;
      setFacing(index);
      const listen = listenRef.current;
      if (!listen) return;
      if (index === listen.index) listen.seen = true;
      else if (listen.seen) stopListening();
    }, FACING_CHECK_MS);
    return () => clearInterval(id);
  }, [room, stopListening]);

  /** Clicking a painting: walk up to it and show its panel. */
  const selectPainting = useCallback(
    (index: number) => {
      if (listenRef.current?.index !== index) stopListening();
      setSelected(index);
      setShowHelp(false);
      walkToPainting(index);
    },
    [walkToPainting, stopListening],
  );

  /**
   * The speaker button under a painting: plays that painting's narration (or stops it), walking up to it first if
   * the visitor is not standing there.
   */
  const toggleListen = useCallback(
    (index: number) => {
      if (listenRef.current?.index === index) {
        stopListening();
        return;
      }
      setSelected((s) => (s === index ? s : null));
      setShowHelp(false);
      listenTo(index);
      const pose = poseRef.current;
      if (!pose || paintingInFront(layout.items.filter((i) => i.room === roomRef.current), pose)?.index !== index) {
        walkToPainting(index);
      }
    },
    [layout, stopListening, listenTo, walkToPainting],
  );

  // Visiting as a group (3D.13): the leader's room, painting and narration, copied by everyone who typed its code.
  const [group, setGroup] = useState<GroupRole | null>(null);
  const roomIds = useMemo(() => new Set<string>([layout.lobby.id, ...layout.rooms.map((r) => r.id)]), [layout]);
  const followGroup = useCallback(
    (s: GroupState) => {
      setShowHelp(false);
      if (s.painting === null) {
        stopListening();
        setSelected(null);
        enterRoom(s.room as RoomId);
        return;
      }
      if (!s.narrating) stopListening();
      else {
        if (listenRef.current?.index !== s.painting) listenTo(s.painting);
        setNarrationPaused(s.paused);
      }
      setSelected(s.narrating ? null : s.painting);
      walkToPainting(s.painting);
    },
    [stopListening, enterRoom, listenTo, setNarrationPaused, walkToPainting],
  );
  const groupTour = useGroupTour({
    role: group,
    state: { room: roomId, painting: listening ?? selected, narrating: listening !== null, paused },
    onState: followGroup,
    rooms: roomIds,
    paintings: total,
  });

  // /gallery/3d?tranh=<code> (from an artwork page) opens in front of that painting. Read once, in the browser:
  // this component never renders on the server, and the page stays static.
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("tranh");
    const index = code ? layout.items.findIndex((item) => item.artwork.code === code) : -1;
    if (index < 0) return;
    // On the next frame: the walk starts from the room as first drawn, and no state is set during the effect.
    const frame = requestAnimationFrame(() => selectPainting(index));
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on arrival
  }, []);

  const walkFloor = useCallback(
    (x: number, z: number) => {
      stopListening();
      setSelected(null);
      setWalkTo({ x, z, id: ++requestId.current });
    },
    [stopListening],
  );

  /** Going to another room stops the narration of a painting left behind. */
  const goToRoom = useCallback(
    (to: RoomId) => {
      stopListening();
      setSelected(null);
      setShowHelp(false);
      enterRoom(to);
    },
    [stopListening, enterRoom],
  );
  const onDoor = useCallback((door: Door) => goToRoom(door.to), [goToRoom]);
  const goFromMap = useCallback(
    (id: RoomId) => {
      setShowMap(false);
      goToRoom(id);
    },
    [goToRoom],
  );
  const closeMap = useCallback(() => setShowMap(false), []);

  const rootRef = useRef<HTMLDivElement>(null);
  const fullscreen = useFullscreen(rootRef);
  const toggleFullscreen = fullscreen.toggle;

  // M opens and closes the plan of the exhibition, F toggles full screen (not while typing in a field).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if ((key !== "m" && key !== "f") || e.altKey || e.ctrlKey || e.metaKey) return;
      if ((e.target as HTMLElement | null)?.closest("input, textarea, select, [contenteditable=true]")) return;
      if (key === "m") setShowMap((v) => !v);
      else toggleFullscreen();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleFullscreen]);

  // While visiting a room, fetch the next one's images in visiting order (from the hall: the first room).
  const nextRoomTextures = useMemo(() => {
    const next = layout.rooms[layout.rooms.indexOf(room) + 1];
    if (!next) return [];
    return next.items.map((i) => i.artwork.textureUrl ?? i.artwork.imageUrl);
  }, [layout, room]);

  const step = (delta: number) => {
    const next = selected === null ? (delta > 0 ? 0 : total - 1) : (selected + delta + total) % total;
    selectPainting(next);
  };

  const activeIndex = selected ?? listening;
  const current = selected !== null ? layout.items[selected] : null;
  // Standing at a painting: a card to listen to it, unless something else already fills that spot.
  const atPainting =
    !current && !showHelp && facing !== null && layout.items[facing]?.room === room.id ? layout.items[facing] : null;

  return (
    <div
      ref={rootRef}
      // Covering the page (iPhone, see fullscreen.ts): over the site header, the whole screen.
      className={`overflow-hidden bg-[#2e2620] ${fullscreen.covering ? "fixed inset-0 z-50" : "relative h-full w-full"}`}
    >
      <Canvas
        camera={{ fov: BASE_FOV, near: 0.05, far: 100, position: [layout.lobby.start.x, 1.6, layout.lobby.start.z] }}
        dpr={[1, 1.75]}
        gl={{ antialias: true }}
        role="img"
        aria-label={t("Phòng tranh 3D", "3D gallery")}
        className="touch-none"
      >
        <Suspense fallback={null}>
          <GalleryScene
            room={room}
            nextRoomTextures={loaded ? nextRoomTextures : []}
            hovered={hovered}
            active={activeIndex}
            walkTo={walkTo}
            spawn={spawn}
            onHover={setHovered}
            onSelect={selectPainting}
            listening={listening}
            onListen={toggleListen}
            onWalk={walkFloor}
            onDoor={onDoor}
            processPlay={processPlay}
            onProcessDone={onProcessDone}
            poseRef={poseRef}
            live={{ ids: live.others, poses: live.poses, avatars: live.avatars, emotes: live.emotes }}
            zoomReset={zoomReset}
            onZoomedChange={setZoomed}
          />
        </Suspense>
      </Canvas>

      {!loaded && <LoadingOverlay onDone={onLoaded} />}

      {/* Stepping into another room: a short fade from dark, and the room's name. */}
      {visit > 0 && (
        <div key={visit} aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 animate-[room-fade_0.8s_ease-out_forwards] bg-black motion-reduce:hidden" />
          <p className="absolute inset-x-0 top-[38%] animate-[room-title_2.2s_ease-out_forwards] text-center font-display text-3xl font-bold text-white opacity-0 drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)] sm:text-5xl">
            {nameOf(room)}
          </p>
        </div>
      )}

      {/* Top bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-2.5 sm:p-4">
        <Link
          href="/gallery"
          className="pointer-events-auto inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white/85 px-2.5 py-1.5 text-xs font-medium shadow-sm backdrop-blur hover:bg-white sm:px-3 sm:text-sm"
        >
          <ArrowLeft aria-hidden className="size-4" />
          {/* Icon only on narrow phones: the room menu in the middle would cover the word. */}
          <span className="sm:hidden max-[400px]:sr-only [@media(max-height:500px)]:sr-only">
            <T vi="Danh sách" en="List" />
          </span>
          <span className="hidden sm:inline [@media(max-height:500px)]:sr-only">
            <T vi="Xem dạng danh sách" en="See as a list" />
          </span>
        </Link>
        <div className="flex gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setShowHelp((v) => !v)}
            className="pointer-events-auto inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white/85 px-2.5 py-1.5 text-xs font-medium shadow-sm backdrop-blur hover:bg-white sm:px-3 sm:text-sm"
            aria-expanded={showHelp}
          >
            <Info aria-hidden className="size-4" />
            {/* Icon only on phones: the room menu needs the width. */}
            <span className="max-sm:sr-only [@media(max-height:500px)]:sr-only">
              <T vi="Cách tham quan" en="How to visit" />
            </span>
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={fullscreen.full ? t("Thoát toàn màn hình", "Exit full screen") : t("Xem toàn màn hình", "Full screen")}
            title={
              fullscreen.full
                ? t("Thoát toàn màn hình (Esc)", "Exit full screen (Esc)")
                : t("Xem toàn màn hình (F)", "Full screen (F)")
            }
            className="pointer-events-auto inline-flex items-center rounded-full bg-white/85 px-2 py-1.5 shadow-sm backdrop-blur hover:bg-white sm:px-2.5"
          >
            {fullscreen.full ? <Minimize aria-hidden className="size-4" /> : <Maximize aria-hidden className="size-4" />}
          </button>
        </div>
      </div>

      {/* Jump to a room without walking: handy on phones. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-center p-2.5 sm:p-4">
        <label className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-white/85 py-1 pl-3 pr-1.5 text-xs font-medium shadow-sm backdrop-blur sm:text-sm">
          <MapPin aria-hidden className="size-4 text-accent" />
          <span className="sr-only">
            <T vi="Đi tới khu" en="Go to section" />
          </span>
          <select
            value={roomId}
            onChange={(e) => goToRoom(e.target.value as RoomId)}
            // A native select is as wide as its longest option: keep long sub-room names from covering the buttons beside it.
            className="max-w-[34vw] cursor-pointer truncate rounded-full bg-transparent py-0.5 pr-1 font-semibold outline-offset-2 sm:max-w-[18rem]"
          >
            <option value="lobby">{localName(layout.lobby.title, lang)}</option>
            {/* Sub-rooms are listed under their section, indented. */}
            {layout.rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.kind === "sub" ? `\u00a0\u00a0\u00a0${nameOf(r)}` : localName(r.title, lang)} ({r.items.length})
              </option>
            ))}
          </select>
        </label>
      </div>

      {live.available && (
        <LivePanel
          on={liveOn}
          connected={live.connected}
          others={live.others.length}
          name={live.self.name}
          avatar={live.self.avatar}
          picked={live.self.chosen !== null}
          onPick={live.setAvatar}
          onToggle={toggleLive}
          onEmote={live.sendEmote}
          group={group}
          groupStatus={groupTour.status}
          followers={groupTour.followers}
          onGroup={setGroup}
        />
      )}

      {showHelp && (
        <div className="absolute left-1/2 top-12 max-h-[calc(100%-8rem)] w-[min(92vw,26rem)] -translate-x-1/2 overflow-y-auto rounded-2xl bg-white/92 p-3.5 text-[13px] shadow-lg sm:top-16 sm:max-h-[calc(100%-9rem)] sm:p-4 sm:text-sm backdrop-blur [@media(max-height:500px)]:top-3 [@media(max-height:500px)]:max-h-[calc(100%-5rem)] [@media(max-height:500px)]:w-[min(60vw,26rem)]">
          <p className="font-display text-[15px] font-semibold sm:text-base">
            <T vi="Chào mừng đến phòng tranh" en="Welcome to the gallery" />
          </p>
          <ul className="mt-2 space-y-1 text-ink-soft">
            <li>
              •{" "}
              <T
                vi={`Mỗi khu là một phòng riêng: ${sections.map((s) => s.vi).join(", ")}. Bấm vào cửa hoặc đi thẳng vào cửa để sang phòng, hay chọn phòng ở ô phía trên.${
                  hasSubRooms ? " Khu nhiều tranh có thêm các phòng nhỏ theo bộ sưu tập, vào qua lối vòm hai bên phòng." : ""
                }`}
                en={`Each section is its own room: ${sections.map((s) => s.en).join(", ")}. Click a doorway or walk through it to change rooms, or pick a room in the box above.${
                  hasSubRooms ? " Big sections have smaller rooms for their collections, through the archways on both sides." : ""
                }`}
              />
            </li>
            <li>
              •{" "}
              <T
                vi="Kéo chuột/vuốt để nhìn, bấm xuống sàn để đi tới, bấm vào tranh để xem."
                en="Drag or swipe to look around, click the floor to walk there, click a work to see it."
              />
            </li>
            <li>
              •{" "}
              <T
                vi="Bấm nút loa “Nghe” dưới mỗi bức tranh để nghe giới thiệu bức đó, bấm lại để dừng."
                en="Click the speaker button “Listen” under a work to hear it introduced; click again to stop."
              />
            </li>
            <li>
              • <T vi="Muốn nhìn gần nét vẽ:" en="To see the lines up close:" />{" "}
              <span className="pointer-fine:hidden">
                <T vi="mở rộng hai ngón trên màn hình" en="spread two fingers on the screen" />
              </span>
              <span className="pointer-coarse:hidden">
                <T vi="lăn chuột" en="scroll the mouse wheel" />
              </span>{" "}
              <T vi="để phóng to, đứng yên tại chỗ." en="to zoom in while standing still." />
            </li>
            {/* Keyboard help only where there is a mouse, not on phones and tablets. */}
            <li>
              •{" "}
              <T
                vi="Bản đồ nhỏ ở góc cho biết bạn đang đứng đâu và nhìn hướng nào; bấm vào để xem sơ đồ cả triển lãm."
                en="The small map in the corner shows where you stand and which way you face; click it for the whole exhibition's map."
              />
            </li>
            <li>
              •{" "}
              <T
                vi="Nút ở góc trên bên phải để xem toàn màn hình, bấm lại để thoát."
                en="The button in the top right corner goes full screen; click again to leave."
              />
            </li>
            <li className="pointer-coarse:hidden">
              •{" "}
              <T
                vi="Máy tính: W/S hoặc ↑/↓ để đi, A/D bước ngang, ←/→ để xoay, M để mở sơ đồ, F để xem toàn màn hình."
                en="Keyboard: W/S or ↑/↓ to walk, A/D to step sideways, ←/→ to turn, M for the map, F for full screen."
              />
            </li>
          </ul>
          <button
            type="button"
            onClick={() => setShowHelp(false)}
            className="mt-3 inline-flex items-center gap-2 rounded-full bg-accent px-3.5 py-1.5 font-semibold text-white hover:bg-accent/90 sm:px-4 sm:py-2"
          >
            <T vi="Bắt đầu tham quan" en="Start visiting" />
          </button>
          {/* Below lg the corner credit would sit under the control bar, so it lives here. */}
          <p className="mt-3 text-[11px] text-ink-soft/80 lg:hidden">
            <T vi="Mô hình 3D" en="3D models" />: Polyfork (polyfork.dev), CC BY 4.0
          </p>
        </div>
      )}

      {/* Standing at a painting: listen to it, or open its panel. */}
      {atPainting && (
        <div className="absolute left-1/2 top-[5.25rem] w-[min(88vw,22rem)] -translate-x-1/2 rounded-xl bg-white/90 px-3 py-2 text-center shadow-lg backdrop-blur sm:top-16 sm:w-[min(92vw,24rem)] sm:rounded-2xl sm:px-4 sm:py-2.5 [@media(max-height:500px)]:top-12 [@media(max-height:500px)]:w-[min(60vw,24rem)] [@media(max-height:500px)]:py-1.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-accent sm:text-xs">
            <T vi="Trước mặt bạn" en="In front of you" />
          </p>
          <p className="font-display text-base font-bold leading-snug sm:text-lg">{atPainting.artwork.title}</p>
          <div className="mt-1.5 flex flex-wrap justify-center gap-1.5">
            <ListenButton
              playing={listening === atPainting.index}
              onClick={() => (listening === atPainting.index ? stopListening() : listenTo(atPainting.index))}
              paused={paused}
              onPause={() => setNarrationPaused(!paused)}
            />
            <button
              type="button"
              onClick={() => setSelected(atPainting.index)}
              className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 px-3 py-1 text-[13px] font-semibold hover:bg-wall-deep sm:text-sm"
            >
              <Info aria-hidden className="size-4" /> <T vi="Thông tin" en="Details" />
            </button>
          </div>
        </div>
      )}

      {/* Subtitles */}
      {listening !== null && (caption || noVoice) && (
        <div className="pointer-events-none absolute inset-x-0 bottom-16 flex flex-col items-center gap-1 px-3 sm:bottom-20">
          {caption && (
            <p
              aria-live="polite"
              className="max-w-2xl rounded-xl bg-black/70 px-3 py-1.5 text-center text-sm leading-relaxed text-white sm:px-4 sm:py-2 sm:text-lg [@media(max-height:500px)]:py-1 [@media(max-height:500px)]:text-sm"
            >
              {caption}
            </p>
          )}
          {noVoice && voiceOn && (
            <p className="rounded-full bg-black/65 px-3 py-1 text-xs text-white">
              <T
                vi="Máy chưa có giọng đọc tiếng Việt nên đang hiện phụ đề."
                en="This device has no English voice, so subtitles are shown."
              />
            </p>
          )}
        </div>
      )}

      {/* Free-visit artwork panel */}
      {current && (
        <aside
          key={current.artwork.code}
          aria-label={t("Thông tin tác phẩm", "About this work")}
          className="absolute inset-x-2 bottom-16 max-h-[36vh] overflow-y-auto rounded-2xl bg-white/95 p-3.5 shadow-xl sm:bottom-20 sm:p-4 backdrop-blur sm:inset-x-auto sm:bottom-auto sm:right-4 sm:top-16 sm:max-h-[calc(100%-9rem)] sm:w-80"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">
              <T {...themeText(current.artwork.theme)} />
            </p>
            <button
              type="button"
              onClick={() => setSelected(null)}
              aria-label={t("Đóng", "Close")}
              className="-m-1 rounded-full p-1 text-ink-soft hover:bg-wall-deep"
            >
              <X aria-hidden className="size-4" />
            </button>
          </div>
          <h2 className="mt-1 font-display text-lg font-bold leading-snug sm:text-xl">{current.artwork.title}</h2>
          <p className="text-sm text-ink-soft">
            <T vi="Người vẽ:" en="Artist:" /> <span className="font-semibold text-ink">{current.artwork.artistName}</span>
          </p>
          {current.note && (
            <p className="mt-3 border-l-4 border-frame pl-3 text-sm italic text-ink-soft">
              {t(current.note, current.noteEn ?? current.note)}
            </p>
          )}
          {current.artwork.description && (
            <p className="mt-3 text-sm leading-relaxed">
              {t(current.artwork.description, current.artwork.descriptionEn ?? current.artwork.description)}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-1.5">
            <ListenButton
              playing={listening === current.index}
              onClick={() => (listening === current.index ? stopListening() : listenTo(current.index))}
              paused={paused}
              onPause={() => setNarrationPaused(!paused)}
            />
          </div>
          {current.artwork.narration && (
            <p className="mt-2 text-xs leading-relaxed text-ink-soft">
              {t(current.artwork.narration, current.artwork.narrationEn ?? current.artwork.narration)}
            </p>
          )}
          {current.artwork.processFrames && (
            <button
              type="button"
              onClick={() => playProcess(current.index)}
              className="mt-3 flex items-center gap-2 rounded-full bg-ink px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-ink/85"
            >
              <Layers aria-hidden className="size-4" /> <T vi="Xem quá trình vẽ trên tường" en="Watch it being drawn on the wall" />
            </button>
          )}
          <Link
            href={artworkPath(current.artwork.code)}
            className="mt-3 block text-sm font-semibold text-accent hover:underline"
          >
            <T vi="Mở trang tác phẩm (có mã QR)" en="Open the work's page (with its QR code)" />
          </Link>
        </aside>
      )}

      {/* Where am I: the current room's plan. Bottom left on computers; on phones top right, only while nothing
          else (help, painting card or panel) is open there. */}
      <Minimap
        room={room}
        poseRef={poseRef}
        others={live.poses}
        title={nameOf(room)}
        onOpen={() => setShowMap(true)}
        className={`absolute right-2.5 top-12 w-36 sm:bottom-3 sm:left-4 sm:right-auto sm:top-auto sm:w-52 [@media(max-height:500px)]:hidden ${
          current || showHelp || atPainting ? "max-sm:hidden" : ""
        }`}
      />

      {/* Zoomed in (pinch or wheel): one tap back to the normal view, just above the controls. */}
      {zoomed && (
        <button
          type="button"
          onClick={() => setZoomReset((n) => n + 1)}
          className="absolute inset-x-0 bottom-[calc(max(0.5rem,env(safe-area-inset-bottom))+3rem)] mx-auto flex w-fit items-center gap-1.5 rounded-full bg-black/65 px-3 py-1.5 text-[13px] font-semibold text-white shadow-lg backdrop-blur sm:bottom-[4.25rem] sm:text-sm"
        >
          <ZoomOut aria-hidden className="size-4" /> <T vi="Thu nhỏ lại" en="Zoom out" />
        </button>
      )}

      {/* Bottom controls */}
      {total > 0 && (
        <nav
          aria-label={t("Điều hướng tranh", "Move between works")}
          className="absolute inset-x-0 bottom-[max(0.5rem,env(safe-area-inset-bottom))] mx-auto flex w-fit max-w-[calc(100%-1rem)] items-center gap-0.5 rounded-full bg-white/90 p-1 shadow-lg sm:bottom-3 sm:gap-1 sm:p-1.5 backdrop-blur"
        >
          <ControlButton label={t("Tranh trước", "Previous work")} onClick={() => step(-1)}>
            <ArrowLeft aria-hidden className="size-4" />
          </ControlButton>

          <span className="hidden min-w-14 text-center text-sm font-semibold tabular-nums sm:inline">
            {selected === null ? t(`${total} tranh`, `${total} works`) : `${selected + 1}/${total}`}
          </span>
          <ControlButton
            label={voiceOn ? t("Tắt giọng đọc", "Turn the voice off") : t("Bật giọng đọc", "Turn the voice on")}
            onClick={() => setVoiceOn((v) => !v)}
            iconOnly
          >
            {voiceOn ? <Volume2 aria-hidden className="size-4" /> : <VolumeX aria-hidden className="size-4" />}
          </ControlButton>

          <ControlButton label={t("Tranh tiếp", "Next work")} onClick={() => step(1)}>
            <ArrowRight aria-hidden className="size-4" />
          </ControlButton>
        </nav>
      )}

      {showMap && <ExhibitionMap layout={layout} current={roomId} onGo={goFromMap} onClose={closeMap} />}

      <p className="pointer-events-none absolute bottom-1 right-2 hidden text-[10px] text-white/50 lg:block">
        <T vi="Mô hình 3D" en="3D models" />: Polyfork (polyfork.dev), CC BY 4.0
      </p>
    </div>
  );
}

/**
 * Visiting together: how many people are in this room; open it for your name, emotes, and to turn it off.
 * Turning it off leaves the room's channel, so you neither see others nor are seen.
 */
function LivePanel({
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
}) {
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const [sent, setSent] = useState<Emote | null>(null);
  const sentTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(sentTimer.current), []);

  const t = useT();
  const lang = useLang();
  const label = group
    ? groupLabel(group, groupStatus, followers, t)
    : !on
    ? t("Đang xem một mình", "Visiting alone")
    : !connected
      ? t("Đang kết nối…", "Connecting…")
      : others === 0
        ? t("Chỉ có bạn ở khu này", "Only you in this section")
        : t(`${others + 1} người ở khu này`, `${others + 1} people in this section`);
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
        {label}
      </button>
      {open && (
        <div className="mt-2 max-h-[calc(100dvh-12rem)] w-[min(86vw,19rem)] overflow-y-auto rounded-2xl bg-white/95 p-3 text-sm shadow-lg backdrop-blur">
          <p className="text-ink-soft">
            <T
              vi="Ai đang mở phòng tranh cùng khu sẽ thấy nhau đi lại."
              en="Everyone in the same section of the gallery sees each other walk around."
            />
            {on && (
              <>
                {" "}
                <T vi="Bạn là" en="You are" /> <span className="font-semibold text-ink">{name}</span>.
              </>
            )}
          </p>
          {on && (
            <div className="mt-2 flex items-center gap-2 rounded-xl bg-wall-deep/60 p-1.5">
              <Image src={avatarThumb(avatar)} alt="" width={44} height={44} className="size-11 shrink-0" unoptimized />
              <p className="min-w-0 flex-1 text-xs leading-snug text-ink-soft">
                <T vi="Mọi người thấy bạn là" en="Others see you as" />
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
          )}
          {on && picking && (
            <div className="mt-2">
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
    return t(`Nhóm ${group.code} · ${followers} người theo`, `Group ${group.code} · ${followers} following`);
  }
  if (status === "no-leader") return t("Nhóm đã kết thúc", "The group has ended");
  if (status === "connecting") return t(`Đang vào nhóm ${group.code}…`, `Joining group ${group.code}…`);
  return t(`Đang theo nhóm ${group.code}`, `Following group ${group.code}`);
}

/**
 * Visiting as a group (3D.13): lead one (and read its code out to the class), or type a code to follow. The code box
 * takes digits only and is never shown to anyone else.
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
            <T
              vi="Một người dẫn (thường là thầy cô), cả nhóm cùng sang phòng, tới tranh và nghe thuyết minh."
              en="One person leads (usually the teacher); the whole group moves to the same rooms and works and hears the same narration."
            />
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onGroup({ kind: "lead", code: newGroupCode(secureRandom) })}
              className={`${button} bg-accent text-white hover:bg-accent/90`}
            >
              <T vi="Dẫn nhóm" en="Lead a group" />
            </button>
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
          <p className="text-xs text-ink-soft">
            <T
              vi={`${followers} người đang theo. Bạn sang phòng, tới tranh hay bật thuyết minh thì cả nhóm làm theo.`}
              en={`${followers} following. When you change rooms, go to a work or play its narration, the group does too.`}
            />
          </p>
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
                vi={`Bạn đang theo nhóm ${group.code}: phòng, tranh và thuyết minh đổi theo người dẫn.`}
                en={`You are following group ${group.code}: rooms, works and narration follow the leader.`}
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

/** Starts or stops a painting's narration. */
function ListenButton({
  playing,
  onClick,
  paused,
  onPause,
}: {
  playing: boolean;
  onClick: () => void;
  paused: boolean;
  /** Pauses or resumes it; shown while it plays. */
  onPause: () => void;
}) {
  return (
    <>
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-[13px] font-semibold text-white hover:bg-accent/90 sm:text-sm"
      >
        {playing ? <Square aria-hidden className="size-4" /> : <Headphones aria-hidden className="size-4" />}
        {playing ? <T vi="Dừng nghe" en="Stop" /> : <T vi="Nghe thuyết minh" en="Listen" />}
      </button>
      {playing && (
        <button
          type="button"
          onClick={onPause}
          aria-pressed={paused}
          className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 px-3 py-1 text-[13px] font-semibold text-accent hover:bg-accent-soft sm:text-sm"
        >
          {paused ? <Play aria-hidden className="size-4" /> : <Pause aria-hidden className="size-4" />}
          {paused ? <T vi="Tiếp tục" en="Resume" /> : <T vi="Tạm dừng" en="Pause" />}
        </button>
      )}
    </>
  );
}

/** A round control; the text label shows on wider screens, and is always the accessible name. */
function ControlButton({
  label,
  onClick,
  iconOnly = false,
  children,
}: {
  label: string;
  onClick: () => void;
  iconOnly?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-sm font-semibold hover:bg-wall-deep sm:px-3 sm:py-2"
    >
      {children}
      {!iconOnly && <span className="hidden lg:inline">{label}</span>}
    </button>
  );
}

/**
 * Covers the room until the first view has loaded. Only once: later loads (another room's paintings, the background
 * fetch of the next room) happen behind the room, and each painting appears as soon as its image arrives.
 */
function LoadingOverlay({ onDone }: { onDone: () => void }) {
  const { active, progress, total } = useProgress();
  const done = total > 0 && !active;
  useEffect(() => {
    if (done) onDone();
  }, [done, onDone]);
  if (done) return null;
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-wall">
      <p className="font-display text-lg font-semibold">
        <T vi="Đang mở cửa phòng tranh…" en="Opening the gallery…" />
      </p>
      <div className="h-2 w-56 overflow-hidden rounded-full bg-wall-deep">
        <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${Math.round(progress)}%` }} />
      </div>
      <p className="text-sm tabular-nums text-ink-soft">{Math.round(progress)}%</p>
    </div>
  );
}
