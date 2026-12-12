import { describe, expect, it } from "vitest";
import { ARTWORKS } from "./catalog";
import { isCatalogCode, newArtworkCode, randomArtworkCode } from "./codes";
import { ArtworkCodeSchema } from "./schema";

describe("artwork codes", () => {
  it("are 6 lowercase letters or digits", () => {
    for (let i = 0; i < 200; i++) expect(ArtworkCodeSchema.safeParse(randomArtworkCode()).success).toBe(true);
  });

  it("never reuse a code from catalog.json, whose QR codes may be printed", () => {
    const taken = ARTWORKS[0].code;
    expect(isCatalogCode(taken)).toBe(true);
    // A picker that would spell the catalog code first, then "aaaaaa".
    const letters = [...taken].map((c) => "abcdefghijklmnopqrstuvwxyz0123456789".indexOf(c));
    let i = 0;
    const pick = () => (i < 6 ? letters[i++] : 0);
    expect(newArtworkCode(pick)).toBe("aaaaaa");
  });
});
