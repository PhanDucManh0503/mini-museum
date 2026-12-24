"use client";

import { Suspense, useEffect, type RefObject } from "react";
import { useGLTF, useTexture } from "@react-three/drei";
import type { Palette } from "@/lib/artworks/palettes";
import type { Door, RoomLayout } from "@/lib/gallery-3d/layout";
import { visitorLook, type Pose } from "@/components/gallery-3d/live-visitors";
import { avatarModel } from "@/lib/gallery-3d/avatars";
import { roomColours } from "@/lib/gallery-3d/room-colours";
import { CameraRig, type CameraView } from "@/components/gallery-3d/camera-rig";
import { RemoteVisitor, ROOM_EXTRAS, SelfFigure } from "@/components/gallery-3d/figures";
import type { AvatarId } from "@/lib/gallery-3d/avatars";
import { Painting } from "@/components/gallery-3d/painting";
import { Doorway, Furnishings, Room } from "@/components/gallery-3d/room";
import type { LiveVisitors, ProcessPlay, SpawnRequest, WalkRequest } from "@/components/gallery-3d/scene-types";

/**
 * One room of the 3D gallery and what is in it: the room (room.tsx), its paintings (painting.tsx), people
 * (figures.tsx) and the visitor's camera (camera-rig.tsx). Only the room the visitor is in is drawn; the next room's
 * pictures load in the background.
 */
export function GalleryScene({
  room,
  palettes,
  nextRoomTextures,
  hovered,
  active,
  walkTo,
  spawn,
  onHover,
  onSelect,
  listening,
  onListen,
  onWalk,
  onDoor,
  processPlay,
  onProcessDone,
  poseRef,
  live,
  zoomReset,
  onZoomedChange,
  view,
  selfAvatar,
}: {
  room: RoomLayout;
  /** The colour sets read (repository.listPalettes()): this room's and its doors' come from here. */
  palettes: readonly Palette[];
  /**
   * Images of the room behind the end door, fetched in the background while this one is visited. Empty until the
   * first view has loaded, so the fetch never slows it down.
   */
  nextRoomTextures: string[];
  hovered: number | null;
  /** The painting being looked at or narrated: its light is turned up. */
  active: number | null;
  walkTo: WalkRequest | null;
  spawn: SpawnRequest | null;
  onHover: (index: number | null) => void;
  onSelect: (index: number) => void;
  /** The painting whose narration is playing outside the tour: its speaker button shows "Dừng". */
  listening: number | null;
  /** The speaker button under a painting's label: listen to it (or stop). */
  onListen: (index: number) => void;
  onWalk: (x: number, z: number) => void;
  /** Called when the visitor walks into, or clicks, a doorway. */
  onDoor: (door: Door) => void;
  processPlay: ProcessPlay | null;
  onProcessDone: (id: number) => void;
  /** Filled every frame with where the visitor stands and looks, for others to see. */
  poseRef?: RefObject<Pose | null>;
  live?: LiveVisitors;
  /** Changing this number zooms the view back out to normal. */
  zoomReset: number;
  /** Called when the view starts or stops being zoomed in (pinch or mouse wheel). */
  onZoomedChange: (zoomed: boolean) => void;
  /** Through the visitor's eyes, or from behind their character (3D.19). */
  view: CameraView;
  /** The visitor's own character, shown in the view from behind. */
  selfAvatar: AvatarId;
}) {
  const palette = roomColours(palettes, room.palette);
  useEffect(() => {
    if (!nextRoomTextures.length) return;
    // One by one, as the paintings ask for them.
    nextRoomTextures.forEach((url) => useTexture.preload(url));
    ROOM_EXTRAS.forEach((id) => useGLTF.preload(avatarModel(id)));
  }, [nextRoomTextures]);

  // Gallery lighting: a dim, warm room where each painting has its own (faked) spotlight, which costs
  // nothing per light, so it stays smooth on phones however many paintings there are.
  // One lamp under each skylight (bay); the tall hall gets three along its length.
  const lampXs = room.id === "lobby" ? [-room.length / 3, 0, room.length / 3] : room.bays.map((b) => b.x);
  return (
    <>
      <color attach="background" args={[palette.background]} />
      <fog attach="fog" args={[palette.background, 16, 48]} />
      <hemisphereLight args={["#fff1dc", "#5a4636", 0.55]} />
      <ambientLight intensity={0.3} />
      {lampXs.map((x) => (
        <pointLight key={x} position={[x, room.height - 0.6, 0]} intensity={room.id === "lobby" ? 14 : 9} color={palette.light} />
      ))}

      <Room room={room} palette={palette} onWalk={onWalk} />
      {room.doors.map((door) => (
        <Doorway
          key={`${door.wall}-${door.along}-${door.to}`}
          door={door}
          room={room}
          to={roomColours(palettes, door.palette)}
          toLobby={door.to === "lobby"}
          onEnter={onDoor}
        />
      ))}
      {room.items.map((item) => (
        // One boundary per painting: a new room shows at once, and its paintings appear as they load.
        <Suspense key={item.artwork.code} fallback={null}>
          <Painting
            item={item}
            hovered={hovered === item.index}
            active={active === item.index}
            ceilingHeight={room.height}
            onHover={onHover}
            onSelect={onSelect}
            listening={listening === item.index}
            onListen={onListen}
            process={processPlay?.index === item.index ? processPlay : null}
            onProcessDone={onProcessDone}
          />
        </Suspense>
      ))}
      {/* On its own: waiting for a character must not hide the room. */}
      <Suspense fallback={null}>
        <Furnishings room={room} />
      </Suspense>
      {live?.ids.map((id) => (
        // Each visitor's character loads on its own, the first time someone shows up as it.
        <Suspense key={id} fallback={null}>
          <RemoteVisitor id={id} avatar={live.avatars[id] ?? visitorLook(id).avatar} poses={live.poses} emote={live.emotes[id]} />
        </Suspense>
      ))}
      <CameraRig
        room={room}
        walkTo={walkTo}
        spawn={spawn}
        onDoor={onDoor}
        poseRef={poseRef}
        zoomReset={zoomReset}
        onZoomedChange={onZoomedChange}
        view={view}
      />
      {view === "behind" && poseRef && (
        <Suspense fallback={null}>
          <SelfFigure avatar={selfAvatar} poseRef={poseRef} />
        </Suspense>
      )}
    </>
  );
}

/** Restores the normal cursor if the scene unmounts while a painting is hovered. */
export function useHoverCursorReset() {
  useEffect(
    () => () => {
      document.body.style.cursor = "";
    },
    [],
  );
}
