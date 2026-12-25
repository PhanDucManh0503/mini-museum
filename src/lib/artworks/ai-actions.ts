"use server";

import sharp from "sharp";
import { z } from "zod";
import { aiProvider, checkUpload, helpWithDescription, type ArtworkSuggestion } from "@/lib/ai";
import { postingRefusal, poster } from "./posting";
import { acceptingMediums, mediumLabel, MediumIdSchema } from "./mediums";
import { listMediums, listSections } from "./repository";
import { acceptingSections, SectionIdSchema, sectionLabel } from "./sections";
import { DESCRIPTION_MAX, FANDOM_MAX, IMAGE_TYPES, TITLE_MAX } from "./submission";

/**
 * The AI in the upload and edit forms (P4.2, P4.5). It only suggests: nothing is saved here, and nothing reaches the
 * form until the student presses a button. Each call checks the account first (same rule as posting), and the AI's
 * own daily caps live in src/lib/ai. When AI is off (src/lib/ai/switch.ts) or a call fails, the form simply shows no
 * suggestion: posting never waits on or fails because of this.
 */

/** The picture the browser sends: already shrunk to about 1024 px, so well under the 1 MB a Server Action takes. */
const PICTURE_MAX_BYTES = 900 * 1024;
/** What the model looks at: enough to tell the character and the medium, and cheap. */
const PICTURE_SIDE = 1024;

const NO_SUGGESTION = "AI chưa gợi ý được cho ảnh này. Em tự điền nhé.";

export type PictureSuggestionResult = { suggestion: ArtworkSuggestion } | { note: string } | { off: true };

/**
 * Section, medium, title and fandom for a picture the student just picked (P4.2). Only the suggestion comes back: the
 * "needs a close look" flag is for teachers, and the review queue asks for it again on the uploaded original (P4.3).
 */
export async function suggestFromPicture(form: FormData): Promise<PictureSuggestionResult> {
  if (!aiProvider()) return { off: true };
  const who = await poster();
  if ("error" in who) return { note: who.error };
  // Nothing to send while new works are off or new rules wait: do not spend an AI call.
  const off = await postingRefusal(who.profile);
  if (off) return { note: off.error };

  const picture = form.get("picture");
  if (!(picture instanceof File) || !(picture.type in IMAGE_TYPES) || picture.size === 0) return { note: NO_SUGGESTION };
  if (picture.size > PICTURE_MAX_BYTES) return { note: NO_SUGGESTION };

  // Decoded and encoded again: refuses what is not a picture, and drops EXIF data (a phone photo's GPS position).
  let data: string;
  try {
    const bytes = await sharp(new Uint8Array(await picture.arrayBuffer()))
      .rotate()
      .resize(PICTURE_SIDE, PICTURE_SIDE, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
    data = bytes.toString("base64");
  } catch {
    return { note: NO_SUGGESTION };
  }

  const sections = acceptingSections(await listSections());
  if (sections.length === 0) return { note: NO_SUGGESTION };
  const mediums = acceptingMediums(await listMediums());
  const check = await checkUpload(who.profile.id, { image: { data, mediaType: "image/webp" }, sections, mediums });
  if (!check?.ok) return { note: NO_SUGGESTION };
  return { suggestion: check.suggestion };
}

const optional = (max: number) => z.string().max(max).optional();

const HelpSchema = z.object({
  kind: z.enum(["fix", "ideas"]),
  title: optional(TITLE_MAX),
  theme: SectionIdSchema.optional(),
  medium: MediumIdSchema.optional(),
  fandom: optional(FANDOM_MAX),
  description: optional(DESCRIPTION_MAX),
});

export type DescriptionHelp = { error: string } | { text: string; unchanged: boolean } | { ideas: string[] };

/** Spelling fixed in the student's introduction, or three opening sentences to start one (P4.5). */
export async function helpWithIntroduction(fields: Record<string, string>): Promise<DescriptionHelp> {
  if (!aiProvider()) return { error: "AI đang tắt." };
  const who = await poster();
  if ("error" in who) return who;
  // As in suggestFromPicture: a student's text goes to the AI only under rules they accepted.
  const off = await postingRefusal(who.profile);
  if (off) return off;

  // An empty field means not filled in.
  const filled = Object.fromEntries(Object.entries(fields).filter(([, v]) => typeof v === "string" && v.trim()));
  const parsed = HelpSchema.safeParse(filled);
  if (!parsed.success) return { error: "Em kiểm tra lại các ô đã điền nhé." };
  const { kind, title, theme, medium, fandom, description } = parsed.data;
  if (kind === "fix" && !description) return { error: "Em viết vài câu giới thiệu trước, rồi nhờ AI sửa chính tả." };
  if (kind === "ideas" && !title && !theme && !fandom) {
    return { error: "Em điền tên tranh hoặc chọn khu trước, để AI có cái mà gợi ý." };
  }

  const answer = await helpWithDescription(who.profile.id, {
    kind,
    title,
    section: theme && sectionLabel(await listSections(), theme),
    medium: medium && mediumLabel(await listMediums(), medium),
    fandom,
    description,
  });
  if (answer === "over-limit") return { error: "Hôm nay em đã nhờ AI nhiều lần rồi, mai em thử lại nhé." };
  if (answer === "busy") return { error: "Hôm nay nhiều bạn nhờ AI quá nên AI hết lượt rồi, mai em thử lại nhé." };
  if (!answer) return { error: "AI đang bận, em thử lại sau ít phút nhé." };
  if (!answer.ok) return { error: "AI chưa giúp được với đoạn này. Em tự viết nhé." };
  if (answer.kind === "ideas") return { ideas: answer.ideas };
  return { text: answer.text, unchanged: answer.text === description?.trim() };
}
