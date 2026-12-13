import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/admin/access";
import { readAssistantData } from "@/lib/admin/assistant/read";
import { aiProvider } from "@/lib/ai";
import { serverSupabase } from "@/lib/supabase/server";
import { AdminNav } from "../admin-nav";
import { AssistantChat } from "./assistant-chat";

export const metadata: Metadata = { title: "Trợ lý · Quản trị", robots: { index: false } };

/** Reads the session and may redirect or answer 404 before anything renders, so the page blocks rather than streams. */
export const instant = false;

const SUGGESTIONS = [
  "Đang có việc gì chờ admin không?",
  "Tháng này học sinh gửi bao nhiêu tranh, duyệt bao nhiêu?",
  "Khu nào được xem nhiều nhất trong 30 ngày qua?",
  "Tranh nào được xem nhiều nhất tuần này?",
  "Chi phí AI tháng này là bao nhiêu?",
  "Làm sao ẩn một tranh khỏi triển lãm?",
];

/**
 * P4.7: the admin assistant. A teacher asks in words; the AI answers from the numbers of the statistics page and the
 * admin pages' instructions, read through fixed queries, and can change nothing. Organisers' page, so Vietnamese only.
 */
export default async function AssistantPage() {
  await requireAdmin("/admin/assistant");
  const aiOn = aiProvider() !== null;

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:py-16">
      <h1 className="font-display text-3xl font-bold">Trợ lý</h1>
      <AdminNav current="/admin/assistant" />

      <p className="mt-6 text-sm text-ink-soft">
        Hỏi về số liệu triển lãm (việc đang chờ, lượt xem, tranh theo khu, theo tháng, chi phí AI) hoặc cách làm một
        việc trong khu quản trị. Trợ lý chỉ đọc số liệu, không duyệt, sửa hay xoá gì; mỗi câu hỏi được trả lời riêng.
      </p>

      {aiOn ? (
        <AssistantChat suggestions={SUGGESTIONS} />
      ) : (
        <p role="status" className="mt-6 rounded-2xl border border-ink/10 bg-white/70 p-4 text-sm">
          Trợ lý chưa bật: máy chủ cần khoá AI (<code>GEMINI_API_KEY</code> hoặc <code>ANTHROPIC_API_KEY</code>). Số
          liệu vẫn xem được ở trang{" "}
          <Link href="/admin/stats" className="underline underline-offset-2">
            Thống kê
          </Link>
          .
        </p>
      )}

      <details className="mt-10 rounded-2xl border border-ink/10 bg-white/70 p-4 text-sm">
        <summary className="cursor-pointer font-semibold">Trợ lý đọc những số liệu nào?</summary>
        <p className="mt-2 text-xs text-ink-soft">
          Đúng những câu dưới đây, tính từ cùng số liệu với trang Thống kê. Không có ảnh, tên học sinh hay thông tin
          tài khoản nào; tên tranh là tên đang hiện công khai. Câu trả lời có con số không có ở đây thì không hiện.
        </p>
        <Suspense fallback={<p className="mt-3 text-ink-soft">Đang đọc số liệu…</p>}>
          <DataList />
        </Suspense>
      </details>
    </div>
  );
}

async function DataList() {
  const data = await readAssistantData(await serverSupabase());
  if (!data) {
    return <p className="mt-3 text-ink-soft">Chưa đọc được số liệu (có thể cần chạy lại supabase/schema.sql).</p>;
  }
  return (
    <div className="mt-3 space-y-4">
      {data.sections.map((s) => (
        <section key={s.id}>
          <h2 className="text-[13px] font-semibold">
            <Link href={s.href} className="underline-offset-2 hover:underline">
              {s.title}
            </Link>
          </h2>
          <ul className="mt-1 space-y-0.5 text-[13px] text-ink-soft">
            {s.lines.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
