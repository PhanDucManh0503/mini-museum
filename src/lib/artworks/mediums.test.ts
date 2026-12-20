import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_MEDIUMS,
  MediumIdSchema,
  acceptingMediums,
  lookingText,
  mayChooseMedium,
  mediumOf,
  mediumText,
  type Medium,
} from "./mediums";

/** The mediums supabase/schema.sql puts into a new `mediums` table. */
function schemaMediums(): Medium[] {
  const sql = readFileSync("supabase/schema.sql", "utf8");
  const start = sql.indexOf("insert into public.mediums (id, label, label_en, ai_hint, position, looking, looking_en)");
  const values = sql.slice(start, sql.indexOf("\nend\n$do$;", start));
  // Each value is a quoted string, maybe split over lines ('…' '…'), or the position.
  const rows = [...values.matchAll(/\n {2}\(((?:[^)']|'(?:[^']|'')*')*)\)/g)];
  return rows.map(([, row], i) => {
    const parts = [...row.matchAll(/((?:'(?:[^']|'')*'\s*)+)|(\d+)/g)].map(([, text, n]) =>
      text === undefined
        ? Number(n)
        : [...text.matchAll(/'((?:[^']|'')*)'/g)]
            .map((m) => m[1])
            .join("")
            .replace(/''/g, "'"),
    );
    const [id, label, en, aiHint, position, looking, lookingEn] = parts as [
      string,
      string,
      string,
      string,
      number,
      string,
      string,
    ];
    expect(position, id).toBe(i + 1);
    return { id, label, en, aiHint, looking, lookingEn, accepting: true };
  });
}

describe("DEFAULT_MEDIUMS", () => {
  it("are the ones schema.sql starts the table with, in the same order", () => {
    expect(schemaMediums()).toEqual(DEFAULT_MEDIUMS);
  });

  it("have distinct ids, each a valid one", () => {
    const ids = DEFAULT_MEDIUMS.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(MediumIdSchema.safeParse(id).success, id).toBe(true);
  });
});

describe("MediumIdSchema", () => {
  it("refuses the AI's answer for none, and ids not made of lower-case words", () => {
    for (const id of ["khac", "Chi-mau", "chi mau", "x", "-chi"]) {
      expect(MediumIdSchema.safeParse(id).success, id).toBe(false);
    }
  });
});

const closed: Medium = { id: "mau-sap", label: "Màu sáp", en: "Crayons", aiHint: "wax crayons", accepting: false };
const list = [...DEFAULT_MEDIUMS, closed];

describe("finding a medium", () => {
  it("names a medium by the list, and one the list does not have by its id", () => {
    expect(mediumText(list, "mau-sap")).toEqual({ vi: "Màu sáp", en: "Crayons" });
    expect(mediumOf(list, "da-xoa")).toMatchObject({ id: "da-xoa", label: "da-xoa", en: "da-xoa", accepting: false });
  });

  it("offers only accepting mediums for new works; keeps a work's own; admins may use any", () => {
    expect(acceptingMediums(list).map((m) => m.id)).not.toContain("mau-sap");
    expect(mayChooseMedium(list, "chi-mau")).toBe(true);
    expect(mayChooseMedium(list, "mau-sap")).toBe(false);
    expect(mayChooseMedium(list, "mau-sap", { current: "mau-sap" })).toBe(true);
    expect(mayChooseMedium(list, "mau-sap", { admin: true })).toBe(true);
    expect(mayChooseMedium(list, "da-xoa", { admin: true, current: "da-xoa" })).toBe(false);
  });

  it("gives the prompt on how to look, in English when there is one, else in Vietnamese", () => {
    const [first] = DEFAULT_MEDIUMS;
    expect(lookingText(first)).toEqual({ vi: first.looking, en: first.lookingEn });
    expect(lookingText({ ...closed, looking: "Nhìn sáp." })).toEqual({ vi: "Nhìn sáp.", en: "Nhìn sáp." });
    expect(lookingText(closed)).toBeUndefined();
    expect(lookingText(undefined)).toBeUndefined();
  });
});
