import { describe, expect, it } from "vitest";
import { z } from "zod";
import { jsonTask, readJson } from "./task";

const shape = z.object({ title: z.string(), fandom: z.string().nullable() });
const read = z.object({ title: z.string().trim().min(1), fandom: z.string().nullable() });

describe("jsonTask", () => {
  it("gives Gemini the shape as JSON Schema without $schema, and reads with the shape when no reader is given", () => {
    const task = jsonTask({ prompt: "p", shape, maxTokens: 100, timeoutMs: 1000 });
    expect(task.jsonSchema).toMatchObject({ type: "object", required: ["title", "fandom"] });
    expect(task.jsonSchema).not.toHaveProperty("$schema");
    expect(task.read).toBe(shape);
  });

  it("keeps a separate reader that cleans the answer", () => {
    expect(jsonTask({ prompt: "p", shape, read, maxTokens: 100, timeoutMs: 1000 }).read).toBe(read);
  });
});

describe("readJson", () => {
  it("returns the checked answer with the cost", () => {
    const text = JSON.stringify({ title: " Rem ", fandom: null });
    expect(readJson(read, text, "done", 0.5)).toEqual({ ok: true, data: { title: "Rem", fandom: null }, costUsd: 0.5 });
  });

  it("reports a refusal, whatever the text", () => {
    expect(readJson(read, "{}", "refused", 0.1)).toEqual({ ok: false, error: "refused", costUsd: 0.1 });
  });

  it.each([
    ["a cut-off answer, even one that parses", JSON.stringify({ title: "Rem", fandom: null }), "cut"],
    ["text that is not JSON", "Xin chào", "done"],
    ["an answer that fails the check", JSON.stringify({ title: "  ", fandom: null }), "done"],
  ] as const)("gives nothing for %s, keeping the cost", (_, text, ending) => {
    expect(readJson(read, text, ending, 0.2)).toEqual({ ok: false, error: "unusable", costUsd: 0.2 });
  });
});
