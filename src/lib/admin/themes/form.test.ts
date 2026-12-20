import { describe, expect, it } from "vitest";
import {
  freeLetter,
  isSectionPicturePathOf,
  paletteColumns,
  paletteIdFrom,
  pictureFileProblem,
  readMoveWorksForm,
  readPaletteForm,
  readSectionForm,
  readSectionsForm,
  sectionIdFrom,
  sectionPicturePath,
  sectionsKey,
  type SectionRow,
} from "./form";

const row = (over: Partial<SectionRow> = {}): SectionRow => ({
  id: "anime",
  label: "Anime",
  en: "Anime",
  description: "",
  letter: "A",
  palette: "pastel",
  accepting: true,
  isNew: false,
  ...over,
});
const rows = [row(), row({ id: "manga", label: "Manga", en: "Manga", letter: "M", palette: "trang-den" })];

const form = (sections: unknown, base = "2026-12-19T03:21:14.236999+00:00") => {
  const f = new FormData();
  f.set("sections", typeof sections === "string" ? sections : JSON.stringify(sections));
  f.set("base", base);
  return f;
};

describe("the id and letter of a new section", () => {
  it("come from its name without accents, and step aside for ones taken", () => {
    expect(sectionIdFrom("Danh nhân", new Set())).toBe("danh-nhan");
    expect(sectionIdFrom("  Đồ hoạ & Fan art!  ", new Set())).toBe("do-hoa-fan-art");
    expect(sectionIdFrom("Danh nhân", new Set(["danh-nhan", "danh-nhan-2"]))).toBe("danh-nhan-3");
    // NFD text, as some of the repo's Vietnamese is.
    expect(sectionIdFrom("Chân dung".normalize("NFD"), new Set())).toBe("chan-dung");
  });

  it("is never too short, too long, or the 3D hall's", () => {
    expect(sectionIdFrom("", new Set())).toBe("khu");
    expect(sectionIdFrom("Lobby", new Set())).toBe("khu");
    expect(sectionIdFrom("!!", new Set(["khu"]))).toBe("khu-2");
    const long = sectionIdFrom("Những nhân vật nguyên bản do chính học sinh sáng tạo", new Set());
    expect(long.length).toBeLessThanOrEqual(27);
    expect(long).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("takes the name's first letter when free, else the first free one", () => {
    expect(freeLetter("Danh nhân", new Set(["A"]))).toBe("D");
    expect(freeLetter("Đồ hoạ", new Set(["A"]))).toBe("D");
    expect(freeLetter("Anime 2", new Set(["A", "B"]))).toBe("C");
    expect(freeLetter("x", new Set("ABCDEFGHIJKLMNOPQRSTUVWXYZ"))).toBeNull();
  });
});

describe("reading the save form", () => {
  it("gives the list and its base, trimmed", () => {
    const read = readSectionsForm(form([row({ label: "  Anime Nhật " }), rows[1]]));
    expect(read).toEqual({
      rows: [row({ label: "Anime Nhật" }), rows[1]],
      base: "2026-12-19T03:21:14.236999+00:00",
    });
  });

  it("leaves out what the page keeps for itself", () => {
    const read = readSectionsForm(form(rows.map((r) => ({ ...r, key: "x" }))));
    expect("rows" in read && read.rows[0]).toEqual(rows[0]);
  });

  it("names the section and the problem", () => {
    expect(readSectionsForm(form([rows[0], { ...rows[1], label: " " }]))).toEqual({
      error: "Khu 2: Tên khu không được để trống.",
    });
    expect(readSectionsForm(form([rows[0], { ...rows[1], letter: "A" }]))).toEqual({
      error: "Hai khu cùng chữ cái A.",
    });
    expect(readSectionsForm(form([rows[0], { ...rows[1], id: "anime" }]))).toEqual({
      error: "Hai khu cùng mã “anime”.",
    });
    expect(readSectionsForm(form(rows.map((r) => ({ ...r, accepting: false }))))).toEqual({
      error: "Cần ít nhất một khu nhận tranh mới, để học sinh còn chỗ đăng.",
    });
    expect(readSectionsForm(form([]))).toEqual({ error: "Cần ít nhất một khu." });
    expect("error" in readSectionsForm(form([{ ...rows[0], id: "lobby" }]))).toBe(true);
  });

  it("refuses a form it cannot read", () => {
    const unreadable = { error: "Không đọc được danh sách khu, tải lại trang rồi thử lại." };
    expect(readSectionsForm(form("{"))).toEqual(unreadable);
    expect(readSectionsForm(form(rows, ""))).toEqual(unreadable);
  });
});

describe("telling what is not saved yet", () => {
  it("ignores spaces around texts, not the order or a change", () => {
    expect(sectionsKey([row({ label: " Anime " })])).toBe(sectionsKey([row()]));
    expect(sectionsKey([...rows].reverse())).not.toBe(sectionsKey(rows));
    expect(sectionsKey([row({ accepting: false })])).not.toBe(sectionsKey([row()]));
  });
});

describe("one section's form", () => {
  const fields = (over: Record<string, string> = {}) => {
    const f = new FormData();
    const all = {
      id: "anime",
      label: " Anime ",
      en: "Anime",
      description: "",
      intro: " Phòng của những nhân vật anime. ",
      introEn: "",
      letter: "A",
      palette: "pastel",
      accepting: "1",
      coverCode: "abc123",
      coverPath: "",
      base: "2026-12-19T03:21:14.236999+00:00",
      ...over,
    };
    for (const [k, v] of Object.entries(all)) f.set(k, v);
    return f;
  };

  it("gives the section trimmed, with its picture", () => {
    expect(readSectionForm(fields())).toEqual({
      section: {
        id: "anime",
        label: "Anime",
        en: "Anime",
        description: "",
        intro: "Phòng của những nhân vật anime.",
        introEn: "",
        letter: "A",
        palette: "pastel",
        accepting: true,
        coverCode: "abc123",
        coverPath: null,
        base: "2026-12-19T03:21:14.236999+00:00",
      },
    });
    const uploaded = readSectionForm(fields({ coverCode: "", coverPath: "anime/0f8e-12ab.webp", accepting: "" }));
    expect(uploaded).toMatchObject({
      section: { coverCode: null, coverPath: "anime/0f8e-12ab.webp", accepting: false },
    });
    expect(readSectionForm(fields({ coverCode: "" }))).toMatchObject({ section: { coverCode: null, coverPath: null } });
  });

  it("names the problem", () => {
    expect(readSectionForm(fields({ label: " " }))).toEqual({ error: "Tên khu không được để trống." });
    expect(readSectionForm(fields({ intro: "x".repeat(501) }))).toEqual({
      error: "Lời giới thiệu dài quá 500 ký tự.",
    });
    expect(readSectionForm(fields({ coverPath: "anime/a.webp" }))).toEqual({ error: "Chọn một ảnh cho khu thôi." });
    expect(readSectionForm(fields({ coverCode: "", coverPath: "manga/a.webp" }))).toEqual({
      error: "Ảnh tải lên không thuộc khu này, chọn lại ảnh.",
    });
    const unreadable = { error: "Không đọc được khu này, tải lại trang rồi thử lại." };
    expect(readSectionForm(fields({ base: "" }))).toEqual(unreadable);
    expect(readSectionForm(fields({ id: "lobby" }))).toEqual(unreadable);
  });
});

describe("a section's uploaded picture", () => {
  it("has a new path in the section's folder", () => {
    expect(sectionPicturePath("anime", "1B2C-3D4E-..")).toBe("anime/1b2c-3d4e-.webp");
    expect(isSectionPicturePathOf("anime", "anime/1b2c-3d4e.webp")).toBe(true);
    expect(isSectionPicturePathOf("anime", "anime-2/1b2c.webp")).toBe(false);
    expect(isSectionPicturePathOf("anime", "anime/../x.webp")).toBe(false);
    expect(isSectionPicturePathOf("anime", "anime/x.png")).toBe(false);
  });

  it("is a WebP of at most 2 MB", () => {
    expect(pictureFileProblem({ type: "image/webp", size: 2 * 1024 * 1024 })).toBeNull();
    expect(pictureFileProblem({ type: "image/webp", size: 2 * 1024 * 1024 + 1 })).toMatch(/2 MB/);
    expect(pictureFileProblem({ type: "image/png", size: 10 })).toMatch(/WebP/);
    expect(pictureFileProblem({ type: "image/webp", size: 0 })).toMatch(/trống/);
  });
});

describe("moving some works", () => {
  const move = (codes: string[], to = "anime") => {
    const f = new FormData();
    for (const c of codes) f.append("codes", c);
    f.set("to", to);
    return readMoveWorksForm(f);
  };

  it("gives each code once and the section", () => {
    expect(move(["abc123", "def456", "abc123"])).toEqual({ codes: ["abc123", "def456"], to: "anime" });
  });

  it("needs a section, one to 200 works, and real codes", () => {
    expect(move(["abc123"], "")).toEqual({ error: "Chọn khu muốn chuyển tranh sang." });
    expect(move([])).toEqual({ error: "Chọn ít nhất một tranh." });
    const many = Array.from({ length: 201 }, (_, i) => `w${String(i).padStart(5, "0")}`);
    expect(move(many)).toEqual({ error: "Mỗi lần chuyển tối đa 200 tranh." });
    expect(move(many.slice(0, 200))).toMatchObject({ to: "anime" });
    expect(move(["ABC123"])).toEqual({ error: "Có mã tranh không đúng, tải lại trang rồi thử lại." });
  });
});

describe("a palette's form", () => {
  const colours = {
    wall: "#ece3d3",
    accent: "#6e2b2b",
    floor: "#7a5236",
    floorLine: "#5f3f29",
    ceiling: "#f6f1e8",
    skirting: "#cbbfa9",
    light: "#ffd7a0",
    laylight: "#fff1d8",
    background: "#2a201a",
    bannerText: "#fbefe0",
    bannerSub: "#e8c9c0",
  };
  const palette = (over: Record<string, string> = {}) => {
    const f = new FormData();
    for (const [k, v] of Object.entries({ id: "", label: " Gỗ ấm ", base: "", ...colours, ...over })) f.set(k, v);
    return readPaletteForm(f);
  };

  it("gives a new palette, or one to change with its base, colours in lower case", () => {
    expect(palette({ wall: "#ECE3D3" })).toEqual({ palette: { id: "", label: "Gỗ ấm", colours, base: "" } });
    expect(palette({ id: "go-am", base: "2026-12-19T03:21:14+00:00" })).toMatchObject({
      palette: { id: "go-am", base: "2026-12-19T03:21:14+00:00" },
    });
  });

  it("refuses lettering that does not read, a colour it cannot read and a broken form", () => {
    expect(palette({ bannerSub: "#7a3a3a" })).toEqual({
      error: "Chữ tên khu khó đọc trên tường màu nhấn (độ tương phản dưới 3): chọn màu chữ khác.",
    });
    expect(palette({ floor: "red" })).toEqual({ error: "Có màu chưa đúng dạng #rrggbb, chọn lại màu." });
    expect(palette({ label: "" })).toEqual({ error: "Tên bộ màu không được để trống." });
    const unreadable = { error: "Không đọc được bộ màu này, tải lại trang rồi thử lại." };
    expect(palette({ id: "go-am" })).toEqual(unreadable);
    expect(palette({ id: "lobby", base: "t" })).toEqual(unreadable);
  });

  it("sends the colours under the table's column names", () => {
    expect(paletteColumns(colours)).toEqual({
      wall: "#ece3d3",
      accent: "#6e2b2b",
      floor: "#7a5236",
      floor_line: "#5f3f29",
      ceiling: "#f6f1e8",
      skirting: "#cbbfa9",
      light: "#ffd7a0",
      laylight: "#fff1d8",
      background: "#2a201a",
      banner_text: "#fbefe0",
      banner_sub: "#e8c9c0",
    });
  });

  it("gets an id from its name", () => {
    expect(paletteIdFrom("Gỗ ấm", new Set(["go-am"]))).toBe("go-am-2");
    expect(paletteIdFrom("!!", new Set())).toBe("bo-mau");
  });
});
