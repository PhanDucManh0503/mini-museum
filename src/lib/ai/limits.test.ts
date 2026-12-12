import { describe, expect, it } from "vitest";
import { CallLimiter } from "./limits";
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
