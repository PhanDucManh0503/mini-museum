import { z } from "zod";
import catalog from "./catalog.json";
import { ArtworkSchema, TourSchema, type Artwork, type Tour } from "./schema";

/**
 * The exhibition's works until the database is connected.
 *
 * catalog.json is created by `npm run import:drive` from the exhibition's Google Drive folder, then edited by hand:
 * titles, artist names, descriptions, `drive.rotate` for a photo taken sideways, `status` to hide a work. Re-running
 * the import keeps those edits and only adds new files. Import-only fields (`drive`) are dropped by the schema.
 *
 * Validated at load, so a typo or a failed image (imageWidth 0) fails the build loudly, the same way database rows
 * will be checked.
 */
export const ARTWORKS: Artwork[] = z.array(ArtworkSchema).parse(catalog.artworks);

const stops: Tour["stops"] = [
  {
    code: "lkvejq",
    note: "Mở đầu tour với bộ ba chân dung Thu, Hạ, Đông, vẽ hoàn toàn bằng bút bi xanh.",
    noteEn: "The tour opens with a trio of portraits, Autumn, Summer and Winter, drawn entirely in blue ballpoint pen.",
  },
  { code: "swv29f" },
  { code: "ectjcz" },
  {
    code: "shssbb",
    note: "Sang tranh chì than: chỉ có đen, trắng và các sắc xám ở giữa.",
    noteEn: "On to charcoal: only black, white and the greys in between.",
  },
  {
    code: "lgmhjs",
    note: "Bức chân dung này vẽ bằng bút bi nhiều màu.",
    noteEn: "This portrait is drawn in ballpoint pens of many colours.",
  },
  {
    code: "bq4wf1",
    note: "Chúng ta bước sang khu anime. Bức này vẽ bằng màu nước.",
    noteEn: "We step into the anime section. This one is painted in watercolour.",
  },
  { code: "l891qt" },
  {
    code: "ff6bnt",
    note: "Khu game: nhân vật trong những trò chơi các bạn yêu thích.",
    noteEn: "The games section: characters from the games the students love.",
  },
  {
    code: "xudm0y",
    note: "Khu manga, bắt đầu với tranh đơn sắc như một trang truyện tranh.",
    noteEn: "The manga section, starting in black and white like a page of a comic.",
  },
  {
    code: "n6c2go",
    note: "Kết thúc tour với bức tranh bút bi màu mà bạn ấy đã chụp lại từng bước khi vẽ.",
    noteEn: "The tour ends with a coloured ballpoint drawing whose artist photographed every step.",
  },
];

const known = new Set(ARTWORKS.map((a) => a.code));
const unknown = stops.filter((s) => !known.has(s.code)).map((s) => s.code);
if (unknown.length) throw new Error(`Tour has stops that are not in catalog.json: ${unknown.join(", ")}`);

export const TOUR: Tour = TourSchema.parse({
  title: "Tour chính: Tranh vẽ nhân vật",
  intro: `Tour đi qua ${stops.length} tác phẩm, từ chân dung tới nhân vật anime, game và manga, vẽ bằng bút bi, chì than, chì màu và màu nước.`,
  titleEn: "Main tour: Character drawings",
  introEn: `The tour visits ${stops.length} works, from portraits to anime, game and manga characters, drawn in ballpoint pen, charcoal, coloured pencil and watercolour.`,
  stops,
});
