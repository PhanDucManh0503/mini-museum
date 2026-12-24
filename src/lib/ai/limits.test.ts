import { describe, expect, it } from "vitest";
import { CallLimiter, takeBoth } from "./limits";
import { costUsd } from "./pricing";

describe("CallLimiter", () => {
  it("allows a set number of calls per person in the window, then again once it has passed", () => {
    let now = 0;
    const limiter = new CallLimiter(2, 1000, () => now);
    expect([limiter.take("a"), limiter.take("a"), limiter.take("a"), limiter.take("b")]).toEqual([
      true,
      true,
      false,
      true,
    ]);
    now = 999;
    expect(limiter.take("a")).toBe(false);
    now = 1000;
    expect(limiter.take("a")).toBe(true);
  });

  it("forgets keys whose calls are all past the window, and only those", () => {
    let now = 5000;
    const limiter = new CallLimiter(1, 1000, () => now);
    limiter.take("old");
    now = 5900;
    limiter.take("recent");
    now = 6000;
    limiter.take("new");
    expect([...(limiter as unknown as { calls: Map<string, unknown> }).calls.keys()]).toEqual(["recent", "new"]);
    expect(limiter.take("recent")).toBe(false);
  });
});

describe("giving a call back", () => {
  it("frees one call of that person, and does nothing for someone who took none", () => {
    const limiter = new CallLimiter(1, 1000, () => 0);
    limiter.take("a");
    limiter.release("a");
    limiter.release("b");
    expect([limiter.take("a"), limiter.take("a"), limiter.take("b"), limiter.take("b")]).toEqual([true, false, true, false]);
  });
});

describe("takeBoth", () => {
  it("says whose allowance is used up, and charges neither then", () => {
    const own = new CallLimiter(2, 1000, () => 0);
    const everybody = new CallLimiter(3, 1000, () => 0);
    const take = (key: string) => takeBoth(own, key, everybody);
    expect([take("a"), take("a"), take("a"), take("b"), take("b")]).toEqual(["ok", "ok", "own", "ok", "everybody"]);
    // b has one left of their own: the full day did not use it up, nor did a's refusal use up the day.
    expect([own.take("b"), own.take("b")]).toEqual([true, false]);
  });
});

describe("costUsd", () => {
  it("prices input, output and cached tokens", () => {
    expect(costUsd("claude-haiku-5-5", { input_tokens: 2_000_000, output_tokens: 1_000_000 })).toBeCloseTo(0.7);
    const cached = {
      input_tokens: 0,
      output_tokens: 0,
      cache_creation_input_tokens: 1e6,
      cache_read_input_tokens: 1e6,
    };
    expect(costUsd("claude-haiku-5-5", cached)).toBeCloseTo(0.135);
  });
});
