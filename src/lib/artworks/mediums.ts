/**
 * What works are drawn with (P3.14): kept in the database (`mediums`, supabase/schema.sql), never in the code, so
 * admins can add, rename or close one on /admin/mediums without a deploy. Read through repository.listMediums(); the
 * sample exhibition (no Supabase) uses DEFAULT_MEDIUMS, the five the table starts with. A work's `medium` is a
 * medium's id; each work on show also carries the medium's name (`mediumName`), so a card, a label or a 3D room needs
 * no list.
 *
 * Pure and imported with relative paths: also used by scripts that run in plain Node (scripts/ai-eval.mts).
 */
import { z } from "zod";
import type { Text } from "../i18n/lang.ts";

/** The AI's answer for "none of these" (src/lib/ai/artwork-check.ts), so no medium may take it. */
export const NO_MEDIUM = "khac";

/** Lower-case words joined by hyphens ("chi-mau"). */
export const MediumIdSchema = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Mã chất liệu chỉ gồm chữ thường, số và gạch nối")
  .min(2)
  .max(30)
  .refine((id) => id !== NO_MEDIUM, `Mã chất liệu không được là ${NO_MEDIUM}`);
export type MediumId = string;

export const MediumSchema = z.object({
  id: MediumIdSchema,
  label: z.string().trim().min(1).max(40),
  en: z.string().trim().min(1).max(40),
  /** What it looks like, for the AI that suggests a medium (in English, as the rest of its prompt). */
  aiHint: z.string().trim().min(1).max(200),
  /** The artwork page's prompt on how to look at a work in it; none for a medium an admin wrote none for. */
  looking: z.string().trim().min(1).max(400).optional(),
  lookingEn: z.string().trim().min(1).max(400).optional(),
  /** Whether new works and edits may take it; its works keep it either way. */
  accepting: z.boolean(),
});
export type Medium = z.infer<typeof MediumSchema>;

/**
 * The five mediums the `mediums` table starts with (supabase/schema.sql, mediums.test.ts keeps the two the same):
 * the sample exhibition's list, and the AI evaluation's (scripts/ai-eval.mts).
 */
export const DEFAULT_MEDIUMS: Medium[] = [
  {
    id: "but-bi-xanh",
    label: "Bút bi xanh",
    en: "Blue ballpoint pen",
    aiHint: "blue ballpoint pen only",
    looking:
      "Bút bi không tẩy được, nên mỗi nét đặt xuống là giữ luôn. Thử tìm chỗ tối nhất trong tranh: thường đó là nơi nhiều lớp nét được tô chồng lên nhau, chứ không phải ấn bút mạnh hơn.",
    lookingEn:
      "A ballpoint pen cannot be erased, so every line stays where it lands. Look for the darkest spot in the drawing: it is usually where many layers of lines overlap, not where the pen was pressed harder.",
    accepting: true,
  },
  {
    id: "but-bi-mau",
    label: "Bút bi màu",
    en: "Coloured ballpoint pens",
    aiHint: "ballpoint pens in several colours",
    looking:
      "Bút bi màu không pha trộn được như màu nước. Muốn có một màu mới, người vẽ đan các nét màu khác nhau sát cạnh nhau. Thử nhìn thật gần một mảng màu để thấy từng nét riêng.",
    lookingEn:
      "Ballpoint ink does not mix like watercolour. To get a new colour, the artist weaves lines of different colours close together. Look closely at one patch of colour to see the separate lines.",
    accepting: true,
  },
  {
    id: "chi-mau",
    label: "Chì màu",
    en: "Coloured pencils",
    aiHint: "coloured pencils",
    looking:
      "Chì màu lên màu từng lớp mỏng. Chỗ màu đậm và mịn là chỗ được tô nhiều lớp; chỗ còn thấy vân giấy là chỗ chỉ tô một lớp nhẹ.",
    lookingEn:
      "Coloured pencils build colour in thin layers. Where the colour is deep and smooth, many layers went on; where you can still see the paper's grain, only one light layer did.",
    accepting: true,
  },
  {
    id: "chi-than",
    label: "Chì than",
    en: "Charcoal",
    aiHint: "charcoal or graphite pencil, black and grey shading",
    looking:
      "Chì than cho màu đen rất sâu và dễ nhòe. Thử tìm những chỗ sáng nhất: có khi đó là giấy được chừa trắng, có khi là chỗ được tẩy ra từ mảng tối.",
    lookingEn:
      "Charcoal gives a very deep black and smudges easily. Look for the brightest spots: some are paper left white, others were erased out of a dark area.",
    accepting: true,
  },
  {
    id: "mau-nuoc",
    label: "Màu nước",
    en: "Watercolour",
    aiHint: "watercolour",
    looking:
      "Màu nước loang theo nước và mặt giấy. Thử tìm chỗ hai màu chảy vào nhau, và những chỗ giấy trắng được chừa lại để làm điểm sáng.",
    lookingEn:
      "Watercolour spreads with the water and the paper. Look for places where two colours run into each other, and for white paper left bare as highlights.",
    accepting: true,
  },
];

/** What a work on show carries of its medium: its name in both interface languages. */
export const MediumNameSchema = z.object({ vi: z.string().min(1), en: z.string().min(1) });

/**
 * The medium with this id. One the list does not have (a row that failed to load) gets a stand-in named by its id,
 * so a page shows the work rather than failing.
 */
export function mediumOf(mediums: readonly Medium[], id: string): Medium {
  return mediums.find((m) => m.id === id) ?? { id, label: id, en: id, aiHint: id, accepting: false };
}

/** The medium's name in both interface languages. */
export function mediumText(mediums: readonly Medium[], id: string): Text {
  const medium = mediumOf(mediums, id);
  return { vi: medium.label, en: medium.en };
}

export function mediumLabel(mediums: readonly Medium[], id: string): string {
  return mediumOf(mediums, id).label;
}

/** Mediums a new work or edit may take. */
export function acceptingMediums(mediums: readonly Medium[]): Medium[] {
  return mediums.filter((m) => m.accepting);
}

/**
 * Whether a work may take medium `id`: one that is accepting works, or the medium it already has (a student editing a
 * work whose medium has since closed keeps it). Admins may use closed ones too.
 */
export function mayChooseMedium(
  mediums: readonly Medium[],
  id: string,
  options: { current?: string; admin?: boolean } = {},
): boolean {
  const medium = mediums.find((m) => m.id === id);
  if (!medium) return false;
  return medium.accepting || options.admin === true || id === options.current;
}

/** The artwork page's prompt on how to look at a work in this medium, in both languages; none without one. */
export function lookingText(medium: Medium | undefined): Text | undefined {
  if (!medium?.looking) return undefined;
  return { vi: medium.looking, en: medium.lookingEn ?? medium.looking };
}
