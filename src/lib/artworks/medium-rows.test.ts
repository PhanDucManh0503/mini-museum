import { describe, expect, it, vi } from "vitest";
import { readMediumRows } from "./medium-rows";

const row = {
  id: "chi-mau",
  label: "Chì màu",
  label_en: "Coloured pencils",
  ai_hint: "coloured pencils",
  looking: "Nhìn lớp màu.",
  looking_en: null,
  accepting: false,
};

describe("readMediumRows", () => {
  it("reads a row of the table as a medium", () => {
    expect(readMediumRows([row])).toEqual([
      {
        id: "chi-mau",
        label: "Chì màu",
        en: "Coloured pencils",
        aiHint: "coloured pencils",
        looking: "Nhìn lớp màu.",
        accepting: false,
      },
    ]);
  });

  it("leaves out a row that does not fit, keeping the others in order", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const rows = readMediumRows([{ ...row, id: "khac" }, { ...row, id: "mau-sap" }, { id: "x" }, row]);
    expect(rows.map((m) => m.id)).toEqual(["mau-sap", "chi-mau"]);
    expect(error).toHaveBeenCalledTimes(2);
    error.mockRestore();
  });
});
