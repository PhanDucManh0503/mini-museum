import type { MediumId, PublicArtwork } from "./schema";

/**
 * "Slow looking" prompts for the artwork page: what to look for in front of the real drawing. They hold for any
 * work in that medium, so every page has something to read even before the student writes a description, and
 * none of them states a fact about one particular work.
 */
const BY_MEDIUM: Record<MediumId, string> = {
  "but-bi-xanh":
    "Bút bi không tẩy được, nên mỗi nét đặt xuống là giữ luôn. Thử tìm chỗ tối nhất trong tranh: thường đó là nơi nhiều lớp nét được tô chồng lên nhau, chứ không phải ấn bút mạnh hơn.",
  "but-bi-mau":
    "Bút bi màu không pha trộn được như màu nước. Muốn có một màu mới, người vẽ đan các nét màu khác nhau sát cạnh nhau. Thử nhìn thật gần một mảng màu để thấy từng nét riêng.",
  "chi-mau":
    "Chì màu lên màu từng lớp mỏng. Chỗ màu đậm và mịn là chỗ được tô nhiều lớp; chỗ còn thấy vân giấy là chỗ chỉ tô một lớp nhẹ.",
  "chi-than":
    "Chì than cho màu đen rất sâu và dễ nhòe. Thử tìm những chỗ sáng nhất: có khi đó là giấy được chừa trắng, có khi là chỗ được tẩy ra từ mảng tối.",
  "mau-nuoc":
    "Màu nước loang theo nước và mặt giấy. Thử tìm chỗ hai màu chảy vào nhau, và những chỗ giấy trắng được chừa lại để làm điểm sáng.",
};

export function lookingPrompts(artwork: Pick<PublicArtwork, "medium" | "fandom">): string[] {
  const prompts = [
    "Đứng trước tranh thật khoảng 30 giây trước khi đọc tiếp. Điều gì làm bạn chú ý đầu tiên? Chi tiết nào trong tranh khiến bạn thấy vậy?",
  ];
  if (artwork.medium) prompts.push(BY_MEDIUM[artwork.medium]);
  if (artwork.fandom) {
    prompts.push(
      `Nếu bạn biết ${artwork.fandom}, thử so với nhân vật gốc: người vẽ giữ lại điều gì, và thay đổi điều gì?`,
    );
  }
  return prompts;
}
