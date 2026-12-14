import { describe, expect, it } from "vitest";
import { addNotice, countCard, NOTICES_KEPT, noticesToShow, type ActionNotice } from "./notices";

const notice = (key: string, message = "Đã duyệt."): ActionNotice => ({ key, title: `Tranh ${key}`, message });

describe("admin action notices", () => {
  it("keeps the newest first, one per item, at most NOTICES_KEPT", () => {
    let kept: ActionNotice[] = [];
    for (const key of ["a", "b", "c"]) kept = addNotice(kept, notice(key));
    expect(kept.map((n) => n.key)).toEqual(["c", "b", "a"]);

    kept = addNotice(kept, notice("a", "Đã ẩn."));
    expect(kept.map((n) => [n.key, n.message])).toEqual([
      ["a", "Đã ẩn."],
      ["c", "Đã duyệt."],
      ["b", "Đã duyệt."],
    ]);

    for (const key of ["d", "e", "f", "g"]) kept = addNotice(kept, notice(key));
    expect(kept).toHaveLength(NOTICES_KEPT);
    expect(kept.map((n) => n.key)).toEqual(["g", "f", "e", "d", "a"]);
  });

  it("shows only the notices whose card has left the page", () => {
    const kept = [notice("a"), notice("b"), notice("c")];
    expect(noticesToShow(kept, new Set(["b"])).map((n) => n.key)).toEqual(["a", "c"]);
    expect(noticesToShow(kept, new Set())).toEqual(kept);
  });

  it("counts a card in and out, so a key stays on the page until its last card leaves", () => {
    let onPage = countCard(new Map(), "a", 1);
    onPage = countCard(onPage, "a", 1);
    onPage = countCard(onPage, "a", -1);
    expect(onPage.has("a")).toBe(true);
    onPage = countCard(onPage, "a", -1);
    expect(onPage.has("a")).toBe(false);
  });
});
