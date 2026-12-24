"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Canvas } from "@react-three/fiber";
import {
  ArrowLeft,
  ArrowRight,
  Info,
  Layers,
  MapPin,
  Maximize,
  Minimize,
  PersonStanding,
  Volume2,
  VolumeX,
  X,
  ZoomOut,
} from "lucide-react";
import { useVoice } from "@/components/speech";
import { useNarrator } from "@/components/gallery-3d/narrator";
import { useFullscreen } from "@/components/gallery-3d/fullscreen";
import { ExhibitionMap, Minimap } from "@/components/gallery-3d/exhibition-map";
import { useLiveVisitors, type Pose } from "@/components/gallery-3d/live-visitors";
import { useGroupTour, type GroupRole } from "@/components/gallery-3d/group-tour";
import { hearsOut, type GroupState } from "@/lib/gallery-3d/group";
import { GalleryScene, useHoverCursorReset } from "@/components/gallery-3d/scene";
import type { CameraView } from "@/components/gallery-3d/camera-rig";
import type { ProcessPlay, SpawnRequest, WalkRequest } from "@/components/gallery-3d/scene-types";
import type { Palette } from "@/lib/artworks/palettes";
import type { PublicArtwork } from "@/lib/artworks/schema";
import { ArtistName } from "@/components/artist-name";
import { T } from "@/components/i18n/t";
import { useLang, useT } from "@/components/i18n/use-lang";
import {
  arrivalPoint,
  layoutGallery,
  roomById,
  roomLabel,
  stepBack,
  PHONE_STEP_BACK,
  type Door,
  type RoomId,
  type RoomLayout,
} from "@/lib/gallery-3d/layout";
import { demoEntries, demoSize } from "@/lib/gallery-3d/demo";
import { BASE_FOV } from "@/lib/gallery-3d/zoom";
import { paintingInFront } from "@/lib/gallery-3d/facing";
import { artworkPath } from "@/lib/site";
import { ControlButton, ListenButton, LoadingOverlay } from "@/components/gallery-3d/controls";
import { RoomSelect } from "@/components/gallery-3d/room-select";
import { LivePanel } from "@/components/gallery-3d/live-panel";
import { narrationScript } from "@/components/gallery-3d/narration-script";

export type Gallery3DEntry = { artwork: PublicArtwork; note?: string; noteEn?: string; closing?: boolean };

/** Set when the visitor turned off visiting together. */
const LIVE_OFF_KEY = "mm-live-off";
/** Set when the visitor looks from behind their character (3D.19). */
const VIEW_KEY = "mm-view-behind";

/** How often to check which painting the visitor is standing at. */
const FACING_CHECK_MS = 300;

export default function Gallery3D({
  entries: realEntries,
  palettes,
}: {
  entries: Gallery3DEntry[];
  /** The rooms' colour sets (repository.listPalettes()), admins' own included. */
  palettes: Palette[];
}) {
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
  const nameOf = (r: Pick<RoomLayout, "title" | "code">) => roomLabel(r, lang);
  // For the help: the sections' names, and whether any has rooms for its collections.
  const { sections, hasSubRooms } = useMemo(
    () => ({
      sections: layout.rooms.flatMap((r) => (r.kind === "section" && r.sectionName ? [r.sectionName] : [])),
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
  // Through the eyes, or from behind the visitor's own character (3D.19); remembered on this device.
  const [view, setView] = useState<CameraView>(() => {
    try {
      return localStorage.getItem(VIEW_KEY) === "1" ? "behind" : "eyes";
    } catch {
      return "eyes";
    }
  });
  const toggleView = useCallback(() => {
    setView((v) => {
      const next = v === "eyes" ? "behind" : "eyes";
      try {
        if (next === "behind") localStorage.setItem(VIEW_KEY, "1");
        else localStorage.removeItem(VIEW_KEY);
      } catch {
        // Private mode: the choice lasts for this visit only.
      }
      return next;
    });
  }, []);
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
  const {
    caption,
    recorded,
    speak,
    stop: stopNarration,
    pause,
    resume,
  } = useNarrator(!voiceOn ? "subtitles" : noVoice ? "recordings" : "voice");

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
      // The doorway or painting under the mouse is gone without the mouse having left it.
      document.body.style.cursor = "";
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
  /** The last narration played to its end: a group's followers, a little behind, then hear theirs out too. */
  const [finished, setFinished] = useState(false);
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
    setFinished(false);
    setListeningState(null);
    stopNarration();
  }, [stopNarration]);

  /** Plays the narration of one painting. */
  const listenTo = useCallback(
    (index: number) => {
      listenRef.current = { index, seen: false };
      pausedRef.current = false;
      setPausedState(false);
      setFinished(false);
      setListeningState(index);
      speak(
        narrationScript(layout.items[index], () => playProcess(index), lang),
        () => {
          if (listenRef.current?.index !== index) return;
          listenRef.current = null;
          pausedRef.current = false;
          setPausedState(false);
          setFinished(true);
          setListeningState(null);
        },
        lang,
      );
    },
    [layout, speak, playProcess, lang],
  );

  // In a group (3D.13): a follower who goes somewhere by themselves is on their own until the leader's next move, or
  // until they press "Quay lại nhóm".
  const [group, setGroupState] = useState<GroupRole | null>(null);
  const [strayed, setStrayedState] = useState(false);
  const strayedRef = useRef(false);
  const setStrayed = useCallback((on: boolean) => {
    strayedRef.current = on;
    setStrayedState(on);
  }, []);
  const setGroup = useCallback(
    (next: GroupRole | null) => {
      setGroupState(next);
      setStrayed(false);
    },
    [setStrayed],
  );
  const stray = useCallback(() => setStrayed(true), [setStrayed]);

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
      else if (listen.seen) {
        stray();
        stopListening();
      }
    }, FACING_CHECK_MS);
    return () => clearInterval(id);
  }, [room, stopListening, stray]);

  /** Clicking a painting: walk up to it and show its panel. */
  const selectPainting = useCallback(
    (index: number) => {
      stray();
      if (listenRef.current?.index !== index) stopListening();
      setSelected(index);
      setShowHelp(false);
      walkToPainting(index);
    },
    [walkToPainting, stopListening, stray],
  );

  /**
   * The speaker button under a painting: plays that painting's narration (or stops it), walking up to it first if
   * the visitor is not standing there.
   */
  const toggleListen = useCallback(
    (index: number) => {
      stray();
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
    [layout, stopListening, listenTo, walkToPainting, stray],
  );

  /** The listen button on the card or panel of the painting the visitor is at. */
  const toggleHere = (index: number) => {
    stray();
    if (listening === index) stopListening();
    else listenTo(index);
  };

  // Visiting as a group (3D.13): the leader's room, painting and narration, copied by everyone who typed its code.
  const roomIds = useMemo(() => new Set<string>([layout.lobby.id, ...layout.rooms.map((r) => r.id)]), [layout]);
  const codeOf = useCallback((index: number | null) => (index === null ? null : layout.items[index].artwork.code), [layout]);
  const followGroup = useCallback(
    (s: GroupState) => {
      // The leader's narration ending is not a move: whoever went off by themselves is left alone.
      if (strayedRef.current && s.finished) return;
      setShowHelp(false);
      setStrayed(false);
      if (hearsOut(s, roomRef.current, codeOf(listenRef.current?.index ?? null))) return;
      // This page may not have the leader's work or room, when the exhibition changed since one of them opened it.
      const painting = layout.items.findIndex((item) => item.artwork.code === s.painting);
      if (painting < 0) {
        stopListening();
        setSelected(null);
        if (roomIds.has(s.room)) enterRoom(s.room as RoomId);
        return;
      }
      if (!s.narrating) stopListening();
      else {
        if (listenRef.current?.index !== painting) listenTo(painting);
        setNarrationPaused(s.paused);
      }
      setSelected(s.narrating ? null : painting);
      walkToPainting(painting);
    },
    [layout, roomIds, codeOf, setStrayed, stopListening, enterRoom, listenTo, setNarrationPaused, walkToPainting],
  );
  const groupTour = useGroupTour({
    role: group,
    state: { room: roomId, painting: codeOf(listening ?? selected), narrating: listening !== null, paused, finished },
    onState: followGroup,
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
      stray();
      stopListening();
      setSelected(null);
      setWalkTo({ x, z, id: ++requestId.current });
    },
    [stopListening, stray],
  );

  /** Going to another room stops the narration of a painting left behind. */
  const goToRoom = useCallback(
    (to: RoomId) => {
      stray();
      stopListening();
      setSelected(null);
      setShowHelp(false);
      enterRoom(to);
    },
    [stopListening, enterRoom, stray],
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

  // M opens and closes the plan of the exhibition, F toggles full screen, V the view from behind (not while typing).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (!["m", "f", "v"].includes(key) || e.altKey || e.ctrlKey || e.metaKey) return;
      if ((e.target as HTMLElement | null)?.closest("input, textarea, select, [contenteditable=true]")) return;
      if (key === "m") setShowMap((v) => !v);
      else if (key === "v") toggleView();
      else toggleFullscreen();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleFullscreen, toggleView]);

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
      className={`overflow-hidden bg-[#20232b] ${fullscreen.covering ? "fixed inset-0 z-50" : "relative h-full w-full"}`}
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
            palettes={palettes}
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
            view={view}
            selfAvatar={live.self.avatar}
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
          <RoomSelect
            value={roomId}
            onGo={goToRoom}
            // A native select is as wide as its longest option: keep long sub-room names from covering the buttons beside it.
            className="max-w-[34vw] cursor-pointer truncate rounded-full bg-transparent py-0.5 pr-1 font-semibold outline-offset-2 sm:max-w-[18rem]"
          >
            <option value="lobby">{layout.lobby.title[lang]}</option>
            {/* Sub-rooms are listed under their section, indented. */}
            {layout.rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.kind === "sub" ? `\u00a0\u00a0\u00a0${nameOf(r)}` : r.title[lang]} ({r.items.length})
              </option>
            ))}
          </RoomSelect>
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
          strayed={strayed}
          onRejoin={() => {
            setStrayed(false);
            groupTour.rejoin();
          }}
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
            <li>
              •{" "}
              <T
                vi="Nút hình người ở thanh dưới: nhìn từ sau lưng để thấy nhân vật của mình đi lại; bấm lại để nhìn bằng mắt."
                en="The person button at the bottom: view from behind to see your own character walk; click again to see through its eyes."
              />
            </li>
            <li className="pointer-coarse:hidden">
              •{" "}
              <T
                vi="Máy tính: W/S hoặc ↑/↓ để đi, A/D bước ngang, ←/→ để xoay, M để mở sơ đồ, F để xem toàn màn hình, V để nhìn từ sau lưng."
                en="Keyboard: W/S or ↑/↓ to walk, A/D to step sideways, ←/→ to turn, M for the map, F for full screen, V to view from behind."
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
              onClick={() => toggleHere(atPainting.index)}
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
      {listening !== null && caption && (
        <div className="pointer-events-none absolute inset-x-0 bottom-16 flex flex-col items-center gap-1 px-3 sm:bottom-20">
          <p
            aria-live="polite"
            className="max-w-2xl rounded-xl bg-black/70 px-3 py-1.5 text-center text-sm leading-relaxed text-white sm:px-4 sm:py-2 sm:text-lg [@media(max-height:500px)]:py-1 [@media(max-height:500px)]:text-sm"
          >
            {caption}
          </p>
          {noVoice && voiceOn && !recorded && (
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
              <T {...current.artwork.section.name} />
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
            <T vi="Người vẽ:" en="Artist:" /> {" "}
            <span className="font-semibold text-ink">
              <ArtistName name={current.artwork.artistName} />
            </span>
          </p>
          {current.note && (
            <p className="mt-3 border-l-4 border-frame pl-3 text-sm italic text-ink-soft">
              <T vi={current.note} en={current.noteEn ?? current.note} enLang={current.noteEn ? "en" : "vi"} />
            </p>
          )}
          {current.artwork.description && (
            <p className="mt-3 text-sm leading-relaxed">
              <T
                vi={current.artwork.description}
                en={current.artwork.descriptionEn ?? current.artwork.description}
                enLang={current.artwork.descriptionEn ? "en" : "vi"}
              />
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-1.5">
            <ListenButton
              playing={listening === current.index}
              onClick={() => toggleHere(current.index)}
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
        palettes={palettes}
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
          <ControlButton
            label={t("Nhìn từ sau lưng", "View from behind")}
            title={t("Nhìn từ sau lưng, thấy nhân vật của mình (V)", "View from behind, see your character (V)")}
            onClick={toggleView}
            pressed={view === "behind"}
            iconOnly
          >
            <PersonStanding aria-hidden className="size-4" />
          </ControlButton>

          <ControlButton label={t("Tranh tiếp", "Next work")} onClick={() => step(1)}>
            <ArrowRight aria-hidden className="size-4" />
          </ControlButton>
        </nav>
      )}

      {showMap && (
        <ExhibitionMap layout={layout} palettes={palettes} current={roomId} onGo={goFromMap} onClose={closeMap} />
      )}

      <p className="pointer-events-none absolute bottom-1 right-2 hidden text-[10px] text-white/50 lg:block">
        <T vi="Mô hình 3D" en="3D models" />: Polyfork (polyfork.dev), CC BY 4.0
      </p>
    </div>
  );
}
