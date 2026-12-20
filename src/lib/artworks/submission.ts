import { z } from "zod";
import { findContactInfo, tidy } from "@/lib/profile/fields";
import { MediumIdSchema } from "./mediums";
import { SectionIdSchema } from "./sections";

/**
 * What a student fills in to post a drawing (P2.4), checked the same way in the form and in the Server Actions.
 * Limits match the artworks table in supabase/schema.sql.
 */

export const TITLE_MAX = 120;
export const FANDOM_MAX = 80;
export const DESCRIPTION_MAX = 2000;

/** Image types accepted, by MIME type → file extension in storage. The originals bucket allows the same three. */
export const IMAGE_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;
export type ImageType = keyof typeof IMAGE_TYPES;

/** The browser shrinks the picture to this long side before upload; the server refuses anything larger. */
export const MAX_IMAGE_SIDE = 3000;
/** Smaller than this is too blurry to exhibit. */
export const MIN_IMAGE_SIDE = 400;
/** Per file, after compression. Must match file_size_limit of the originals bucket in supabase/schema.sql. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** Several lines kept as typed, each tidied; no more than one blank line in a row. */
function tidyText(s: string): string {
  return s
    .normalize("NFC")
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function noContactInfo(field: string) {
  return (s: string, ctx: z.RefinementCtx) => {
    const why = findContactInfo(s);
    if (why) ctx.addIssue({ code: "custom", message: `${field}: ${why}` });
  };
}

const titleSchema = z
  .string()
  .transform(tidy)
  .pipe(
    z
      .string()
      .min(1, "Em hãy đặt tên cho bức tranh.")
      .max(TITLE_MAX, `Tên tranh tối đa ${TITLE_MAX} ký tự.`)
      .superRefine(noContactInfo("Tên tranh")),
  );

/** Empty means none. */
const fandomSchema = z
  .string()
  .transform(tidy)
  .pipe(z.string().max(FANDOM_MAX, `Ô "Nhân vật từ" tối đa ${FANDOM_MAX} ký tự.`).superRefine(noContactInfo("Nhân vật từ")));

/** Empty means none. */
const descriptionSchema = z
  .string()
  .transform(tidyText)
  .pipe(
    z
      .string()
      .max(DESCRIPTION_MAX, `Lời giới thiệu tối đa ${DESCRIPTION_MAX} ký tự.`)
      .superRefine(noContactInfo("Lời giới thiệu")),
  );

const emptyToUndefined = (s: string) => (s === "" ? undefined : s);

const PICK_SECTION = "Em hãy chọn khu trưng bày.";

/** What the student writes about a work: the same when posting (P2.4) and editing (P2.6). */
export const artworkDetailsSchema = z.object({
  title: titleSchema,
  // Only the id's form here (this schema also runs in the browser): whether the section takes new works is checked
  // by the server action against the section list (posting.ts, sectionRefusal); the medium's likewise (mediumRefusal).
  theme: z.string({ error: PICK_SECTION }).min(1, PICK_SECTION).pipe(SectionIdSchema),
  medium: z
    .string()
    .optional()
    .transform((s) => (s ? s : undefined))
    .pipe(MediumIdSchema.optional()),
  fandom: fandomSchema.optional().transform((s) => (s === undefined ? undefined : emptyToUndefined(s))),
  description: descriptionSchema.optional().transform((s) => (s === undefined ? undefined : emptyToUndefined(s))),
});
export type ArtworkDetails = z.output<typeof artworkDetailsSchema>;

/** The picture's type and size, as the browser reports them after shrinking it. */
export const imageFileSchema = z.object({
  imageType: z.enum(Object.keys(IMAGE_TYPES) as [ImageType, ...ImageType[]], {
    error: "Chỉ nhận ảnh JPG, PNG hoặc WebP.",
  }),
  imageBytes: z.coerce
    .number()
    .int()
    .positive("Em chưa chọn ảnh.")
    .max(MAX_UPLOAD_BYTES, `Ảnh lớn quá (tối đa ${MAX_UPLOAD_BYTES / 1024 / 1024} MB).`),
});

/** Posting: the details, the student's confirmation that they drew it, and a picture. */
export const submissionSchema = artworkDetailsSchema
  .extend({ confirmOwnWork: z.literal("on", { error: "Em cần xác nhận em là người vẽ bức tranh này." }) })
  .extend(imageFileSchema.shape);
export type Submission = z.output<typeof submissionSchema>;

/** Where a work's uploaded picture lives in the originals bucket. Only the server decides it. */
export function originalPath(ownerId: string, artworkId: string, type: ImageType): string {
  return `${ownerId}/${artworkId}/original.${IMAGE_TYPES[type]}`;
}
