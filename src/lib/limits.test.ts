import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { checkReportLimit, REPORTS_PER_HOUR } from "./limits";

const send = (address: string | null, times: number) =>
  Array.from({ length: times }, () => checkReportLimit(address)).filter(Boolean).length;

describe("checkReportLimit", () => {
  it("lets a class behind one address report, then stops a loop", () => {
    expect(REPORTS_PER_HOUR).toBeGreaterThanOrEqual(40);
    expect(send("203.0.113.7", REPORTS_PER_HOUR + 5)).toBe(REPORTS_PER_HOUR);
  });

  it("counts each address on its own", () => {
    expect(send("203.0.113.8", 1)).toBe(1);
  });

  it("does not count senders whose address is unknown together", () => {
    expect(send(null, REPORTS_PER_HOUR + 5)).toBe(REPORTS_PER_HOUR + 5);
  });
});
