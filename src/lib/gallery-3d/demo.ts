import type { PublicArtwork, ThemeId } from "@/lib/artworks/schema";

/**
 * A made-up large exhibition for trying sub-rooms (docs/PLAN.md, 3D.16) before there are that many real works:
 * /gallery/3d?demo=300 on the dev server. The real works are repeated under invented collections, and given codes
 * starting with "demo" so they never collide with real ones. Never used in production builds.
 */
// By the sample's sections (sample.json); works in any other section are left out of the demo.
const COLLECTIONS: Record<ThemeId, [string | undefined, number][]> = {
  // Weights: big collections get sub-rooms (one big enough to split in two), small ones stay in the section room.
  anime: [
    ["Jujutsu Kaisen", 45],
    ["Frieren", 16],
    ["Spy x Family", 12],
    ["Chainsaw Man", 8],
    ["Oshi no Ko", 6],
    ["Haikyuu!!", 5],
    [undefined, 28],
  ],
  game: [
    ["Genshin Impact", 40],
    ["Honkai: Star Rail", 20],
    ["Zenless Zone Zero", 12],
    ["Wuthering Waves", 7],
    ["Blue Archive", 5],
    [undefined, 16],
  ],
  manga: [
    ["One Piece", 8],
    ["Naruto", 6],
    [undefined, 10],
  ],
  // Portraits have no collection: past one room they continue in "Chân dung II, III".
  "chan-dung": [[undefined, 60]],
};
const SHARE: Record<ThemeId, number> = { anime: 0.4, game: 0.3, manga: 0.1, "chan-dung": 0.2 };

export function demoEntries<T extends { artwork: PublicArtwork; note?: string; noteEn?: string; closing?: boolean }>(real: T[], count: number): T[] {
  const n = Math.min(Math.max(Math.round(count), 1), 2000);
  const out: T[] = [];
  for (const theme of Object.keys(SHARE) as ThemeId[]) {
    const pool = real.filter((e) => e.artwork.theme === theme);
    if (!pool.length) continue;
    const want = Math.round(n * SHARE[theme]);
    const weights = COLLECTIONS[theme];
    const sum = weights.reduce((a, [, w]) => a + w, 0);
    let made = 0;
    weights.forEach(([fandom, w], k) => {
      const size = k === weights.length - 1 ? want - made : Math.round((want * w) / sum);
      for (let i = 0; i < size; i++) {
        const base = pool[(made + i) % pool.length];
        const code = `demo${out.length.toString(36)}`;
        out.push({
          ...base,
          note: undefined,
          noteEn: undefined,
          closing: undefined,
          artwork: { ...base.artwork, code, title: `${base.artwork.title} ${i + 1}`, fandom },
        });
      }
      made += size;
    });
  }
  return out;
}

/** The demo size asked for in the URL, on the dev server only. */
export function demoSize(): number | null {
  if (process.env.NODE_ENV === "production" || typeof window === "undefined") return null;
  const value = Number(new URLSearchParams(window.location.search).get("demo"));
  return Number.isFinite(value) && value > 0 ? value : null;
}
