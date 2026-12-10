"use client";

import { useState } from "react";
import { Check, Download, Link2 } from "lucide-react";
import { artworkPath } from "@/lib/site";

/** The work's QR code with buttons to download it for printing and to copy the link. */
export function QrPanel({ code, title }: { code: string; title: string }) {
  const [copied, setCopied] = useState(false);
  const qrBase = `/api/artworks/${code}/qr`;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${artworkPath(code)}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    // Laid out by the panel's own width: it sits in a narrow column on tablets and full width on phones.
    <div className="@container rounded-2xl border border-ink/10 bg-white/70 p-4">
      <div className="flex flex-col items-center gap-4 text-center @sm:flex-row @sm:text-left">
        {/* eslint-disable-next-line @next/next/no-img-element -- generated SVG from our own API */}
        <img
          src={`${qrBase}?format=svg`}
          alt={`Mã QR của tác phẩm ${title}`}
          width={112}
          height={112}
          className="size-28 shrink-0"
        />
        <div className="min-w-0 space-y-2 text-sm">
          <p className="text-ink-soft">Quét mã để mở tác phẩm này trên điện thoại.</p>
          <div className="flex flex-wrap justify-center gap-2 @sm:justify-start">
            <a
              href={`${qrBase}?format=png&download=1`}
              download
              className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-white px-3 py-1.5 font-medium hover:bg-wall-deep"
            >
              <Download aria-hidden className="size-4" /> Tải mã QR
            </a>
            <button
              type="button"
              onClick={copyLink}
              className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-white px-3 py-1.5 font-medium hover:bg-wall-deep"
            >
              {copied ? <Check aria-hidden className="size-4" /> : <Link2 aria-hidden className="size-4" />}
              {copied ? "Đã sao chép" : "Sao chép liên kết"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
