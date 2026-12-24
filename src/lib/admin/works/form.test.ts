import { describe, expect, it } from "vitest";
import { likePattern, parseWorkSearch, parseWorkView } from "./read";
import { readWorkOp } from "./form";

const artworkId = "10000000-0000-4000-8000-000000000001";

function form(fields: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
}

describe("readWorkOp", () => {
  it("hides and shows, with an optional reason", () => {
    expect(readWorkOp(form({ op: "hide", artworkId, note: "  " }))).toEqual({
      op: { op: "hide", artworkId, note: undefined },
    });
    expect(readWorkOp(form({ op: "show", artworkId }))).toEqual({ op: { op: "show", artworkId } });
  });

  it("removes only when the admin ticked that it cannot be undone", () => {
    expect(readWorkOp(form({ op: "remove", artworkId, note: "Học sinh xin gỡ" }))).toEqual({
      error: "Đánh dấu ô xác nhận: gỡ rồi thì không hiện lại được.",
    });
    expect(readWorkOp(form({ op: "remove", artworkId, note: "Học sinh xin gỡ", sure: "on" }))).toEqual({
      op: { op: "remove", artworkId, note: "Học sinh xin gỡ", sure: "on" },
    });
  });

  it("checks corrected details like the posting form", () => {
    const edit = { op: "edit", artworkId, title: "  Furina  ", theme: "game", medium: "", fandom: "", description: "" };
    expect(readWorkOp(form(edit))).toEqual({
      op: {
        op: "edit",
        artworkId,
        title: "Furina",
        theme: "game",
        medium: undefined,
        fandom: undefined,
        description: undefined,
      },
    });
    expect(readWorkOp(form({ ...edit, theme: "Phong cảnh" }))).toHaveProperty("error");
    expect(readWorkOp(form({ ...edit, theme: "" }))).toHaveProperty("error");
    expect(readWorkOp(form({ ...edit, title: "" }))).toHaveProperty("error");
  });

  it("sends a stale or edited page back to be reloaded", () => {
    expect(readWorkOp(form({ op: "delete", artworkId }))).toEqual({ error: "Tải lại trang rồi thử lại." });
    expect(readWorkOp(form({ op: "show", artworkId: "1" }))).toEqual({ error: "Tải lại trang rồi thử lại." });
  });
});

describe("searching works", () => {
  it("searches titles, and a code too when it looks like one, in any case", () => {
    expect(parseWorkSearch(" AbC123 ")).toEqual({ title: "AbC123", code: "abc123" });
    expect(parseWorkSearch("Furina   Genshin")).toEqual({ title: "Furina Genshin" });
    expect(parseWorkSearch("   ")).toBeNull();
    expect(parseWorkSearch(["a"])).toBeNull();
  });

  it("matches what was typed literally", () => {
    expect(likePattern("100%_ok\\")).toBe("%100\\%\\_ok\\\\%");
  });

  it("opens on the works on show", () => {
    expect(parseWorkView("hidden")).toBe("hidden");
    expect(parseWorkView("xin_go")).toBe("xin_go");
    expect(parseWorkView("nope")).toBe("approved");
  });
});
