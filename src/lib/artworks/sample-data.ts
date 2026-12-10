import { z } from "zod";
import { ArtworkSchema, TourSchema, type Artwork, type Tour } from "./schema";

/**
 * SAMPLE DATA used until the database is connected.
 * The SVG images in /public/artworks are placeholders, not student work. n6c2go is a real ballpoint drawing
 * with its drawing-process photos; its title and artist name are placeholders until the author is confirmed.
 * The historical commentary should be checked by a teacher before real use.
 */
const artworks: Artwork[] = [
  {
    code: "k7m2qa",
    title: "Cánh đồng lúa quê em",
    theme: "phong-canh",
    artistName: "Minh Anh",
    description:
      "Em vẽ cánh đồng lúa chín sau nhà bà ngoại vào một buổi chiều mùa hè, khi cả cánh đồng vàng rực dưới nắng.",
    imageUrl: "/artworks/k7m2qa.svg",
    imageWidth: 1200,
    imageHeight: 900,
    status: "approved",
    createdAt: "2026-11-02T08:00:00.000Z",
  },
  {
    code: "p3x8vd",
    title: "Hoàng hôn trên biển",
    theme: "phong-canh",
    artistName: "Gia Bảo",
    description: "Mặt trời lặn xuống biển, bầu trời chuyển từ cam sang tím. Em dùng màu sáp và màu nước.",
    imageUrl: "/artworks/p3x8vd.svg",
    imageWidth: 1200,
    imageHeight: 900,
    status: "approved",
    createdAt: "2026-11-05T08:00:00.000Z",
  },
  {
    code: "r5n1te",
    title: "Chân dung bà nội",
    theme: "chan-dung",
    artistName: "Khánh Linh",
    description: "Bà nội em lúc nào cũng cười hiền. Em muốn giữ lại nụ cười ấy trong bức tranh.",
    imageUrl: "/artworks/r5n1te.svg",
    imageWidth: 900,
    imageHeight: 1200,
    status: "approved",
    createdAt: "2026-11-08T08:00:00.000Z",
  },
  {
    code: "w9c4hb",
    title: "Bác Hồ đọc Tuyên ngôn Độc lập",
    theme: "lich-su",
    artistName: "Đức Huy",
    description: "Bức tranh vẽ Quảng trường Ba Đình ngày 2/9/1945 với cờ đỏ và đông đảo nhân dân.",
    narration:
      "Ngày 2 tháng 9 năm 1945, tại Quảng trường Ba Đình, Hà Nội, Chủ tịch Hồ Chí Minh đọc bản Tuyên ngôn Độc lập, khai sinh nước Việt Nam Dân chủ Cộng hòa. Bức tranh thể hiện khoảnh khắc lịch sử ấy qua nét vẽ của một học sinh, với sắc đỏ và vàng làm chủ đạo.",
    imageUrl: "/artworks/w9c4hb.svg",
    imageWidth: 1200,
    imageHeight: 900,
    status: "approved",
    createdAt: "2026-11-12T08:00:00.000Z",
  },
  {
    code: "f2j6ks",
    title: "Đại tướng Võ Nguyên Giáp",
    theme: "lich-su",
    artistName: "Thu Hà",
    description: "Em vẽ Đại tướng với nụ cười hiền hậu, phía sau là núi rừng Tây Bắc.",
    narration:
      "Đại tướng Võ Nguyên Giáp, sinh năm 1911, mất năm 2013, là vị Đại tướng đầu tiên của Quân đội nhân dân Việt Nam và là Tổng chỉ huy chiến dịch Điện Biên Phủ năm 1954. Bức tranh khắc họa hình ảnh vị tướng gần gũi, giản dị giữa núi rừng Tây Bắc.",
    imageUrl: "/artworks/f2j6ks.svg",
    imageWidth: 900,
    imageHeight: 1200,
    status: "approved",
    createdAt: "2026-11-15T08:00:00.000Z",
  },
  {
    code: "m8t3yg",
    title: "Chú mèo mướp",
    theme: "dong-vat",
    artistName: "An Nhiên",
    description: "Đây là chú mèo nhà em, tên là Mướp. Mướp thích nằm phơi nắng trên bậu cửa sổ.",
    imageUrl: "/artworks/m8t3yg.svg",
    imageWidth: 1200,
    imageHeight: 900,
    status: "approved",
    createdAt: "2026-11-20T08:00:00.000Z",
  },
  {
    code: "b6q9we",
    title: "Đàn voi Tây Nguyên",
    theme: "dong-vat",
    artistName: "Quốc Khánh",
    imageUrl: "/artworks/b6q9we.svg",
    imageWidth: 1200,
    imageHeight: 900,
    status: "approved",
    createdAt: "2026-11-24T08:00:00.000Z",
  },
  {
    code: "h4v7zn",
    title: "Thành phố trên mây",
    theme: "sang-tao",
    artistName: "Bảo Ngọc",
    description: "Em tưởng tượng một thành phố bay lơ lửng trên những đám mây, nơi ai cũng đi lại bằng khinh khí cầu.",
    imageUrl: "/artworks/h4v7zn.svg",
    imageWidth: 900,
    imageHeight: 1200,
    status: "approved",
    createdAt: "2026-12-01T08:00:00.000Z",
  },
  {
    code: "n6c2go",
    title: "…Beyond. Go…",
    theme: "sang-tao",
    artistName: "Ẩn danh",
    description:
      "Bốn nhân vật hoạt hình trong bốn ô dọc, vẽ bằng bút bi màu, mỗi ô một gam màu: tím, cam, xanh lá và xanh dương. Bạn ấy tô xong từng ô một, từ trái sang phải, và chụp lại sau mỗi ô.",
    imageUrl: "/artworks/n6c2go.jpg",
    imageWidth: 1488,
    imageHeight: 1100,
    processFrames: [
      "/artworks/process/n6c2go-1.jpg",
      "/artworks/process/n6c2go-2.jpg",
      "/artworks/process/n6c2go-3.jpg",
      "/artworks/n6c2go.jpg",
    ],
    status: "approved",
    createdAt: "2026-12-10T08:00:00.000Z",
  },
  {
    // Was shown, then hidden: its link and QR code must show a notice.
    code: "x1d5rc",
    title: "Vườn hoa mùa xuân",
    theme: "phong-canh",
    artistName: "Hải Đăng",
    imageUrl: "/artworks/x1d5rc.svg",
    imageWidth: 1200,
    imageHeight: 900,
    status: "hidden",
    createdAt: "2026-11-10T08:00:00.000Z",
  },
  {
    // Waiting for review: must not be reachable or listed anywhere public.
    code: "z2g8pm",
    title: "Tác phẩm đang chờ duyệt",
    theme: "sang-tao",
    artistName: "Mai Chi",
    imageUrl: "/artworks/h4v7zn.svg",
    imageWidth: 900,
    imageHeight: 1200,
    status: "pending",
    createdAt: "2026-12-09T08:00:00.000Z",
  },
];

const tour: Tour = {
  title: "Tour chính: Em vẽ quê hương và lịch sử",
  intro:
    "Tour đi qua 9 tác phẩm, từ phong cảnh quê hương, chân dung người thân, các nhân vật lịch sử đến thế giới động vật, nhân vật hoạt hình và trí tưởng tượng.",
  stops: [
    { code: "k7m2qa", note: "Mở đầu tour bằng sắc vàng của mùa lúa chín." },
    { code: "p3x8vd" },
    { code: "r5n1te", note: "Từ phong cảnh, chúng ta đến với những người thân yêu." },
    { code: "w9c4hb", note: "Chúng ta bước sang khu tranh lịch sử." },
    { code: "f2j6ks" },
    { code: "m8t3yg", note: "Thư giãn một chút với thế giới động vật." },
    { code: "b6q9we" },
    { code: "n6c2go", note: "Bức tranh này vẽ bằng bút bi màu, và bạn ấy đã chụp lại từng bước khi vẽ." },
    { code: "h4v7zn", note: "Kết thúc tour ở thành phố trong trí tưởng tượng." },
  ],
};

// Validate at load so a typo in the sample data fails loudly, the same way database rows will be checked.
export const SAMPLE_ARTWORKS = z.array(ArtworkSchema).parse(artworks);
export const SAMPLE_TOUR = TourSchema.parse(tour);
