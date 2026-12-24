import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadWorks, parseWorkSearch } from "./read";

type Row = { id: string; code: string; title: string; status: string };
let rows: Row[] = [];

/** The filters loadWorks uses, on the rows above. */
function table() {
  let found = rows;
  let head = false;
  const query = {
    select: (_: string, options?: { head?: boolean }) => ((head = Boolean(options?.head)), query),
    not: (column: string) => {
      if (column === "removal_requested_at") found = [];
      return query;
    },
    in: () => query,
    eq: (column: keyof Row, value: string) => ((found = found.filter((r) => r[column] === value)), query),
    ilike: (_: string, pattern: string) => {
      const wanted = pattern.slice(1, -1).toLowerCase();
      found = found.filter((r) => r.title.toLowerCase().includes(wanted));
      return query;
    },
    order: () => query,
    limit: () => query,
    range: (from: number, to: number) => ((page = [from, to]), query),
    overrideTypes: () => query,
    then: (done: (answer: unknown) => unknown) =>
      Promise.resolve(
        page && page[0] > found.length
          ? { data: null, count: null, error: { code: "PGRST103", message: "Requested range not satisfiable" } }
          : { data: head ? null : found.slice(page?.[0], page && page[1] + 1), count: found.length, error: null },
      ).then(done),
  };
  let page: [number, number] | undefined;
  return query;
}

vi.mock("@/lib/supabase/server", () => ({
  serverSupabase: async () => ({
    from: table,
    storage: { from: () => ({ createSignedUrls: async () => ({ data: [], error: null }) }) },
  }),
  supabaseConfig: () => ({ url: "https://example.test", key: "k" }),
}));

const work = (code: string, title: string, status = "approved"): Row => ({ id: code, code, title, status });
beforeEach(() => {
  rows = [work("abc123", "Mùa hè"), work("def456", "Furina", "approved"), work("ghi789", "Sông", "hidden")];
});

describe("loadWorks", () => {
  it("finds a title of six letters, though it looks like a code", async () => {
    const found = await loadWorks("approved", parseWorkSearch("Furina"));
    expect(found).toMatchObject({ byCode: false, total: 1 });
    expect(found.works.map((w) => w.code)).toEqual(["def456"]);
  });

  it("finds a code in any status, whatever the view", async () => {
    const found = await loadWorks("approved", parseWorkSearch("GHI789"));
    expect(found).toMatchObject({ byCode: true, total: 1 });
    expect(found.works.map((w) => w.code)).toEqual(["ghi789"]);
  });

  it("shows the last page when the one asked for has gone", async () => {
    rows = Array.from({ length: 6 }, (_, i) => work(`aaaaa${i}`, `Tranh ${i}`));
    for (const asked of [3, 9]) {
      const found = await loadWorks("approved", null, asked, 5);
      expect(found).toMatchObject({ page: 2, total: 6 });
      expect(found.works.map((w) => w.code)).toEqual(["aaaaa5"]);
    }
  });
});
