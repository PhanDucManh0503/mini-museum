import { describe, expect, it } from "vitest";
import { QUESTION_MAX, readQuestion } from "./form";

describe("the question for the admin assistant", () => {
  it("keeps the question on one line, without the spaces around it", () => {
    const question = "Tuần này có bao nhiêu lượt xem?";
    expect(readQuestion("  Tuần này\n có bao nhiêu   lượt xem? ")).toEqual({ question });
  });

  it.each([
    ["nothing", undefined, "Hãy gõ câu hỏi."],
    ["only spaces", "   ", "Hãy gõ câu hỏi."],
    ["a pasted document", "a".repeat(QUESTION_MAX + 1), "Câu hỏi dài quá 300 ký tự, hãy hỏi ngắn hơn."],
  ])("refuses %s", (_, value, error) => {
    expect(readQuestion(value)).toEqual({ error });
  });
});
