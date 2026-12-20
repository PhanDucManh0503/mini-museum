import type { Text } from "../i18n/lang";
import { lookingText, type Medium } from "./mediums";
import type { PublicArtwork } from "./schema";

/**
 * "Slow looking" prompts for the artwork page: what to look for in front of the real drawing. They hold for any
 * work in that medium (the medium's own prompt, written on /admin/mediums: ./mediums.ts), so every page has
 * something to read even before the student writes a description, and none of them states a fact about one
 * particular work.
 */
export function lookingPrompts(artwork: Pick<PublicArtwork, "fandom">, medium?: Medium): Text[] {
  const prompts: Text[] = [
    {
      vi: "Đứng trước tranh thật khoảng 30 giây trước khi đọc tiếp. Điều gì làm bạn chú ý đầu tiên? Chi tiết nào trong tranh khiến bạn thấy vậy?",
      en: "Stand in front of the real drawing for about 30 seconds before reading on. What caught your eye first? Which detail made you notice it?",
    },
  ];
  const byMedium = lookingText(medium);
  if (byMedium) prompts.push(byMedium);
  if (artwork.fandom) {
    prompts.push({
      vi: `Nếu bạn biết ${artwork.fandom}, thử so với nhân vật gốc: người vẽ giữ lại điều gì, và thay đổi điều gì?`,
      en: `If you know ${artwork.fandom}, compare with the original character: what did the artist keep, and what did they change?`,
    });
  }
  return prompts;
}
