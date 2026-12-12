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
  RotateCcw,
  Shuffle,
  Square,
  Users,
  Volume2,
  VolumeX,
  X,
  ZoomOut,
} from "lucide-react";
import { splitSentences, useVietnameseVoice } from "@/components/speech";
import { useNarrator, type Segment } from "@/components/gallery-3d/narrator";
import { useFullscreen } from "@/components/gallery-3d/fullscreen";
import { ExhibitionMap, Minimap } from "@/components/gallery-3d/exhibition-map";
import { EMOTES, useLiveVisitors, type Emote, type Pose } from "@/components/gallery-3d/live-visitors";
import {
  GalleryScene,
  useHoverCursorReset,
  type ProcessPlay,
  type SpawnRequest,
  type WalkRequest,
} from "@/components/gallery-3d/scene";
import type { PublicArtwork } from "@/lib/artworks/schema";
import { ANONYMOUS_ARTIST, mediumLabel, themeLabel } from "@/lib/artworks/schema";
import {
  arrivalPoint,
  layoutGallery,
  roomById,
  roomLabel,
  stepBack,
  PHONE_STEP_BACK,
  type Door,
  type PlacedArtwork,
  type RoomId,
} from "@/lib/gallery-3d/layout";
import { demoEntries, demoSize } from "@/lib/gallery-3d/demo";
import { BASE_FOV } from "@/lib/gallery-3d/zoom";
import { AVATARS, avatarLabel, avatarThumb, type AvatarId } from "@/lib/gallery-3d/avatars";
import { paintingInFront } from "@/lib/gallery-3d/facing";
import { totalMs } from "@/lib/process/timeline";
import { artworkPath } from "@/lib/site";

export type Gallery3DEntry = { artwork: PublicArtwork; note?: string };

/**
 * Audio tour state.
 * walking: gliding to the painting · ready: arrived while paused · speaking: narrating · heard: narration over,
 * waiting for the visitor to go on (as with a real audio guide, nobody is moved along before they are done looking).
 */
type Tour = { index: number; phase: "walking" | "ready" | "speaking" | "heard"; paused: boolean };

/** Set when the visitor turned off visiting together. */
const LIVE_OFF_KEY = "mm-live-off";

/** How often to check which painting the visitor is standing at, outside the tour. */
const FACING_CHECK_MS = 300;

/**
 * What the guide says at a painting: the tour note (only in the tour: notes are written as tour stops), an
 * introduction, the drawing process if there is one (played on the wall, `playProcess`), then the commentary or the
 * student's words.
 */
function tourScript({ artwork, note: tourNote }: PlacedArtwork, playProcess: () => void, inTour: boolean): Segment[] {
  const note = inTour ? tourNote : undefined;
  const sentences: string[] = [];
  if (note) sentences.push(...splitSentences(note));
  sentences.push(
    artwork.artistName === ANONYMOUS_ARTIST
      ? `Đây là bức tranh ${artwork.title}.`
      : `Đây là bức tranh ${artwork.title}, của bạn ${artwork.artistName}.`,
  );
  // Notes often name the medium already ("vẽ bằng màu nước"); only say it when they don't.
  if (artwork.medium && !note?.toLowerCase().includes(mediumLabel(artwork.medium).toLowerCase())) {
    sentences.push(`Tranh vẽ bằng ${mediumLabel(artwork.medium).toLowerCase()}.`);
  }
  const segments: Segment[] = sentences.map((text) => ({ text }));

  if (artwork.processFrames) {
    segments.push({
      text: "Cùng xem bức tranh được vẽ qua từng bước, từ nét chì tới lúc hoàn thành.",
      onStart: playProcess,
      // Stay on this line until the reveal on the wall has finished.
      minMs: totalMs(artwork.processFrames.length) + 300,
    });
  }

  const anonymous = artwork.artistName === ANONYMOUS_ARTIST;
  if (artwork.audioUrl) {
    const fallback = anonymous ? "Lời giới thiệu của người vẽ." : `Lời giới thiệu của bạn ${artwork.artistName}.`;
    segments.push({ text: artwork.narration ?? fallback, audioUrl: artwork.audioUrl });
  } else if (artwork.narration) {
    segments.push(...splitSentences(artwork.narration).map((text) => ({ text })));
  } else if (artwork.description) {
    const [first, ...rest] = splitSentences(artwork.description);
    const lead = anonymous ? "Người vẽ chia sẻ" : `Bạn ${artwork.artistName} chia sẻ`;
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
  const [finished, setFinished] = useState(false);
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

  const vietnamese = useVietnameseVoice();
  const noVietnameseVoice = vietnamese === "no";
  const {
    caption,
    speak,
    stop: stopNarration,
    pause: pauseNarration,
    resume: resumeNarration,
  } = useNarrator(voiceOn && !noVietnameseVoice ? "voice" : "subtitles");

  // Tour state is read by callbacks that fire later (arrival, end of narration), so a ref mirrors it.
  const [tour, setTourState] = useState<Tour | null>(null);
  const tourRef = useRef<Tour | null>(null);
  const pendingArrival = useRef<number | null>(null);
  const setTour = useCallback((next: Tour | null) => {
    tourRef.current = next;
    setTourState(next);
  }, []);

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
   * Outside the tour: the painting whose narration is playing, chosen by the visitor. `seen` turns true once they
   * stand at it, so walking away afterwards stops it (but walking up to it after pressing the button does not).
   */
  const [listening, setListeningState] = useState<number | null>(null);
  const listenRef = useRef<{ index: number; seen: boolean } | null>(null);
  const stopListening = useCallback(() => {
    if (!listenRef.current) return;
    listenRef.current = null;
    setListeningState(null);
    stopNarration();
  }, [stopNarration]);

  const stopTour = useCallback(() => {
    pendingArrival.current = null;
    stopNarration();
    setTour(null);
  }, [stopNarration, setTour]);

  const startTourAt = useCallback(
    (index: number) => {
      if (!layout.items[index]) return;
      listenRef.current = null;
      setListeningState(null);
      stopNarration();
      setShowHelp(false);
      setFinished(false);
      setSelected(index);
      pendingArrival.current = walkToPainting(index);
      setTour({ index, phase: "walking", paused: false });
    },
    [layout, stopNarration, setTour, walkToPainting],
  );

  const narrate = useCallback(
    (index: number) => {
      setTour({ index, phase: "speaking", paused: false });
      speak(tourScript(layout.items[index], () => playProcess(index), true), () => {
        const t = tourRef.current;
        if (t?.index === index) setTour({ ...t, phase: "heard" });
      });
    },
    [layout, speak, setTour, playProcess],
  );

  /** After a painting's narration: on to the next one, or the thank-you screen after the last. */
  const goOn = useCallback(() => {
    const t = tourRef.current;
    if (!t) return;
    if (t.index + 1 < total) {
      startTourAt(t.index + 1);
    } else {
      stopTour();
      setFinished(true);
    }
  }, [startTourAt, stopTour, total]);

  /** Outside the tour: plays the narration of one painting, the same as the tour says there. */
  const listenTo = useCallback(
    (index: number) => {
      listenRef.current = { index, seen: false };
      setListeningState(index);
      speak(tourScript(layout.items[index], () => playProcess(index), false), () => {
        if (listenRef.current?.index !== index) return;
        listenRef.current = null;
        setListeningState(null);
      });
    },
    [layout, speak, playProcess],
  );

  // Outside the tour, which painting the visitor stands at (polled from the per-frame pose, so React only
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

  const onArrive = useCallback(
    (id: number) => {
      const t = tourRef.current;
      if (!t || t.phase !== "walking" || id !== pendingArrival.current) return;
      pendingArrival.current = null;
      if (t.paused) setTour({ ...t, phase: "ready" });
      else narrate(t.index);
    },
    [narrate, setTour],
  );

  const pauseTour = useCallback(() => {
    const t = tourRef.current;
    if (!t || t.paused) return;
    pauseNarration();
    setTour({ ...t, paused: true });
  }, [pauseNarration, setTour]);

  const resumeTour = useCallback(() => {
    const t = tourRef.current;
    if (!t || !t.paused) return;
    if (t.phase === "speaking") {
      setTour({ ...t, paused: false });
      resumeNarration();
    } else if (t.phase === "ready") {
      narrate(t.index);
    } else {
      setTour({ ...t, paused: false });
    }
  }, [narrate, resumeNarration, setTour]);

  /** Clicking a painting: during the tour, continue the tour from there; otherwise walk up and show its panel. */
  const selectPainting = useCallback(
    (index: number) => {
      if (tourRef.current) {
        startTourAt(index);
        return;
      }
      if (listenRef.current?.index !== index) stopListening();
      setSelected(index);
      setShowHelp(false);
      setFinished(false);
      walkToPainting(index);
    },
    [startTourAt, walkToPainting, stopListening],
  );

  // /gallery/3d?tranh=<code> (from an artwork page) opens in front of that painting. Read once, in the browser:
  // this component never renders on the server, and the page stays static.
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("tranh");
    const index = code ? layout.items.findIndex((item) => item.artwork.code === code) : -1;
    if (index >= 0) selectPainting(index);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on arrival
  }, []);

  const walkFloor = useCallback(
    (x: number, z: number) => {
      if (tourRef.current) stopTour();
      stopListening();
      setSelected(null);
      setWalkTo({ x, z, id: ++requestId.current });
    },
    [stopTour, stopListening],
  );

  const onManualMove = useCallback(() => {
    if (tourRef.current) stopTour();
  }, [stopTour]);

  /** Going through a door yourself ends the tour, which would otherwise pull you back. */
  const goToRoom = useCallback(
    (to: RoomId) => {
      if (tourRef.current) stopTour();
      stopListening();
      setSelected(null);
      setShowHelp(false);
      setFinished(false);
      enterRoom(to);
    },
    [stopTour, stopListening, enterRoom],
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

  // While visiting a room, fetch the next one's images in visiting order (from the hall: the first room, where
  // the tour starts).
  const nextRoomTextures = useMemo(() => {
    const next = layout.rooms[layout.rooms.indexOf(room) + 1];
    if (!next) return [];
    return next.items.map((i) => i.artwork.textureUrl ?? i.artwork.imageUrl);
  }, [layout, room]);

  const step = (delta: number) => {
    const from = tour?.index ?? selected;
    const next = from === null ? (delta > 0 ? 0 : total - 1) : (from + delta + total) % total;
    if (tour) startTourAt(next);
    else selectPainting(next);
  };

  const activeIndex = tour?.index ?? selected;
  const current = !tour && selected !== null ? layout.items[selected] : null;
  const touring = tour ? layout.items[tour.index] : null;
  // Standing at a painting on your own: a card to listen to it, unless something else already fills that spot.
  const atPainting =
    !tour && !current && !showHelp && !finished && facing !== null && layout.items[facing]?.room === room.id
      ? layout.items[facing]
      : null;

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
        aria-label="Phòng tranh 3D"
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
            onWalk={walkFloor}
            onArrive={onArrive}
            onManualMove={onManualMove}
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
            {roomLabel(room)}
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
          <span className="sm:hidden max-[400px]:sr-only [@media(max-height:500px)]:sr-only">Danh sách</span>
          <span className="hidden sm:inline [@media(max-height:500px)]:sr-only">Xem dạng danh sách</span>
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
            <span className="max-sm:sr-only [@media(max-height:500px)]:sr-only">Cách tham quan</span>
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={fullscreen.full ? "Thoát toàn màn hình" : "Xem toàn màn hình"}
            title={fullscreen.full ? "Thoát toàn màn hình (Esc)" : "Xem toàn màn hình (F)"}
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
          <span className="sr-only">Đi tới khu</span>
          <select
            value={roomId}
            onChange={(e) => goToRoom(e.target.value as RoomId)}
            // A native select is as wide as its longest option: keep long sub-room names from covering the buttons beside it.
            className="max-w-[34vw] cursor-pointer truncate rounded-full bg-transparent py-0.5 pr-1 font-semibold outline-offset-2 sm:max-w-[18rem]"
          >
            <option value="lobby">{layout.lobby.title}</option>
            {/* Sub-rooms are listed under their section, indented. */}
            {layout.rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.kind === "sub" ? `\u00a0\u00a0\u00a0${roomLabel(r)}` : r.title} ({r.items.length})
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
        />
      )}

      {showHelp && (
        <div className="absolute left-1/2 top-12 max-h-[calc(100%-8rem)] w-[min(92vw,26rem)] -translate-x-1/2 overflow-y-auto rounded-2xl bg-white/92 p-3.5 text-[13px] shadow-lg sm:top-16 sm:max-h-[calc(100%-9rem)] sm:p-4 sm:text-sm backdrop-blur [@media(max-height:500px)]:top-3 [@media(max-height:500px)]:max-h-[calc(100%-5rem)] [@media(max-height:500px)]:w-[min(60vw,26rem)]">
          <p className="font-display text-[15px] font-semibold sm:text-base">Chào mừng đến phòng tranh</p>
          <ul className="mt-2 space-y-1 text-ink-soft">
            <li>
              • Mỗi khu là một phòng riêng:{" "}
              {layout.rooms
                .filter((r) => r.kind === "section")
                .map((r) => r.title.replace("Khu ", ""))
                .join(", ")}
              . Bấm vào cửa hoặc đi thẳng vào cửa để sang phòng, hay chọn phòng ở ô phía trên.
              {layout.rooms.some((r) => r.kind === "sub") &&
                " Khu nhiều tranh có thêm các phòng nhỏ theo bộ sưu tập, vào qua lối vòm hai bên phòng."}
            </li>
            <li>
              • Bấm “Tour có thuyết minh” để được dẫn đi xem từng bức tranh qua các phòng và nghe giới thiệu. Nghe xong,
              bấm “Đi tiếp” khi bạn muốn sang bức sau.
            </li>
            <li>• Tự đi xem: đứng trước một bức tranh rồi bấm “Nghe thuyết minh” để nghe riêng bức đó.</li>
            <li>• Hoặc tự do: kéo chuột/vuốt để nhìn, bấm xuống sàn để đi tới, bấm vào tranh để xem.</li>
            <li>
              • Muốn nhìn gần nét vẽ: <span className="pointer-fine:hidden">mở rộng hai ngón trên màn hình</span>
              <span className="pointer-coarse:hidden">lăn chuột</span> để phóng to, đứng yên tại chỗ.
            </li>
            {/* Keyboard help only where there is a mouse, not on phones and tablets. */}
            <li>• Bản đồ nhỏ ở góc cho biết bạn đang đứng đâu và nhìn hướng nào; bấm vào để xem sơ đồ cả triển lãm.</li>
            <li>• Nút ở góc trên bên phải để xem toàn màn hình, bấm lại để thoát.</li>
            <li className="pointer-coarse:hidden">
              • Máy tính: W/S hoặc ↑/↓ để đi, A/D bước ngang, ←/→ để xoay, M để mở sơ đồ, F để xem toàn màn hình.
            </li>
          </ul>
          <button
            type="button"
            onClick={() => startTourAt(0)}
            className="mt-3 inline-flex items-center gap-2 rounded-full bg-accent px-3.5 py-1.5 font-semibold text-white hover:bg-accent/90 sm:px-4 sm:py-2"
          >
            <Headphones aria-hidden className="size-4" /> Bắt đầu tour có thuyết minh
          </button>
          {/* Below lg the corner credit would sit under the control bar, so it lives here. */}
          <p className="mt-3 text-[11px] text-ink-soft/80 lg:hidden">Mô hình 3D: Polyfork (polyfork.dev), CC BY 4.0</p>
        </div>
      )}

      {/* During the tour: which painting we are at. */}
      {touring && tour && (
        <div className="absolute left-1/2 top-[5.25rem] w-[min(88vw,22rem)] -translate-x-1/2 rounded-xl bg-white/90 px-3 py-1.5 text-center sm:w-[min(92vw,24rem)] sm:rounded-2xl sm:px-4 sm:py-2.5 shadow-lg backdrop-blur sm:top-16 [@media(max-height:500px)]:top-12 [@media(max-height:500px)]:w-[min(60vw,24rem)] [@media(max-height:500px)]:py-1.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-accent sm:text-xs">
            Tour có thuyết minh · {tour.index + 1}/{total}
            {tour.paused ? " · Đang tạm dừng" : tour.phase === "heard" ? " · Đã nghe xong" : ""}
          </p>
          <p className="font-display text-base font-bold leading-snug sm:text-lg [@media(max-height:500px)]:text-base">{touring.artwork.title}</p>
          <p className="text-xs text-ink-soft sm:text-sm">
            {touring.artwork.artistName} ·{" "}
            <Link href={artworkPath(touring.artwork.code)} className="font-semibold text-accent hover:underline">
              Xem chi tiết
            </Link>
          </p>
        </div>
      )}

      {/* Free visit, standing at a painting: listen to it, or open its panel. */}
      {atPainting && (
        <div className="absolute left-1/2 top-[5.25rem] w-[min(88vw,22rem)] -translate-x-1/2 rounded-xl bg-white/90 px-3 py-2 text-center shadow-lg backdrop-blur sm:top-16 sm:w-[min(92vw,24rem)] sm:rounded-2xl sm:px-4 sm:py-2.5 [@media(max-height:500px)]:top-12 [@media(max-height:500px)]:w-[min(60vw,24rem)] [@media(max-height:500px)]:py-1.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-accent sm:text-xs">Trước mặt bạn</p>
          <p className="font-display text-base font-bold leading-snug sm:text-lg">{atPainting.artwork.title}</p>
          <div className="mt-1.5 flex flex-wrap justify-center gap-1.5">
            <ListenButton
              playing={listening === atPainting.index}
              onClick={() => (listening === atPainting.index ? stopListening() : listenTo(atPainting.index))}
            />
            <button
              type="button"
              onClick={() => setSelected(atPainting.index)}
              className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 px-3 py-1 text-[13px] font-semibold hover:bg-wall-deep sm:text-sm"
            >
              <Info aria-hidden className="size-4" /> Thông tin
            </button>
          </div>
        </div>
      )}

      {/* Subtitles */}
      {(tour || listening !== null) && (caption || noVietnameseVoice) && (
        <div className="pointer-events-none absolute inset-x-0 bottom-16 flex flex-col items-center gap-1 px-3 sm:bottom-20">
          {caption && (
            <p
              aria-live="polite"
              className="max-w-2xl rounded-xl bg-black/70 px-3 py-1.5 text-center text-sm leading-relaxed text-white sm:px-4 sm:py-2 sm:text-lg [@media(max-height:500px)]:py-1 [@media(max-height:500px)]:text-sm"
            >
              {caption}
            </p>
          )}
          {noVietnameseVoice && voiceOn && (
            <p className="rounded-full bg-black/65 px-3 py-1 text-xs text-white">
              Máy chưa có giọng đọc tiếng Việt nên đang hiện phụ đề.
            </p>
          )}
        </div>
      )}

      {/* Free-visit artwork panel */}
      {current && (
        <aside
          key={current.artwork.code}
          aria-label="Thông tin tác phẩm"
          className="absolute inset-x-2 bottom-16 max-h-[36vh] overflow-y-auto rounded-2xl bg-white/95 p-3.5 shadow-xl sm:bottom-20 sm:p-4 backdrop-blur sm:inset-x-auto sm:bottom-auto sm:right-4 sm:top-16 sm:max-h-[calc(100%-9rem)] sm:w-80"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">
              {themeLabel(current.artwork.theme)}
            </p>
            <button
              type="button"
              onClick={() => setSelected(null)}
              aria-label="Đóng"
              className="-m-1 rounded-full p-1 text-ink-soft hover:bg-wall-deep"
            >
              <X aria-hidden className="size-4" />
            </button>
          </div>
          <h2 className="mt-1 font-display text-lg font-bold leading-snug sm:text-xl">{current.artwork.title}</h2>
          <p className="text-sm text-ink-soft">
            Người vẽ: <span className="font-semibold text-ink">{current.artwork.artistName}</span>
          </p>
          {current.note && (
            <p className="mt-3 border-l-4 border-frame pl-3 text-sm italic text-ink-soft">{current.note}</p>
          )}
          {current.artwork.description && <p className="mt-3 text-sm leading-relaxed">{current.artwork.description}</p>}
          <div className="mt-3">
            <ListenButton
              playing={listening === current.index}
              onClick={() => (listening === current.index ? stopListening() : listenTo(current.index))}
            />
          </div>
          {current.artwork.narration && (
            <p className="mt-2 text-xs leading-relaxed text-ink-soft">{current.artwork.narration}</p>
          )}
          {current.artwork.processFrames && (
            <button
              type="button"
              onClick={() => playProcess(current.index)}
              className="mt-3 flex items-center gap-2 rounded-full bg-ink px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-ink/85"
            >
              <Layers aria-hidden className="size-4" /> Xem quá trình vẽ trên tường
            </button>
          )}
          <Link
            href={artworkPath(current.artwork.code)}
            className="mt-3 block text-sm font-semibold text-accent hover:underline"
          >
            Mở trang tác phẩm (có mã QR)
          </Link>
        </aside>
      )}

      {finished && (
        <div className="absolute left-1/2 top-1/2 w-[min(88vw,24rem)] -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white/95 p-4 text-center sm:p-5 shadow-xl backdrop-blur">
          <p className="font-display text-lg font-bold sm:text-xl">Cảm ơn bạn đã tham quan!</p>
          <p className="mt-1 text-sm text-ink-soft">Bạn đã xem hết {total} bức tranh trong tour.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => startTourAt(0)}
              className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent/90"
            >
              Nghe lại từ đầu
            </button>
            <button
              type="button"
              onClick={() => setFinished(false)}
              className="rounded-full border border-ink/15 px-4 py-2 text-sm font-semibold hover:bg-wall-deep"
            >
              Tự do dạo quanh
            </button>
          </div>
        </div>
      )}

      {/* Where am I: the current room's plan. Bottom left on computers; on phones top right, only while nothing
          else (help, tour card, painting panel) is open there. */}
      <Minimap
        room={room}
        poseRef={poseRef}
        others={live.poses}
        title={roomLabel(room)}
        onOpen={() => setShowMap(true)}
        className={`absolute right-2.5 top-12 w-36 sm:bottom-3 sm:left-4 sm:right-auto sm:top-auto sm:w-52 [@media(max-height:500px)]:hidden ${
          tour || current || showHelp || atPainting ? "max-sm:hidden" : ""
        }`}
      />

      {/* Zoomed in (pinch or wheel): one tap back to the normal view, just above the controls. */}
      {zoomed && (
        <button
          type="button"
          onClick={() => setZoomReset((n) => n + 1)}
          className="absolute inset-x-0 bottom-[calc(max(0.5rem,env(safe-area-inset-bottom))+3rem)] mx-auto flex w-fit items-center gap-1.5 rounded-full bg-black/65 px-3 py-1.5 text-[13px] font-semibold text-white shadow-lg backdrop-blur sm:bottom-[4.25rem] sm:text-sm"
        >
          <ZoomOut aria-hidden className="size-4" /> Thu nhỏ lại
        </button>
      )}

      {/* Bottom controls */}
      {total > 0 && (
        <nav
          aria-label="Điều hướng tour"
          className="absolute inset-x-0 bottom-[max(0.5rem,env(safe-area-inset-bottom))] mx-auto flex w-fit max-w-[calc(100%-1rem)] items-center gap-0.5 rounded-full bg-white/90 p-1 shadow-lg sm:bottom-3 sm:gap-1 sm:p-1.5 backdrop-blur"
        >
          <ControlButton label="Tranh trước" onClick={() => step(-1)}>
            <ArrowLeft aria-hidden className="size-4" />
          </ControlButton>

          {tour ? (
            <>
              {tour.phase === "heard" ? (
                <>
                  <ControlButton label="Nghe lại" onClick={() => narrate(tour.index)} iconOnly>
                    <RotateCcw aria-hidden className="size-4" />
                  </ControlButton>
                  <button
                    type="button"
                    onClick={goOn}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-accent px-3.5 py-1.5 text-[13px] font-semibold text-white hover:bg-accent/90 sm:px-4 sm:py-2 sm:text-sm"
                  >
                    {tour.index + 1 < total ? "Đi tiếp" : "Kết thúc tour"} <ArrowRight aria-hidden className="size-4" />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={tour.paused ? resumeTour : pauseTour}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-accent px-3.5 py-1.5 text-[13px] font-semibold text-white hover:bg-accent/90 sm:px-4 sm:py-2 sm:text-sm"
                >
                  {tour.paused ? <Play aria-hidden className="size-4" /> : <Pause aria-hidden className="size-4" />}
                  {tour.paused ? "Tiếp tục" : "Tạm dừng"}
                </button>
              )}
              <ControlButton label={voiceOn ? "Tắt giọng đọc" : "Bật giọng đọc"} onClick={() => setVoiceOn((v) => !v)} iconOnly>
                {voiceOn ? <Volume2 aria-hidden className="size-4" /> : <VolumeX aria-hidden className="size-4" />}
              </ControlButton>
              <ControlButton label="Dừng tour" onClick={stopTour} iconOnly>
                <Square aria-hidden className="size-4" />
              </ControlButton>
            </>
          ) : (
            <>
              <span className="hidden min-w-14 text-center text-sm font-semibold tabular-nums sm:inline">
                {selected === null ? `${total} tranh` : `${selected + 1}/${total}`}
              </span>
              <button
                type="button"
                onClick={() => startTourAt(selected ?? 0)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-accent px-3.5 py-1.5 text-[13px] font-semibold text-white hover:bg-accent/90 sm:px-4 sm:py-2 sm:text-sm"
              >
                <Headphones aria-hidden className="size-4" /> Tour có thuyết minh
              </button>
            </>
          )}

          <ControlButton label="Tranh tiếp" onClick={() => step(1)}>
            <ArrowRight aria-hidden className="size-4" />
          </ControlButton>
        </nav>
      )}

      {showMap && <ExhibitionMap layout={layout} current={roomId} onGo={goFromMap} onClose={closeMap} />}

      <p className="pointer-events-none absolute bottom-1 right-2 hidden text-[10px] text-white/50 lg:block">
        Mô hình 3D: Polyfork (polyfork.dev), CC BY 4.0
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
}) {
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const [sent, setSent] = useState<Emote | null>(null);
  const sentTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(sentTimer.current), []);

  const label = !on ? "Đang xem một mình" : !connected ? "Đang kết nối…" : others === 0 ? "Chỉ có bạn ở khu này" : `${others + 1} người ở khu này`;
  const emote = (emoji: Emote) => {
    if (!onEmote(emoji)) return;
    setSent(emoji);
    clearTimeout(sentTimer.current);
    sentTimer.current = setTimeout(() => setSent(null), 1500);
  };

  return (
    <div className="absolute left-2.5 top-12 sm:left-4 sm:top-16 [@media(max-height:500px)]:top-12">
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
            Ai đang mở phòng tranh cùng khu sẽ thấy nhau đi lại.
            {on && (
              <>
                {" "}
                Bạn là <span className="font-semibold text-ink">{name}</span>.
              </>
            )}
          </p>
          {on && (
            <div className="mt-2 flex items-center gap-2 rounded-xl bg-wall-deep/60 p-1.5">
              <Image src={avatarThumb(avatar)} alt="" width={44} height={44} className="size-11 shrink-0" unoptimized />
              <p className="min-w-0 flex-1 text-xs leading-snug text-ink-soft">
                Mọi người thấy bạn là
                <br />
                <span className="font-semibold text-ink">{avatarLabel(avatar)}</span>
                {!picked && " (ngẫu nhiên)"}
              </p>
              <button
                type="button"
                onClick={() => setPicking((v) => !v)}
                aria-expanded={picking}
                className="shrink-0 rounded-full bg-white px-2.5 py-1 text-xs font-semibold shadow-sm hover:bg-wall"
              >
                {picking ? "Xong" : "Đổi"}
              </button>
            </div>
          )}
          {on && picking && (
            <div className="mt-2">
              <div className="grid grid-cols-5 gap-1" role="radiogroup" aria-label="Chọn nhân vật">
                {AVATARS.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    role="radio"
                    aria-checked={picked && a.id === avatar}
                    aria-label={a.label}
                    title={a.label}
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
                <Shuffle aria-hidden className="size-3.5" /> Để máy chọn ngẫu nhiên
              </button>
            </div>
          )}
          {on && (
            <div className="mt-2 flex items-center gap-1" role="group" aria-label="Gửi biểu cảm cho mọi người">
              {EMOTES.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => emote(e)}
                  disabled={!connected}
                  aria-label={`Gửi ${e}`}
                  className="rounded-full p-1.5 text-xl leading-none hover:bg-wall-deep disabled:opacity-40"
                >
                  {e}
                </button>
              ))}
              {sent && <span className="ml-1 text-xs text-ink-soft">Đã gửi {sent}</span>}
            </div>
          )}
          <label className="mt-2 flex cursor-pointer items-center gap-2 text-ink-soft">
            <input type="checkbox" checked={on} onChange={onToggle} className="size-4 accent-accent" />
            Tham quan cùng mọi người
          </label>
        </div>
      )}
    </div>
  );
}

/** Starts or stops a painting's narration outside the tour. */
function ListenButton({ playing, onClick }: { playing: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-[13px] font-semibold text-white hover:bg-accent/90 sm:text-sm"
    >
      {playing ? <Square aria-hidden className="size-4" /> : <Headphones aria-hidden className="size-4" />}
      {playing ? "Dừng nghe" : "Nghe thuyết minh"}
    </button>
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
      <p className="font-display text-lg font-semibold">Đang mở cửa phòng tranh…</p>
      <div className="h-2 w-56 overflow-hidden rounded-full bg-wall-deep">
        <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${Math.round(progress)}%` }} />
      </div>
      <p className="text-sm tabular-nums text-ink-soft">{Math.round(progress)}%</p>
    </div>
  );
}
