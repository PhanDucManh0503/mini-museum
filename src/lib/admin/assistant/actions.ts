"use server";

import { currentAdmin } from "@/lib/admin/access";
import { aiProvider, askAssistant, type AiProvider } from "@/lib/ai";
import { serverSupabase } from "@/lib/supabase/server";
import { assistantRequest, groundedAnswer, sourcesOf } from "./data";
import { readQuestion } from "./form";
import { readAssistantData } from "./read";

export type AssistantReply =
  | { ok: true; text: string; sources: { title: string; href: string }[]; provider: AiProvider }
  | { ok: false; error: string };

const fail = (error: string): AssistantReply => ({ ok: false, error });

/**
 * One question to the admin assistant (P4.7). The data is read again here, as the admin asking, through the fixed
 * queries in ./read.ts; the AI answers from it and from nothing else, and an answer with a number the data does not
 * have is not shown. Nothing is written: the assistant only reads.
 */
export async function askAssistantAction(question: unknown): Promise<AssistantReply> {
  const admin = await currentAdmin();
  if (!admin) return fail("Chỉ tài khoản admin mới dùng được trợ lý.");
  const read = readQuestion(question);
  if ("error" in read) return fail(read.error);
  if (!aiProvider()) return fail("Trợ lý chưa bật: máy chủ chưa có khoá AI.");

  const data = await readAssistantData(await serverSupabase());
  if (!data) return fail("Chưa đọc được số liệu. Thử lại sau ít phút, hoặc xem trang Tổng quan.");

  const reply = await askAssistant(admin.id, assistantRequest(read.question, data));
  if (reply === "over-limit") {
    return fail("Hôm nay đã hỏi nhiều quá, mai hỏi tiếp nhé. Số liệu vẫn có ở trang Tổng quan.");
  }
  if (!reply) return fail("Trợ lý chưa trả lời được lúc này (dịch vụ AI lỗi). Thử lại sau ít phút.");
  if (!reply.result.ok) {
    return fail(
      reply.result.error === "refused"
        ? "Trợ lý không trả lời câu này. Thử hỏi cách khác."
        : "Trợ lý chưa trả lời được câu này, thử hỏi lại hoặc hỏi ngắn hơn.",
    );
  }
  const { text, sources } = reply.result;
  // A number the data does not have means the AI counted or guessed: say so rather than show it.
  if (!groundedAnswer(text, read.question, data)) {
    console.warn(JSON.stringify({ ai: "admin-assistant", provider: reply.provider, dropped: "number not in data" }));
    return fail(
      "Trợ lý chưa trả lời chắc được câu này (câu trả lời có con số không có trong số liệu). Thử hỏi cách khác, " +
        "hoặc xem trang Tổng quan.",
    );
  }
  return { ok: true, text, sources: sourcesOf(sources, data), provider: reply.provider };
}
