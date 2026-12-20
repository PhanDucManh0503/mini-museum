import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MEDIUM_HINTS } from "../ai/artwork-check";
import { BY_MEDIUM } from "./looking";
import { MEDIUMS } from "./schema";

/** The mediums supabase/schema.sql puts into a new `mediums` table, as the code reads them (until PR F of P3.14). */
function schemaMediums() {
  const sql = readFileSync("supabase/schema.sql", "utf8");
  const start = sql.indexOf("insert into public.mediums (id, label, label_en, ai_hint, position, looking, looking_en)");
  const values = sql.slice(start, sql.indexOf("\nend\n$do$;", start));
  // Each value is a quoted string, maybe split over lines ('…' '…'), or the position.
  const rows = [...values.matchAll(/\n {2}\(((?:[^)']|'(?:[^']|'')*')*)\)/g)];
  return rows.map(([, row]) => {
    const parts = [...row.matchAll(/((?:'(?:[^']|'')*'\s*)+)|(\d+)/g)].map(([, text, n]) =>
      text === undefined
        ? Number(n)
        : [...text.matchAll(/'((?:[^']|'')*)'/g)]
            .map((m) => m[1])
            .join("")
            .replace(/''/g, "'"),
    );
    const [id, label, en, hint, position, lookingVi, lookingEn] = parts;
    return { id, label, en, hint, position, looking: { vi: lookingVi, en: lookingEn } };
  });
}

describe("the mediums schema.sql starts the table with", () => {
  it("are the code's, in order, with the AI's hint and the artwork page's prompt on how to look", () => {
    expect(schemaMediums()).toEqual(
      MEDIUMS.map((m, i) => ({
        id: m.id,
        label: m.label,
        en: m.en,
        hint: MEDIUM_HINTS[m.id],
        position: i + 1,
        looking: BY_MEDIUM[m.id],
      })),
    );
  });
});
