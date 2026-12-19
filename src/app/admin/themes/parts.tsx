import type { RoomPalette } from "@/lib/artworks/palettes";
import type { SectionsState } from "@/lib/admin/themes/actions";

/** Pieces the pages of /admin/themes share (DB.12). */

export const FIELD = "mt-1 w-full rounded-lg border border-ink/20 bg-white px-3 py-2 text-sm";
export const SMALL =
  "inline-flex items-center gap-1 rounded-full border border-ink/15 px-2.5 py-1 text-xs font-semibold transition " +
  "hover:bg-wall-deep disabled:opacity-40";
export const PRIMARY =
  "rounded-full bg-accent px-5 py-2 font-semibold text-white transition hover:opacity-90 disabled:opacity-50";
export const SECONDARY =
  "rounded-full border border-ink/15 px-4 py-2 text-sm font-semibold transition hover:bg-wall-deep disabled:opacity-50";
export const BADGE =
  "flex size-10 shrink-0 items-center justify-center rounded-lg font-display text-lg font-bold";

/** An action's answer: an error to fix, or what was done. */
export function Message({ state, className = "mt-2" }: { state: SectionsState; className?: string }) {
  if (state.error) {
    return (
      <p role="alert" className={`${className} rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger`}>
        {state.error}
      </p>
    );
  }
  if (state.saved) {
    return (
      <p role="status" className={`${className} rounded-lg bg-wall-deep px-3 py-2 text-sm`}>
        {state.saved}
      </p>
    );
  }
  return null;
}

/** The wall, accent and floor of a palette side by side. */
export function Swatch({ colours }: { colours: RoomPalette }) {
  return (
    <span aria-hidden className="flex shrink-0 overflow-hidden rounded border border-ink/15">
      {[colours.wall, colours.accent, colours.floor].map((c, i) => (
        <span key={i} className="size-4" style={{ background: c }} />
      ))}
    </span>
  );
}

/**
 * A room in these colours, drawn flat: the end wall in the accent with the section's name, the side walls, the
 * ceiling with its skylight and lamps, the skirting and the floor boards, the background beyond.
 */
export function RoomPreview({ colours: c, name, sub }: { colours: RoomPalette; name: string; sub: string }) {
  return (
    <div
      role="img"
      aria-label={`Xem trước phòng 3D: tường cuối màu nhấn có chữ “${name}”`}
      className="relative aspect-[16/9] w-full overflow-hidden rounded-xl border border-ink/10"
      style={{ background: c.background }}
    >
      <div className="absolute inset-x-[4%] top-[4%] bottom-[4%] flex flex-col overflow-hidden rounded-md">
        <div className="relative flex h-[18%] items-center justify-center gap-[8%]" style={{ background: c.ceiling }}>
          <span className="h-1/2 w-1/4 rounded-sm" style={{ background: c.laylight }} />
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="size-2 rounded-full"
              style={{ background: c.light, boxShadow: `0 0 10px ${c.light}` }}
            />
          ))}
        </div>
        <div className="flex flex-1" style={{ background: c.wall }}>
          <div className="w-[22%]" style={{ background: c.wall, filter: "brightness(0.93)" }} />
          <div
            className="m-auto flex h-[78%] w-[56%] flex-col items-center justify-center rounded-sm px-2 text-center"
            style={{ background: c.accent }}
          >
            <span className="font-display text-base font-bold sm:text-xl" style={{ color: c.bannerText }}>
              {name}
            </span>
            <span className="text-[10px] sm:text-xs" style={{ color: c.bannerSub }}>
              {sub}
            </span>
          </div>
          <div className="w-[22%]" style={{ background: c.wall, filter: "brightness(0.93)" }} />
        </div>
        <div className="h-[3%]" style={{ background: c.skirting }} />
        <div
          className="h-[22%]"
          style={{
            background: `repeating-linear-gradient(90deg, ${c.floor} 0 22px, ${c.floorLine} 22px 24px)`,
          }}
        />
      </div>
    </div>
  );
}
