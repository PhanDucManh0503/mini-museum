import { describe, expect, it } from "vitest";
import { newArtworkCode } from "./codes";
import { ArtworkCodeSchema } from "./schema";

describe("artwork codes", () => {
  it("are 6 lowercase letters or digits", () => {
    for (let i = 0; i < 200; i++) expect(ArtworkCodeSchema.safeParse(newArtworkCode()).success).toBe(true);
  });

  it("spell what the picker picks", () => {
    let i = 0;
    expect(newArtworkCode(() => [0, 25, 26, 35, 1, 2][i++])).toBe("az09bc");
  });
});
