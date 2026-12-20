import { describe, expect, it } from "vitest";
import { DEFAULT_MEDIUMS, type Medium } from "../artworks/mediums";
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

const medium = (id: string, aiHint = id): Medium => ({ id, label: id, en: id, aiHint, accepting: true });

describe("the sections the AI picks from", () => {
  it("lists each offered section with its name and description, and no other", () => {
    const famous = section("danh-nhan", { label: "Danh nhân", description: "Chân dung danh nhân." });
    const prompt = systemPrompt([famous, section("game")], DEFAULT_MEDIUMS);
    expect(prompt).toContain("- danh-nhan: Danh nhân. Chân dung danh nhân.");
    expect(prompt).toContain("- game: game\n");
    expect(prompt).not.toContain("- anime:");
  });

  it("accepts only an offered section in the answer", () => {
    const task = checkTask([section("game")], DEFAULT_MEDIUMS);
    const answer = { theme: "game", medium: "khac", title: "Furina", fandom: null, needsReview: false, reason: null };
    expect(task.read.safeParse(answer).success).toBe(true);
    expect(task.read.safeParse({ ...answer, theme: "anime" }).success).toBe(false);
  });

  it("needs at least one section to offer", () => {
    expect(() => checkTask([], DEFAULT_MEDIUMS)).toThrow();
  });
});

describe("the mediums the AI picks from", () => {
  const answer = { theme: "game", medium: "khac", title: "Furina", fandom: null, needsReview: false, reason: null };

  it("lists each offered medium with its hint, and no other", () => {
    const prompt = systemPrompt([section("game")], [medium("mau-sap", "wax crayons")]);
    expect(prompt).toContain("- mau-sap: wax crayons\n");
    expect(prompt).not.toContain("- chi-mau:");
  });

  it("accepts only an offered medium, or none", () => {
    const task = checkTask([section("game")], [medium("mau-sap")]);
    expect(task.read.parse({ ...answer, medium: "mau-sap" }).medium).toBe("mau-sap");
    expect(task.read.parse(answer).medium).toBeUndefined();
    expect(task.read.safeParse({ ...answer, medium: "chi-mau" }).success).toBe(false);
  });

  it("answers none when no medium is offered", () => {
    const task = checkTask([section("game")], []);
    expect(task.read.parse(answer).medium).toBeUndefined();
    expect(task.read.safeParse({ ...answer, medium: "mau-sap" }).success).toBe(false);
  });
});
