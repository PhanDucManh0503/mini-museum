import { describe, expect, it } from "vitest";
import type { Section } from "../artworks/sections";
import { checkTask, systemPrompt } from "./artwork-check";

const section = (id: string, extra: Partial<Section> = {}): Section => ({
  id,
  label: id,
  en: id,
  letter: id[0].toUpperCase(),
  palette: "pastel",
  accepting: true,
  ...extra,
});

describe("the sections the AI picks from", () => {
  it("lists each offered section with its name and description, and no other", () => {
    const famous = section("danh-nhan", { label: "Danh nhân", description: "Chân dung danh nhân." });
    const prompt = systemPrompt([famous, section("game")]);
    expect(prompt).toContain("- danh-nhan: Danh nhân. Chân dung danh nhân.");
    expect(prompt).toContain("- game: game\n");
    expect(prompt).not.toContain("- anime:");
  });

  it("accepts only an offered section in the answer", () => {
    const task = checkTask([section("game")]);
    const answer = { theme: "game", medium: "khac", title: "Furina", fandom: null, needsReview: false, reason: null };
    expect(task.read.safeParse(answer).success).toBe(true);
    expect(task.read.safeParse({ ...answer, theme: "anime" }).success).toBe(false);
  });

  it("needs at least one section to offer", () => {
    expect(() => checkTask([])).toThrow();
  });
});
