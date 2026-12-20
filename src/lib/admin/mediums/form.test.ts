import { describe, expect, it } from "vitest";
import { DEFAULT_MEDIUMS, MediumSchema } from "@/lib/artworks/mediums";
import {
  MEDIUM_LIMITS,
  inUse,
  mediumIdFrom,
  mediumsKey,
  mediumsProblem,
  readMediumId,
  readMediumsForm,
  type MediumRow,
} from "./form";

const row = (over: Partial<MediumRow> = {}): MediumRow => ({
  id: "chi-mau",
  label: "Chì màu",
  en: "Coloured pencils",
  aiHint: "coloured pencils",
  looking: "",
  lookingEn: "",
  accepting: true,
  isNew: false,
  ...over,
});
const rows = [row(), row({ id: "sap-mau", label: "Sáp màu", en: "Crayons", aiHint: "wax crayons", isNew: true })];

const form = (mediums: unknown, base = "2026-12-19T03:21:14.236999+00:00") => {
  const f = new FormData();
  f.set("mediums", typeof mediums === "string" ? mediums : JSON.stringify(mediums));
  f.set("base", base);
  return f;
};

describe("the limits", () => {
  it("are the ones a medium is read with", () => {
    const long = (n: number) => "x".repeat(n);
    const medium = { ...DEFAULT_MEDIUMS[0] };
    expect(MediumSchema.safeParse({ ...medium, label: long(MEDIUM_LIMITS.name) }).success).toBe(true);
    expect(MediumSchema.safeParse({ ...medium, label: long(MEDIUM_LIMITS.name + 1) }).success).toBe(false);
    expect(MediumSchema.safeParse({ ...medium, aiHint: long(MEDIUM_LIMITS.aiHint + 1) }).success).toBe(false);
    expect(MediumSchema.safeParse({ ...medium, looking: long(MEDIUM_LIMITS.looking + 1) }).success).toBe(false);
    expect(MediumSchema.safeParse({ ...medium, id: long(MEDIUM_LIMITS.id + 1) }).success).toBe(false);
  });
});

describe("the suggested id of a new medium", () => {
  it("comes from its name without accents, and steps aside for ones taken", () => {
    expect(mediumIdFrom("Sáp màu", new Set())).toBe("sap-mau");
    expect(mediumIdFrom("  Bút dạ & màu đổ!  ", new Set())).toBe("but-da-mau-do");
    expect(mediumIdFrom("Sáp màu", new Set(["sap-mau", "sap-mau-2"]))).toBe("sap-mau-3");
    expect(mediumIdFrom("Than củi".normalize("NFD"), new Set())).toBe("than-cui");
  });

  it("is never too short, too long, or the AI's answer for none", () => {
    expect(mediumIdFrom("", new Set())).toBe("chat-lieu");
    expect(mediumIdFrom("Khác", new Set())).toBe("chat-lieu");
    expect(mediumIdFrom("!", new Set(["chat-lieu"]))).toBe("chat-lieu-2");
    const long = mediumIdFrom("Màu bột pha keo vẽ trên giấy dó của làng Đông Hồ", new Set());
    expect(long.length).toBeLessThanOrEqual(MEDIUM_LIMITS.id);
    expect(long).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });
});

describe("reading the save form", () => {
  it("gives the list and its base, trimmed", () => {
    const read = readMediumsForm(form([row({ label: "  Chì màu ", looking: " Nhìn gần. " }), rows[1]]));
    expect(read).toEqual({
      rows: [row({ looking: "Nhìn gần." }), rows[1]],
      base: "2026-12-19T03:21:14.236999+00:00",
    });
  });

  it("leaves out what the page keeps for itself", () => {
    const read = readMediumsForm(form(rows.map((r) => ({ ...r, key: "x", idTyped: true }))));
    expect("rows" in read && read.rows[0]).toEqual(rows[0]);
  });

  it("takes an empty list, saved on top of none", () => {
    expect(readMediumsForm(form([], ""))).toEqual({ rows: [], base: null });
  });

  it("names the medium and the problem", () => {
    expect(readMediumsForm(form([rows[0], { ...rows[1], label: " " }]))).toEqual({
      error: "Chất liệu 2: Tên chất liệu không được để trống.",
    });
    expect(readMediumsForm(form([rows[0], { ...rows[1], aiHint: "x".repeat(201) }]))).toEqual({
      error: "Chất liệu 2: Gợi ý cho AI dài quá 200 ký tự.",
    });
    expect(readMediumsForm(form([row({ lookingEn: "Look closely." })]))).toEqual({
      error: "Chất liệu 1: Có cách xem tranh tiếng Anh thì cần cả tiếng Việt.",
    });
    expect(readMediumsForm(form([rows[0], { ...rows[1], id: "chi-mau" }]))).toEqual({
      error: "Hai chất liệu cùng mã “chi-mau”.",
    });
    for (const id of ["khac", "Chi-mau", "chi mau", "x", "chi--mau", "-chi"]) {
      expect(readMediumsForm(form([row({ id })]))).toMatchObject({ error: expect.stringMatching(/^Chất liệu 1: Mã/) });
    }
    const many = Array.from({ length: MEDIUM_LIMITS.mediums + 1 }, (_, i) => row({ id: `m-${i}` }));
    expect(readMediumsForm(form(many))).toEqual({ error: "Có tối đa 30 chất liệu." });
  });

  it("refuses a form it cannot read", () => {
    const unreadable = { error: "Không đọc được danh sách chất liệu, tải lại trang rồi thử lại." };
    expect(readMediumsForm(form("{"))).toEqual(unreadable);
    const noBase = new FormData();
    noBase.set("mediums", "[]");
    expect(readMediumsForm(noBase)).toEqual(unreadable);
    expect(mediumsProblem({})).not.toBeNull();
  });
});

describe("telling what is not saved yet", () => {
  it("ignores spaces around texts, not the order or a change", () => {
    expect(mediumsKey([row({ label: " Chì màu " })])).toBe(mediumsKey([row()]));
    expect(mediumsKey([...rows].reverse())).not.toBe(mediumsKey(rows));
    expect(mediumsKey([row({ accepting: false })])).not.toBe(mediumsKey([row()]));
    expect(mediumsKey([row({ looking: "Nhìn gần." })])).not.toBe(mediumsKey([row()]));
  });
});

describe("deleting", () => {
  it("reads only an id", () => {
    const f = (id: string) => {
      const d = new FormData();
      d.set("id", id);
      return d;
    };
    expect(readMediumId(f("sap-mau"))).toBe("sap-mau");
    expect(readMediumId(f("khac"))).toBeNull();
    expect(readMediumId(new FormData())).toBeNull();
  });

  it("is only for a medium nothing uses", () => {
    expect(inUse({ works: 0, edits: 0 })).toBe(false);
    expect(inUse({ works: 1, edits: 0 })).toBe(true);
    expect(inUse({ works: 0, edits: 2 })).toBe(true);
    expect(inUse(undefined)).toBe(true);
  });
});
