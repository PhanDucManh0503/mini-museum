import { splitSentences } from "@/components/speech";
import type { Segment } from "@/components/gallery-3d/narrator";
import { ANONYMOUS_ARTIST, mediumText } from "@/lib/artworks/schema";
import type { Lang } from "@/lib/i18n/lang";
import type { PlacedArtwork } from "@/lib/gallery-3d/layout";
import { totalMs } from "@/lib/process/timeline";

/**
 * What the speaker button under a painting plays: an introduction, the drawing process if there is one (played on
 * the wall, `playProcess`), then the commentary or the student's words. Tour notes are left out: they are written
 * as stops of the web tour (/tour).
 *
 * In English (the interface's language) the student's words are spoken only when the work has an English
 * translation (`narrationEn`, `descriptionEn`); a recording by the artist is still played, said to be in Vietnamese.
 */
export function narrationScript({ artwork, note }: PlacedArtwork, playProcess: () => void, lang: Lang): Segment[] {
  const en = lang === "en";
  const anonymous = artwork.artistName === ANONYMOUS_ARTIST;
  const sentences: string[] = [];
  if (en) {
    sentences.push(anonymous ? `This is ${artwork.title}.` : `This is ${artwork.title}, by ${artwork.artistName}.`);
    if (artwork.medium) sentences.push(`It is drawn in ${mediumText(artwork.medium).en.toLowerCase()}.`);
  } else {
    sentences.push(
      anonymous ? `Đây là bức tranh ${artwork.title}.` : `Đây là bức tranh ${artwork.title}, của bạn ${artwork.artistName}.`,
    );
    // Notes often name the medium already ("vẽ bằng màu nước"); only say it when they don't.
    const medium = artwork.medium && mediumText(artwork.medium).vi.toLowerCase();
    if (medium && !note?.toLowerCase().includes(medium)) sentences.push(`Tranh vẽ bằng ${medium}.`);
  }
  const segments: Segment[] = sentences.map((text) => ({ text }));

  if (artwork.processFrames) {
    segments.push({
      text: en
        ? "Let's watch it being drawn step by step, from the first lines to the finished work."
        : "Cùng xem bức tranh được vẽ qua từng bước, từ nét chì tới lúc hoàn thành.",
      onStart: playProcess,
      // Stay on this line until the reveal on the wall has finished.
      minMs: totalMs(artwork.processFrames.length) + 300,
    });
  }

  const narration = en ? artwork.narrationEn : artwork.narration;
  const description = en ? artwork.descriptionEn : artwork.description;
  if (artwork.audioUrl && !(en && narration)) {
    const fallback = en
      ? "The artist's own words, in Vietnamese."
      : anonymous
        ? "Lời giới thiệu của người vẽ."
        : `Lời giới thiệu của bạn ${artwork.artistName}.`;
    segments.push({ text: (en ? undefined : artwork.narration) ?? fallback, audioUrl: artwork.audioUrl });
  } else if (narration) {
    segments.push(...splitSentences(narration).map((text) => ({ text })));
  } else if (description) {
    const [first, ...rest] = splitSentences(description);
    const lead = en
      ? anonymous
        ? "The artist says"
        : `${artwork.artistName} says`
      : anonymous
        ? "Người vẽ chia sẻ"
        : `Bạn ${artwork.artistName} chia sẻ`;
    segments.push({ text: `${lead}: ${first}` }, ...rest.map((text) => ({ text })));
  }
  return segments;
}
