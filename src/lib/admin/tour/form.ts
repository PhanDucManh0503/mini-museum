import { z } from "zod";
import { ArtworkCodeSchema } from "@/lib/artworks/schema";

/** Match the checks on `tours` and admin_save_tour() in supabase/schema.sql. */
export const TOUR_LIMITS = { title: 120, intro: 600, note: 500, stops: 60 } as const;

const text = (max: number, what: string) => z.string().trim().max(max, `${what} dài quá ${max} ký tự.`);

/**
 * The tour as /admin/tour edits it (P3.6): names and introductions in both languages, then the stops in order, each
 * a work on show with what the guide says there. Empty texts are "" here and saved as nothing.
 */
export const TourFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Tour cần có tên.")
    .max(TOUR_LIMITS.title, `Tên tour dài quá ${TOUR_LIMITS.title} ký tự.`),
  intro: text(TOUR_LIMITS.intro, "Lời giới thiệu"),
  titleEn: text(TOUR_LIMITS.title, "Tên tiếng Anh"),
  introEn: text(TOUR_LIMITS.intro, "Lời giới thiệu tiếng Anh"),
  stops: z
    .array(
      z.object({
        code: ArtworkCodeSchema,
        note: text(TOUR_LIMITS.note, "Lời dẫn"),
        noteEn: text(TOUR_LIMITS.note, "Lời dẫn tiếng Anh"),
      }),
    )
    .min(1, "Tour cần ít nhất một điểm dừng.")
    .max(TOUR_LIMITS.stops, `Tour có tối đa ${TOUR_LIMITS.stops} điểm dừng.`)
    .refine((stops) => new Set(stops.map((s) => s.code)).size === stops.length, "Mỗi tranh chỉ có ở một điểm dừng."),
});
export type TourForm = z.infer<typeof TourFormSchema>;

/** The same tour always gives the same text: the page compares it with the saved one to know what is not saved yet. */
export function tourKey(tour: TourForm): string {
  const t = (s: string) => s.trim();
  return JSON.stringify([
    t(tour.title),
    t(tour.intro),
    t(tour.titleEn),
    t(tour.introEn),
    tour.stops.map((s) => [s.code, t(s.note), t(s.noteEn)]),
  ]);
}

/**
 * Reads the form: the tour as JSON in `tour`, and `base`, when the tour the admin started from was saved (empty for
 * the default tour). The first problem, in words for the admin, or what to save.
 */
export function readTourForm(form: FormData): { error: string } | { tour: TourForm; base: string | null } {
  let json: unknown;
  try {
    json = JSON.parse(String(form.get("tour") ?? ""));
  } catch {
    return { error: "Không đọc được tour, tải lại trang rồi thử lại." };
  }
  const parsed = TourFormSchema.safeParse(json);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const [field, index] = issue.path;
    const where = field === "stops" && typeof index === "number" ? `Điểm dừng ${index + 1}: ` : "";
    return { error: where + issue.message };
  }
  const base = form.get("base");
  return { tour: parsed.data, base: typeof base === "string" && base !== "" ? base : null };
}
