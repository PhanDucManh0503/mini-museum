import type { Text } from "../i18n/lang";
import type { MediumId, PublicArtwork } from "./schema";

/**
 * "Slow looking" prompts for the artwork page: what to look for in front of the real drawing. They hold for any
 * work in that medium, so every page has something to read even before the student writes a description, and
 * none of them states a fact about one particular work.
 */
export const BY_MEDIUM: Record<MediumId, Text> = {
  "but-bi-xanh": {
    vi: "Bút bi không tẩy được, nên mỗi nét đặt xuống là giữ luôn. Thử tìm chỗ tối nhất trong tranh: thường đó là nơi nhiều lớp nét được tô chồng lên nhau, chứ không phải ấn bút mạnh hơn.",
    en: "A ballpoint pen cannot be erased, so every line stays where it lands. Look for the darkest spot in the drawing: it is usually where many layers of lines overlap, not where the pen was pressed harder.",
  },
  "but-bi-mau": {
    vi: "Bút bi màu không pha trộn được như màu nước. Muốn có một màu mới, người vẽ đan các nét màu khác nhau sát cạnh nhau. Thử nhìn thật gần một mảng màu để thấy từng nét riêng.",
    en: "Ballpoint ink does not mix like watercolour. To get a new colour, the artist weaves lines of different colours close together. Look closely at one patch of colour to see the separate lines.",
  },
  "chi-mau": {
    vi: "Chì màu lên màu từng lớp mỏng. Chỗ màu đậm và mịn là chỗ được tô nhiều lớp; chỗ còn thấy vân giấy là chỗ chỉ tô một lớp nhẹ.",
    en: "Coloured pencils build colour in thin layers. Where the colour is deep and smooth, many layers went on; where you can still see the paper's grain, only one light layer did.",
  },
  "chi-than": {
    vi: "Chì than cho màu đen rất sâu và dễ nhòe. Thử tìm những chỗ sáng nhất: có khi đó là giấy được chừa trắng, có khi là chỗ được tẩy ra từ mảng tối.",
    en: "Charcoal gives a very deep black and smudges easily. Look for the brightest spots: some are paper left white, others were erased out of a dark area.",
  },
  "mau-nuoc": {
    vi: "Màu nước loang theo nước và mặt giấy. Thử tìm chỗ hai màu chảy vào nhau, và những chỗ giấy trắng được chừa lại để làm điểm sáng.",
    en: "Watercolour spreads with the water and the paper. Look for places where two colours run into each other, and for white paper left bare as highlights.",
  },
};

export function lookingPrompts(artwork: Pick<PublicArtwork, "medium" | "fandom">): Text[] {
  const prompts: Text[] = [
    {
      vi: "Đứng trước tranh thật khoảng 30 giây trước khi đọc tiếp. Điều gì làm bạn chú ý đầu tiên? Chi tiết nào trong tranh khiến bạn thấy vậy?",
      en: "Stand in front of the real drawing for about 30 seconds before reading on. What caught your eye first? Which detail made you notice it?",
    },
  ];
  if (artwork.medium) prompts.push(BY_MEDIUM[artwork.medium]);
  if (artwork.fandom) {
    prompts.push({
      vi: `Nếu bạn biết ${artwork.fandom}, thử so với nhân vật gốc: người vẽ giữ lại điều gì, và thay đổi điều gì?`,
      en: `If you know ${artwork.fandom}, compare with the original character: what did the artist keep, and what did they change?`,
    });
  }
  return prompts;
}
