"use client";

import { useActionState, useState } from "react";
import { Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { COLOUR_KEYS, contrast, type Palette, type RoomPalette } from "@/lib/artworks/palettes";
import { deletePaletteAction, savePaletteAction, type SectionsState } from "@/lib/admin/themes/actions";
import { BANNER_MIN_CONTRAST, bannerReads, derivePalette, type BaseColours } from "@/lib/admin/themes/palette-derive";
import { FIELD, Message, PRIMARY, RoomPreview, SECONDARY, SMALL, Swatch } from "./parts";

/** What each colour is, as the form names it: the three picked first, then the eight made from them. */
const COLOUR_LABELS: Record<keyof RoomPalette, string> = {
  wall: "Màu tường",
  accent: "Màu nhấn",
  floor: "Màu sàn",
  floorLine: "Đường ván sàn",
  ceiling: "Trần",
  skirting: "Chân tường",
  light: "Đèn trần",
  laylight: "Ô kính trần",
  background: "Nền phía xa",
  bannerText: "Chữ tên khu",
  bannerSub: "Chữ dòng dưới",
};
const BASE_KEYS = ["wall", "accent", "floor"] as const;
const BASE_HINTS: Record<(typeof BASE_KEYS)[number], string> = {
  wall: "tường hai bên",
  accent: "tường cuối có tên khu, khung cửa",
  floor: "sàn gỗ hay gạch",
};

type Draft = {
  /** "" for a new palette. */
  id: string;
  label: string;
  colours: RoomPalette;
  /** All eleven colours by hand, rather than eight made from the three. */
  advanced: boolean;
};

const baseOf = (c: RoomPalette): BaseColours => ({ wall: c.wall, accent: c.accent, floor: c.floor });
const isDerived = (c: RoomPalette) => COLOUR_KEYS.every((k) => derivePalette(baseOf(c))[k] === c[k]);

/**
 * The 3D rooms' palettes (DB.12): the built-in ones to look at or copy, and admins' own to make, change or delete. A
 * new one starts from three colours, the other eight made from them; "Chỉnh cả 11 màu" sets each by hand. The section's
 * name must read on the accent wall, so a palette whose lettering does not is not saved.
 */
export function PalettesEditor({
  palettes,
  bases,
  usedBy,
}: {
  palettes: Palette[];
  bases: Record<string, string>;
  /** The sections using each palette, by palette id. */
  usedBy: Record<string, string[]>;
}) {
  const [saved, saveAction, saving] = useActionState<SectionsState, FormData>(savePaletteAction, {});
  const [deleted, deleteAction, deleting] = useActionState<SectionsState, FormData>(deletePaletteAction, {});
  const [draft, setDraft] = useState<Draft | null>(null);
  const [last, setLast] = useState<"save" | "delete" | null>(null);

  // Saved: close the editor; the list shows the palette.
  const [seen, setSeen] = useState(saved);
  if (seen !== saved) {
    setSeen(saved);
    if (saved.saved) setDraft(null);
  }

  const start = (from: Palette | null, copy = false) => {
    setLast(null);
    const colours = from?.colours ?? derivePalette({ wall: "#efe8dc", accent: "#2f5d8a", floor: "#a07850" });
    setDraft({
      id: from && !copy ? from.id : "",
      label: from ? (copy ? `${from.label.replace(/\s*\(.*\)$/, "")} (bản sao)` : from.label) : "",
      colours,
      advanced: !isDerived(colours),
    });
  };
  const setColour = (key: keyof RoomPalette, value: string) =>
    setDraft((d) => {
      if (!d) return d;
      const colours = { ...d.colours, [key]: value.toLowerCase() };
      return { ...d, colours: d.advanced ? colours : derivePalette(baseOf(colours)) };
    });
  const setAdvanced = (advanced: boolean) =>
    setDraft((d) => d && { ...d, advanced, colours: advanced ? d.colours : derivePalette(baseOf(d.colours)) });

  const reads = draft ? bannerReads(draft.colours) : true;
  const textContrast = draft ? contrast(draft.colours.bannerText, draft.colours.accent) : 0;
  const subContrast = draft ? contrast(draft.colours.bannerSub, draft.colours.accent) : 0;
  const shownKeys = draft?.advanced ? COLOUR_KEYS : BASE_KEYS;

  return (
    <section id="bo-mau" aria-labelledby="palettes-title" className="rounded-2xl border border-ink/10 p-4">
      <h2 id="palettes-title" className="font-display text-xl font-semibold">
        Bộ màu phòng 3D
      </h2>
      <p className="mt-1 text-sm text-ink-soft">
        Mỗi khu dùng một bộ màu cho các phòng của nó (chọn ở trang sửa khu). Bộ màu có sẵn không sửa được, nhưng tạo
        được bản sao để chỉnh. Bộ màu đang có khu dùng thì không xoá được.
      </p>

      <ul aria-label="Các bộ màu" className="mt-4 grid gap-2 sm:grid-cols-2">
        {palettes.map((p) => {
          const users = usedBy[p.id] ?? [];
          return (
            <li
              key={p.id}
              className="flex flex-wrap items-center gap-2 rounded-xl border border-ink/10 bg-white/70 p-2"
            >
              <Swatch colours={p.colours} />
              <div className="min-w-0 flex-1 basis-32">
                <p className="text-sm font-semibold">{p.label}</p>
                <p className="text-xs text-ink-soft">
                  {p.builtin ? "Có sẵn" : "Admin tạo"}
                  {users.length > 0 ? ` · khu ${users.join(", ")}` : " · chưa khu nào dùng"}
                </p>
              </div>
              <div className="flex gap-1">
                {p.builtin ? (
                  <button
                    type="button"
                    className={SMALL}
                    onClick={() => start(p, true)}
                    aria-label={`Tạo bản sao của bộ màu ${p.label}`}
                  >
                    <Copy className="size-3.5" aria-hidden /> Sao chép
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className={SMALL}
                      onClick={() => start(p)}
                      aria-label={`Sửa bộ màu ${p.label}`}
                    >
                      <Pencil className="size-3.5" aria-hidden /> Sửa
                    </button>
                    <form
                      action={deleteAction}
                      onSubmit={(e) => {
                        if (!window.confirm(`Xoá bộ màu ${p.label}? Không hoàn tác được.`)) e.preventDefault();
                        else setLast("delete");
                      }}
                    >
                      <input type="hidden" name="id" value={p.id} />
                      <button
                        type="submit"
                        className={SMALL}
                        disabled={deleting || users.length > 0}
                        title={users.length > 0 ? `Khu ${users.join(", ")} đang dùng bộ màu này` : undefined}
                        aria-label={`Xoá bộ màu ${p.label}`}
                      >
                        <Trash2 className="size-3.5" aria-hidden /> Xoá
                      </button>
                    </form>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {last === "delete" && <Message state={deleted} />}
      {last === "save" && !draft && <Message state={saved} />}

      {!draft ? (
        <button
          type="button"
          className={`${SECONDARY} mt-4 inline-flex items-center gap-1.5`}
          onClick={() => start(null)}
        >
          <Plus className="size-4" aria-hidden /> Tạo bộ màu
        </button>
      ) : (
        <form
          action={saveAction}
          onSubmit={() => setLast("save")}
          aria-label={draft.id ? "Sửa bộ màu" : "Bộ màu mới"}
          className="mt-4 rounded-2xl border border-ink/15 bg-white/70 p-4"
        >
          <h3 className="font-display text-lg font-semibold">
            {draft.id ? `Sửa bộ màu ${draft.label}` : "Bộ màu mới"}
          </h3>
          <input type="hidden" name="id" value={draft.id} />
          <input type="hidden" name="base" value={draft.id ? (bases[draft.id] ?? "") : ""} />
          {COLOUR_KEYS.map((k) => (
            <input key={k} type="hidden" name={k} value={draft.colours[k]} />
          ))}
          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <label className="block text-sm">
                Tên bộ màu
                <input
                  name="label"
                  required
                  maxLength={40}
                  value={draft.label}
                  onChange={(e) => setDraft({ ...draft, label: e.target.value })}
                  className={FIELD}
                />
              </label>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {shownKeys.map((k) => (
                  <label key={k} className="block text-sm">
                    {COLOUR_LABELS[k]}
                    {!draft.advanced && k in BASE_HINTS && (
                      <span className="block text-xs text-ink-soft">{BASE_HINTS[k as keyof typeof BASE_HINTS]}</span>
                    )}
                    <input
                      type="color"
                      aria-label={COLOUR_LABELS[k]}
                      value={draft.colours[k]}
                      onChange={(e) => setColour(k, e.target.value)}
                      className="mt-1 h-9 w-full cursor-pointer rounded-lg border border-ink/20 bg-white"
                    />
                  </label>
                ))}
              </div>
              <label className="mt-3 flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={draft.advanced}
                  onChange={(e) => setAdvanced(e.target.checked)}
                  className="size-4"
                />
                Chỉnh cả 11 màu
              </label>
              <p className="mt-1 text-xs text-ink-soft">
                {draft.advanced
                  ? "Bỏ chọn thì 8 màu còn lại được tính lại từ màu tường, màu nhấn và màu sàn."
                  : "8 màu còn lại (trần, chân tường, đèn, chữ tên khu…) tự tính từ ba màu này."}
              </p>
              <p
                className={`mt-2 rounded-lg px-3 py-2 text-xs ${reads ? "bg-wall-deep" : "bg-danger-soft text-danger"}`}
                role={reads ? undefined : "alert"}
              >
                Độ tương phản trên tường màu nhấn: chữ tên khu {textContrast.toFixed(1)}, dòng dưới{" "}
                {subContrast.toFixed(1)} (cần từ {BANNER_MIN_CONTRAST} trở lên).
                {!reads && " Chữ khó đọc: đổi màu nhấn hoặc màu chữ thì mới lưu được."}
              </p>
            </div>
            <RoomPreview colours={draft.colours} name={draft.label.trim() || "Tên khu"} sub="Khu A · Phòng 1" />
          </div>
          {last === "save" && <Message state={saved} />}
          <div className="mt-3 flex flex-wrap gap-3">
            <button type="submit" className={PRIMARY} disabled={saving || !reads || !draft.label.trim()}>
              {saving ? "Đang lưu…" : "Lưu bộ màu"}
            </button>
            <button type="button" className={SECONDARY} onClick={() => setDraft(null)} disabled={saving}>
              Huỷ
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
