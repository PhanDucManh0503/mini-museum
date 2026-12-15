import type { Metadata } from "next";
import { CONTACT_EMAIL, RULE_SECTIONS, RULES_DRAFT, type RuleBlock } from "@/lib/auth/rules";

export const metadata: Metadata = {
  title: "Quy định sử dụng",
  description: "Thông tin nào được hiển thị, nội dung nào bị cấm, cách báo cáo và cách xin xoá dữ liệu trên Mini Museum.",
  alternates: { canonical: "/rules" },
};

/** P2.2: the rules every student accepts at the welcome step, and what parents need to know. Fully static. */
export default function RulesPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6 sm:py-16">
      <h1 className="font-display text-3xl font-bold sm:text-4xl">Quy định sử dụng và bảo vệ trẻ em</h1>
      {RULES_DRAFT && (
        <p className="mt-4 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
          Đây là bản nháp, đang chờ giáo viên duyệt.
        </p>
      )}

      <nav aria-label="Mục lục" className="mt-8 rounded-xl border border-ink/10 bg-white/60 p-5">
        <ol className="list-decimal pl-5 text-sm">
          {RULE_SECTIONS.map((s) => (
            <li key={s.id}>
              {/* py-1.5 makes each link at least 24px tall, easy to tap on a phone (WCAG 2.5.8, X2). */}
              <a
                href={`#${s.id}`}
                className="inline-block py-1.5 text-ink-soft underline-offset-2 hover:text-ink hover:underline"
              >
                {s.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      {RULE_SECTIONS.map((s) => (
        <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`} className="mt-10 scroll-mt-20">
          <h2 id={`${s.id}-title`} className="font-display text-xl font-bold sm:text-2xl">
            {s.title}
          </h2>
          <div className="mt-3 space-y-3 leading-relaxed text-ink-soft">
            {s.blocks.map((block, i) => (
              <Block key={i} block={block} />
            ))}
          </div>
        </section>
      ))}

      <section id="lien-he" aria-labelledby="lien-he-title" className="mt-10 scroll-mt-20 rounded-xl border border-ink/10 bg-white/60 p-5">
        <h2 id="lien-he-title" className="font-semibold">
          Địa chỉ liên hệ
        </h2>
        <p className="mt-2 text-ink-soft">
          Thầy cô phụ trách Mini Museum:{" "}
          {CONTACT_EMAIL ? (
            <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-accent underline underline-offset-2">
              {CONTACT_EMAIL}
            </a>
          ) : (
            <span>địa chỉ email sẽ được cập nhật. Trong lúc chờ, em hãy báo trực tiếp cho giáo viên mỹ thuật.</span>
          )}
        </p>
      </section>
    </div>
  );
}

function Block({ block }: { block: RuleBlock }) {
  if (typeof block === "string") return <p>{block}</p>;
  return (
    <ul className="list-disc space-y-2 pl-5">
      {block.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}
