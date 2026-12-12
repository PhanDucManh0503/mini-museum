import { expect, test } from "vitest";
import { normalizeForSearch } from "./search";

test("finds Vietnamese words typed without accents", () => {
  expect(normalizeForSearch("  Cánh Đồng ")).toBe("canh dong");
  expect(normalizeForSearch("Chân dung bút bi")).toBe("chan dung but bi");
});
