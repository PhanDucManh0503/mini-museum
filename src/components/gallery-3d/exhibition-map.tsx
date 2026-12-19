"use client";

import { useEffect, useRef, type RefObject } from "react";
import { DoorOpen, Map as MapIcon, MapPin, X } from "lucide-react";
import type { Pose, RemotePose } from "@/components/gallery-3d/live-visitors";
import { T } from "@/components/i18n/t";
import { useLang, useT } from "@/components/i18n/use-lang";
import type { Palette } from "@/lib/artworks/palettes";
import { roomLabel, type GalleryLayout, type RoomId, type RoomLayout } from "@/lib/gallery-3d/layout";
import { roomColours } from "@/lib/gallery-3d/room-colours";

/**
 * Wayfinding for the 3D gallery, the way a museum does it: a printed-style plan of the whole exhibition (the hall
 * in the middle, each section on the side of the hall its door is on, its sub-rooms listed inside), and a small
 * plan of the current room in the corner with "you are here" and the way you face.
 */

/* ---------------------------------------------------------------------------------- whole exhibition */

export function ExhibitionMap({
  layout,
  palettes,
  current,
  onGo,
  onClose,
}: {
  layout: GalleryLayout;
  /** The colour sets read (repository.listPalettes()): each section's card wears its room's accent colour. */
  palettes: readonly Palette[];
  current: RoomId;
  onGo: (id: RoomId) => void;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const lang = useLang();
  const t = useT();
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const sections = layout.rooms.filter((r) => r.kind === "section");
  const tourOrder = (id: RoomId) => sections.findIndex((r) => r.id === id) + 1;
  // Each section on the side of the hall its door is on, west (entrance) to east, as you meet them walking in.
  const side = (wall: "north" | "south") =>
    layout.lobby.doors
      .filter((d) => d.wall === wall)
      .sort((a, b) => a.along - b.along)
      .map((d) => sections.find((r) => r.id === d.to))
      .filter((r): r is RoomLayout => Boolean(r));
  const currentRoom = layout.rooms.find((r) => r.id === current);
  const currentSection = current === "lobby" ? null : currentRoom?.section;

  const card = (room: RoomLayout, wall: "north" | "south") => {
    const palette = roomColours(palettes, room.palette);
    const subs = layout.rooms.filter((r) => r.kind === "sub" && r.section === room.section);
    const here = room.section === currentSection;
    return (
      // North of the hall the doorway stub is below the card, south of it above.
      <div key={room.id} className={`flex justify-end ${wall === "north" ? "flex-col" : "flex-col-reverse"}`}>
        <div
          className={`overflow-hidden rounded-xl border bg-white text-left shadow-sm ${here ? "border-accent ring-2 ring-accent" : "border-ink/10"}`}
        >
          <button
            type="button"
            onClick={() => onGo(room.id)}
            className="flex w-full items-start gap-2 p-2.5 text-left hover:bg-wall/60"
            style={{ borderTop: `6px solid ${palette.accent}` }}
          >
            <span
              className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white"
              style={{ background: palette.accent }}
              title={t("Thứ tự trong tour", "Order in the tour")}
            >
              {tourOrder(room.id)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold leading-tight">{room.title[lang]}</span>
              <span className="block text-xs text-ink-soft">
                {t(
                  `${room.total} tác phẩm${subs.length ? ` · ${subs.length} phòng nhỏ` : ""}`,
                  `${room.total} ${room.total === 1 ? "work" : "works"}${
                    subs.length ? ` · ${subs.length} small ${subs.length === 1 ? "room" : "rooms"}` : ""
                  }`,
                )}
              </span>
              {current === room.id && <YouAreHere className="mt-1" />}
            </span>
          </button>
          {subs.length > 0 && (
            <ul className="flex flex-wrap gap-1 border-t border-ink/10 p-2">
              {subs.map((sub) => (
                <li key={sub.id}>
                  <button
                    type="button"
                    onClick={() => onGo(sub.id)}
                    aria-current={current === sub.id ? "location" : undefined}
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs ${
                      current === sub.id ? "border-accent bg-accent text-white" : "border-ink/15 bg-wall/50 hover:bg-white"
                    }`}
                  >
                    {current === sub.id && <MapPin aria-hidden className="size-3" />}
                    <span className="font-semibold">{sub.code}</span> {sub.title[lang]} · {sub.items.length}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {/* The doorway joining it to the hall. */}
        <span aria-hidden className="mx-auto h-3 w-3 border-x-2 border-ink/25" />
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="map-heading"
      className="absolute inset-0 z-30 flex items-center justify-center bg-black/45 p-2 backdrop-blur-[2px] sm:p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="max-h-full w-[min(100%,46rem)] overflow-y-auto rounded-2xl bg-wall p-3 shadow-2xl sm:p-5">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <h2 id="map-heading" className="flex items-center gap-2 font-display text-lg font-bold sm:text-xl">
              <MapIcon aria-hidden className="size-5 text-accent" /> <T vi="Sơ đồ triển lãm" en="Exhibition map" />
            </h2>
            <p className="text-xs text-ink-soft sm:text-sm">
              <T vi="Bạn đang ở:" en="You are in:" />{" "}
              <strong className="text-ink">
                {roomLabel(currentRoom ?? layout.lobby, lang)}
              </strong>
              .{" "}
              <T
                vi="Bấm vào một khu hay phòng để đi tới. Số trong vòng tròn là thứ tự của tour."
                en="Click a section or room to go there. The number in the circle is its order in the tour."
              />
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={t("Đóng sơ đồ", "Close the map")}
            className="-m-1 rounded-full p-1.5 text-ink-soft hover:bg-wall-deep"
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 items-end gap-2 sm:gap-3">{side("north").map((r) => card(r, "north"))}</div>
        <button
          type="button"
          onClick={() => onGo("lobby")}
          className={`relative my-0 flex w-full items-center justify-center gap-2 rounded-xl border-2 px-3 py-3 font-display font-bold ${
            current === "lobby" ? "border-accent bg-accent-soft/70" : "border-ink/20 bg-white/70 hover:bg-white"
          }`}
        >
          <span className="absolute left-2 inline-flex items-center gap-1 text-[11px] font-sans font-semibold text-ink-soft">
            <DoorOpen aria-hidden className="size-4" /> <T vi="Lối vào" en="Entrance" />
          </span>
          <T vi="Sảnh chính" en="Main hall" />
          {current === "lobby" && <YouAreHere className="absolute right-2" />}
        </button>
        <div className="grid grid-cols-2 items-start gap-2 sm:gap-3">{side("south").map((r) => card(r, "south"))}</div>
      </div>
    </div>
  );
}

function YouAreHere({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-0.5 rounded-full bg-accent px-1.5 py-0.5 font-sans text-[10px] font-semibold text-white ${className}`}
    >
      <MapPin aria-hidden className="size-3" /> <T vi="Bạn ở đây" en="You are here" />
    </span>
  );
}

/* ------------------------------------------------------------------------------------- current room */

/** Others shown at most: the same cap as the live-visitors list. */
const MAX_OTHERS = 20;
/** The minimap is at most twice as wide as tall; a longer room scrolls with the visitor. */
const MINIMAP_ASPECT = 2;

/**
 * Plan of the current room, north up and the entrance on the left, to scale: walls, doorways in the colour of the
 * room behind them, the paintings on the walls, other visitors, and you with the way you are facing. A room longer
 * than the map shows the part around you, and a bar below shows which part of the room that is. Positions are read
 * every frame from refs and written straight into the SVG, so the page does not re-render while walking.
 */
export function Minimap({
  room,
  palettes,
  poseRef,
  others,
  title,
  onOpen,
  className = "",
}: {
  room: RoomLayout;
  /** The colour sets read: a doorway is drawn in the colour of the room behind it. */
  palettes: readonly Palette[];
  poseRef: RefObject<Pose | null>;
  others?: RefObject<Map<string, RemotePose>>;
  title: string;
  onOpen: () => void;
  className?: string;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const t = useT();
  const youRef = useRef<SVGGElement>(null);
  const othersRef = useRef<SVGGElement>(null);
  const windowRef = useRef<HTMLSpanElement>(null);
  const L = room.length;
  const W = room.width;
  const pad = 0.8;
  const fullW = L + 2 * pad;
  const viewH = W + 2 * pad;
  const viewW = Math.min(fullW, viewH * MINIMAP_ASPECT);
  const scrolls = viewW < fullW;
  // Centre of the visible part, kept inside the room.
  const centreAt = (x: number) => Math.min(Math.max(x, -fullW / 2 + viewW / 2), fullW / 2 - viewW / 2);
  const viewBox = (x: number) => `${centreAt(x) - viewW / 2} ${-viewH / 2} ${viewW} ${viewH}`;

  useEffect(() => {
    let frame = 0;
    const draw = () => {
      const pose = poseRef.current;
      if (pose && youRef.current) {
        // Camera yaw: 0 looks toward -z (up on the map), -PI/2 toward +x (right): the SVG rotation is -yaw.
        youRef.current.setAttribute("transform", `translate(${pose.x} ${pose.z}) rotate(${(-pose.yaw * 180) / Math.PI})`);
        if (scrolls) {
          svgRef.current?.setAttribute("viewBox", viewBox(pose.x));
          if (windowRef.current) {
            windowRef.current.style.left = `${((centreAt(pose.x) - viewW / 2 + fullW / 2) / fullW) * 100}%`;
          }
        }
      }
      const dots = othersRef.current?.children;
      if (dots) {
        const list = [...(others?.current?.values() ?? [])];
        for (let i = 0; i < dots.length; i++) {
          const p = list[i];
          dots[i].setAttribute("visibility", p ? "visible" : "hidden");
          if (p) dots[i].setAttribute("transform", `translate(${p.x} ${p.z})`);
        }
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
    // viewBox and centreAt only depend on the room's size, which the other dependencies cover.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poseRef, others, scrolls, viewW, fullW]);

  const wallLine = 0.35;
  const along = (wall: string, a: number, w: number) => {
    switch (wall) {
      case "north":
        return { x1: a - w / 2, y1: -W / 2, x2: a + w / 2, y2: -W / 2 };
      case "south":
        return { x1: a - w / 2, y1: W / 2, x2: a + w / 2, y2: W / 2 };
      case "west":
        return { x1: -L / 2, y1: a - w / 2, x2: -L / 2, y2: a + w / 2 };
      default:
        return { x1: L / 2, y1: a - w / 2, x2: L / 2, y2: a + w / 2 };
    }
  };

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={t(`Bạn đang ở ${title}. Mở sơ đồ triển lãm`, `You are in ${title}. Open the exhibition map`)}
      className={`group rounded-xl bg-white/88 p-1.5 text-left shadow-lg backdrop-blur hover:bg-white ${className}`}
    >
      <span className="mb-1 flex items-center gap-1 px-0.5 text-[11px] font-semibold leading-tight text-ink">
        <MapPin aria-hidden className="size-3 shrink-0 text-accent" />
        <span className="min-w-0 flex-1 truncate">{title}</span>
        <MapIcon aria-hidden className="size-3.5 shrink-0 text-ink-soft group-hover:text-accent" />
      </span>
      <svg ref={svgRef} viewBox={viewBox(room.start.x)} className="block h-auto w-full" aria-hidden>
        <rect x={-L / 2} y={-W / 2} width={L} height={W} fill="#f7f7f5" stroke="#555b6b" strokeWidth={wallLine} />
        {room.items.map((item) => {
          const seg =
            item.wall === "east"
              ? along("east", item.position[2], item.width)
              : along(item.wall, item.position[0], item.width);
          return <line key={item.artwork.code} {...seg} stroke="#2a2d36" strokeWidth={0.9} strokeLinecap="butt" />;
        })}
        {room.doors.map((door) => (
          <line
            key={`${door.wall}${door.along}${door.to}`}
            {...along(door.wall, door.along, door.width)}
            stroke={roomColours(palettes, door.palette).accent}
            strokeWidth={1.1}
          />
        ))}
        <g ref={othersRef}>
          {Array.from({ length: MAX_OTHERS }, (_, i) => (
            <circle key={i} r={0.45} fill="#6b7280" visibility="hidden" />
          ))}
        </g>
        <g ref={youRef}>
          {/* View cone, then the dot. Drawn pointing up (-y), rotated by the camera's yaw. */}
          <path d="M0 0 L-2.2 -4.2 A4.7 4.7 0 0 1 2.2 -4.2 Z" fill="#2747b8" opacity={0.28} />
          <circle r={0.75} fill="#2747b8" stroke="white" strokeWidth={0.3} />
        </g>
      </svg>
      {scrolls && (
        // The whole room's length, and the part the map shows.
        <span aria-hidden className="relative mt-1 block h-1 rounded-full bg-ink/10">
          <span
            ref={windowRef}
            className="absolute inset-y-0 rounded-full bg-accent/60"
            style={{ width: `${(viewW / fullW) * 100}%`, left: `${((centreAt(room.start.x) - viewW / 2 + fullW / 2) / fullW) * 100}%` }}
          />
        </span>
      )}
    </button>
  );
}
