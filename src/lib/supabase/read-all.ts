/** PostgREST answers at most this many rows to one request, however many match (Supabase's default). */
export const PAGE_ROWS = 1000;

type ReadError = { message: string; code?: string };

/**
 * Every row of a read, a page at a time: without this, the works after the thousandth silently go missing. `page`
 * must sort by something unique, or a row can fall between two pages. Stops at the first error and returns it, never
 * the rows read so far: half an exhibition is not an answer.
 */
export async function readAll<Row>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown; error: ReadError | null }>,
): Promise<{ data: Row[]; error: null } | { data: null; error: ReadError }> {
  const rows: Row[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE_ROWS - 1);
    if (error) return { data: null, error };
    const got = (data ?? []) as Row[];
    rows.push(...got);
    if (got.length < PAGE_ROWS) return { data: rows, error: null };
  }
}
