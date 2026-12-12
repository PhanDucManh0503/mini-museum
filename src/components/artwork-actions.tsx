"use client";

import Link from "next/link";
import { useState } from "react";
import { Box, Check, Share2 } from "lucide-react";
import { T } from "@/components/i18n/t";
import { artworkPath } from "@/lib/site";

const BUTTON =
  "inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-white/70 px-3.5 py-2 text-sm font-semibold transition hover:bg-white";

/** Under the label on the artwork page: see the work in the 3D gallery, and share it. */
export function ArtworkActions({ code, title }: { code: string; title: string }) {
  const [copied, setCopied] = useState(false);

  // The phone's own share sheet (Zalo, Messenger…) when there is one; otherwise copy the link.
  const share = async () => {
    const url = `${window.location.origin}${artworkPath(code)}`;
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
      } catch {
        // Closed the share sheet: nothing to do.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <>
      <Link href={`/gallery/3d?tranh=${code}`} className={BUTTON}>
        <Box aria-hidden className="size-4 text-accent" /> <T vi="Xem trong phòng 3D" en="See in the 3D gallery" />
      </Link>
      <button type="button" onClick={share} className={BUTTON}>
        {copied ? <Check aria-hidden className="size-4" /> : <Share2 aria-hidden className="size-4" />}
        {copied ? <T vi="Đã sao chép liên kết" en="Link copied" /> : <T vi="Chia sẻ" en="Share" />}
      </button>
    </>
  );
}
