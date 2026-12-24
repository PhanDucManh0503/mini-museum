import { describe, expect, it } from "vitest";
import { sameSending, type Sending } from "./resend";

const picture = () => new File(["x"], "meo.jpg", { type: "image/jpeg", lastModified: 1 });
const frame = new Blob(["f"]);
const voice = new Blob(["v"]);
const sending = (change: Partial<Sending> = {}): Sending => ({
  fields: { title: "Mèo" },
  picture: picture(),
  frames: [frame],
  voice,
  ...change,
});

describe("sameSending", () => {
  it("knows the same work sent again, though the form gives a new File each time", () => {
    expect(sameSending(sending(), sending())).toBe(true);
  });

  it("sees any change: text, picture, process photos, recording", () => {
    const other = new File(["yy"], "meo.jpg", { type: "image/jpeg", lastModified: 2 });
    for (const change of [
      { fields: { title: "Chó" } },
      { picture: other },
      { frames: [] },
      { frames: [new Blob(["f"])] },
      { voice: null },
    ]) {
      expect(sameSending(sending(), sending(change))).toBe(false);
    }
  });
});
