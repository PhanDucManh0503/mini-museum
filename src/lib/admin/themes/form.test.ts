import { describe, expect, it } from "vitest";
import { freeLetter, readSectionsForm, sectionIdFrom, sectionsKey, type SectionRow } from "./form";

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
