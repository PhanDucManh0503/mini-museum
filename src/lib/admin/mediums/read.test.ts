import { describe, expect, it } from "vitest";
import { toMediumRows } from "./read";

describe("the mediums as the page edits them", () => {
  const row = {
    id: "chi-mau",
    label: "Chì màu",
    label_en: "Coloured pencils",
    ai_hint: "coloured pencils",
    looking: null,
    looking_en: null,
    accepting: true,
    updated_at: "2026-12-19T03:21:14.236999+00:00",
  };

  it("keeps the order, gives every text, and the newest change as base", () => {
    const later = {
      ...row,
      id: "but-bi-xanh",
      looking: "Nhìn gần.",
      looking_en: "Look closely.",
      accepting: false,
      updated_at: "2026-12-19T05:00:00+00:00",
    };
    expect(toMediumRows([row, later])).toEqual({
      rows: [
        { id: "chi-mau", label: "Chì màu", en: "Coloured pencils", aiHint: "coloured pencils", looking: "",
          lookingEn: "", accepting: true, isNew: false },
        { id: "but-bi-xanh", label: "Chì màu", en: "Coloured pencils", aiHint: "coloured pencils",
          looking: "Nhìn gần.", lookingEn: "Look closely.", accepting: false, isNew: false },
      ],
      base: "2026-12-19T05:00:00+00:00",
    });
  });

  it("gives an empty list no base, and nothing for a row it cannot read", () => {
    expect(toMediumRows([])).toEqual({ rows: [], base: null });
    expect(toMediumRows([{ ...row, accepting: "yes" }])).toBeNull();
  });
});
