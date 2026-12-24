import { describe, expect, it } from "vitest";
import { cleanUnfinishedEdits, WORKS_PER_RUN } from "./unfinished-edits";

const now = new Date("2026-12-24T12:00:00Z");
const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3_600_000).toISOString();
const token = (letter: string) => letter.repeat(12);

type Row = { original_path: string; audio_path?: string | null };

/** A secret-key client over these works (all of owner u1), their waiting edits, and the files stored: path → hours old. */
function fakeSecret(works: Record<string, Row>, edits: Record<string, Row>, stored: Record<string, number>, stuck?: string) {
  const files = new Map(Object.entries(stored));
  const listed: string[] = [];
  const client = {
    from: (table: string) => ({
      select: () => {
        const all: Record<string, unknown> = {
          range: (from: number, to: number) => {
            const data = Object.keys(works).slice(from, to + 1).map((id) => ({ id, owner_id: "u1" }));
            return { overrideTypes: async () => ({ data, error: null }) };
          },
          eq: (_: string, id: string) => ({
            maybeSingle: async () => ({ data: (table === "artworks" ? works : edits)[id] ?? null, error: null }),
          }),
        };
        for (const m of ["not", "neq", "order"]) all[m] = () => all;
        return all;
      },
    }),
    storage: {
      from: () => ({
        list: async (folder: string) => {
          listed.push(folder);
          const inside = [...files].filter(([path]) => path.startsWith(`${folder}/`));
          const data = inside.map(([path, hours]) => ({ name: path.split("/").pop()!, id: path, created_at: hoursAgo(hours) }));
          return { data, error: null };
        },
        remove: async (paths: string[]) => {
          if (stuck && paths.some((p) => p.startsWith(stuck))) return { error: { message: "storage down" } };
          for (const path of paths) files.delete(path);
          return { error: null };
        },
      }),
    },
  } as unknown as Parameters<typeof cleanUnfinishedEdits>[0];
  return { client, files, listed };
}

describe("cleaning up after edits never finished", () => {
  it("removes a day-old edit's uploads, never a file in use or one of the work's own names", async () => {
    const inUse = `u1/w1/original-${token("a")}.jpg`;
    const waiting = `u1/w1/original-${token("b")}.png`;
    const kept = {
      [inUse]: 900,
      [waiting]: 100,
      "u1/w1/original.jpg": 900,
      "u1/w1/original-r1.jpg": 900,
      "u1/w1/thumb.webp": 900,
      "u1/w1/process-1.jpg": 900,
      "u1/w1/voice.webm": 900,
      [`u1/w1/original-${token("c")}.jpg`]: 23,
    };
    const left = {
      [`u1/w1/original-${token("d")}.webp`]: 25,
      [`u1/w1/process-2-${token("d")}.jpg`]: 25,
      [`u1/w1/voice-${token("d")}.webm`]: 25,
    };
    const { client, files } = fakeSecret({ w1: { original_path: inUse } }, { w1: { original_path: waiting } }, { ...kept, ...left });
    expect(await cleanUnfinishedEdits(client, now)).toEqual({ removed: 3 });
    expect([...files.keys()]).toEqual(Object.keys(kept));
  });

  it("reports a failure, and still cleans the other works", async () => {
    const works = { w1: { original_path: "u1/w1/original.jpg" }, w2: { original_path: "u1/w2/original.jpg" } };
    const stored = { [`u1/w1/voice-${token("a")}.webm`]: 48, [`u1/w2/voice-${token("a")}.webm`]: 48 };
    const { client, files } = fakeSecret(works, {}, stored, "u1/w1/");
    expect(await cleanUnfinishedEdits(client, now)).toEqual({ error: "remove files: storage down" });
    expect([...files.keys()]).toEqual([`u1/w1/voice-${token("a")}.webm`]);
  });

  it("takes the next part of a long list each day, until every work had its turn", async () => {
    const ids = Array.from({ length: WORKS_PER_RUN * 2 + 1 }, (_, i) => `w${i}`);
    const { client, listed } = fakeSecret(Object.fromEntries(ids.map((id) => [id, { original_path: "x" }])), {}, {});
    for (let day = 0; day < 3; day++) await cleanUnfinishedEdits(client, new Date(now.getTime() + day * 24 * 3_600_000));
    expect(new Set(listed).size).toBe(ids.length);
    expect(listed).toHaveLength(ids.length);
  });
});
