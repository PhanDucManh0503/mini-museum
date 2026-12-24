import type { Metadata } from "next";
import { LabelQr, PrintedAddress, PrintedOriginNotice } from "@/components/label-qr";
import { PrintButton } from "@/components/print-button";
import { requireAdmin } from "@/lib/admin/access";
import { getExhibitionOrder } from "@/lib/artworks/repository";
import type { PublicArtwork } from "@/lib/artworks/schema";

export const metadata: Metadata = {
  title: "In nhãn tranh · Quản trị",
  robots: { index: false, follow: false },
};

/** Reads the session and may redirect or answer 404 before anything renders, so the page blocks rather than streams. */
export const instant = false;

/**
 * Wall labels for the real exhibition, four A6 labels to an A4 landscape sheet. For the organisers only: admin
 * accounts, like the rest of /admin (the old address /labels redirects here, see next.config.ts). Following museum label guides (MGNSW, Smithsonian accessible design): text at least
 * 16-18 pt, sans-serif for the details, no italics, dark on white; the QR code sits beside the text and stays
 * secondary to it. The number matches "Tranh số …" on the phone and the 3D gallery's order.
 */
export default async function LabelsPage() {
  await requireAdmin("/admin/labels");
  const entries = await getExhibitionOrder();

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 print:m-0 print:max-w-none print:p-0">
      <div className="mb-8 space-y-3 print:hidden">
        <h1 className="font-display text-3xl font-bold">In nhãn tranh</h1>
        <p className="max-w-2xl text-ink-soft">
          {entries.length} nhãn, 4 nhãn một tờ A4 ngang, cắt ra mỗi nhãn cỡ A6 (14,8 × 10,5 cm). Treo tranh với tâm tranh
          cao khoảng 1,45–1,5 m. Dán nhãn ở phía người xem đi tới trước, cách mép khung 5–10 cm, tâm nhãn cao khoảng
          1,35 m, mọi nhãn cùng một độ cao. Số trên nhãn là thứ tự treo: tranh số 1 ở đầu lối đi, khớp với nút
          &ldquo;Tranh tiếp&rdquo; trên điện thoại.
        </p>
        <p className="max-w-2xl text-ink-soft">
          Các tranh trong tour đứng trước, rồi tới các tranh còn lại, tranh lên trước đứng trước: tranh mới duyệt nhận số
          cuối, nhãn đã in giữ nguyên. Khi đổi tour, ẩn, hiện lại hay gỡ tranh, khoá hay mở khoá tài khoản, số của các
          tranh phía sau có thể đổi: in lại nhãn của chúng.
        </p>
        <PrintedOriginNotice />
        <PrintButton />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 print:block">
        {entries.map(({ number, artwork }) => (
          <Label key={artwork.code} number={number} artwork={artwork} />
        ))}
      </div>
    </div>
  );
}

function Label({ number, artwork }: { number: number; artwork: PublicArtwork }) {
  const details = [artwork.mediumName?.vi, artwork.fandom && `Nhân vật từ ${artwork.fandom}`]
    .filter(Boolean)
    .join(" · ");

  return (
    // 148 × 105 mm on paper; on screen the same proportions as a preview.
    <article className="label-sheet-item flex aspect-[148/105] break-inside-avoid flex-col justify-between bg-white p-[6%] text-ink shadow-sm ring-1 ring-ink/10 print:shadow-none print:ring-0">
      <header className="flex items-baseline justify-between gap-4 text-[0.95rem] font-semibold uppercase tracking-wider text-ink-soft print:text-[12pt]">
        <span>{artwork.section.name.vi}</span>
        <span className="tabular-nums">Số {number}</span>
      </header>

      <div className="flex items-end justify-between gap-[5%]">
        <div className="min-w-0 space-y-2">
          <h2 className="font-display text-[1.75rem] font-bold leading-tight print:text-[26pt]">{artwork.title}</h2>
          <p className="text-lg print:text-[18pt]">{artwork.artistName}</p>
          {details && <p className="text-base text-ink-soft print:text-[16pt]">{details}</p>}
        </div>
        <div className="flex w-[32%] shrink-0 flex-col items-center gap-1.5 text-center">
          <LabelQr code={artwork.code} title={artwork.title} className="aspect-square w-full [&_svg]:size-full" />
          <p className="text-[0.7rem] leading-tight text-ink-soft print:text-[9pt]">
            Quét để đọc thêm về bức tranh
          </p>
        </div>
      </div>

      <footer className="truncate text-[0.7rem] text-ink-soft print:text-[7.5pt]">
        <PrintedAddress code={artwork.code} />
      </footer>
    </article>
  );
}
