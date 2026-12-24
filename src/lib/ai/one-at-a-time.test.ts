import { describe, expect, it } from "vitest";
import { oneAtATime } from "./one-at-a-time";

/** A job whose runs end when the test says so. */
function slowJob() {
  const runs: { limit: number; end: (made: number) => void; fail: () => void }[] = [];
  const job = (limit: number) =>
    new Promise<number>((resolve, reject) => runs.push({ limit, end: resolve, fail: () => reject(new Error("down")) }));
  return { runs, run: oneAtATime(job) };
}
const settle = () => new Promise((resolve) => setTimeout(resolve));

describe("oneAtATime", () => {
  it("runs once more for calls that came during a run, never two runs side by side", async () => {
    const { runs, run } = slowJob();
    const calls = [run(20), run(20), run(5)];
    expect(runs.map((r) => r.limit)).toEqual([20]);
    runs[0].end(2);
    await settle();
    expect(runs.map((r) => r.limit)).toEqual([20, 5]);
    runs[1].end(1);
    expect(await Promise.all(calls)).toEqual([3, 3, 3]);
    await settle();
    expect(runs).toHaveLength(2);
  });

  it("starts afresh after a run, also one that failed", async () => {
    const { runs, run } = slowJob();
    const first = run(1);
    runs[0].fail();
    await expect(first).rejects.toThrow("down");
    const second = run(2);
    runs[1].end(4);
    expect(await second).toBe(4);
  });
});
