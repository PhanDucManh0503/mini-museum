"use client";

import QRCode from "qrcode";
import { useEffect, useState, useSyncExternalStore } from "react";
import { artworkPath } from "@/lib/site";

const noopSubscribe = () => () => {};

/**
 * The address printed in QR codes: the official one when NEXT_PUBLIC_SITE_URL is set, otherwise the one this
 * page was opened on. null during the server render.
 */
export function usePrintedOrigin(): { origin: string | null; official: boolean } {
  const official = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "");
  const origin = useSyncExternalStore(
    noopSubscribe,
    () => official || window.location.origin,
    () => official || null,
  );
  return { origin, official: Boolean(official) };
}

/** A work's QR code as inline SVG, drawn in the browser so a whole sheet of labels needs no extra requests. */
export function LabelQr({ code, title, className }: { code: string; title: string; className?: string }) {
  const { origin } = usePrintedOrigin();
  const [svg, setSvg] = useState<string | null>(null);

  useEffect(() => {
    if (!origin) return;
    let live = true;
    QRCode.toString(`${origin}${artworkPath(code)}`, { type: "svg", margin: 0, errorCorrectionLevel: "M" }).then(
      (s) => live && setSvg(s),
      () => live && setSvg(null),
    );
    return () => {
      live = false;
    };
  }, [origin, code]);

  return (
    <div
      role="img"
      aria-label={`Mã QR mở trang tác phẩm ${title}`}
      className={className}
      // Generated locally by the qrcode library from our own URL: no user input reaches the markup.
      dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
    />
  );
}

/** The site address as printed under the code, for visitors who type it instead of scanning. */
export function PrintedAddress({ code }: { code: string }) {
  const { origin } = usePrintedOrigin();
  if (!origin) return null;
  return <>{`${origin.replace(/^https?:\/\//, "")}${artworkPath(code)}`}</>;
}

/** Screen-only notice when codes would point at a temporary address (localhost or a preview domain). */
export function PrintedOriginNotice() {
  const { origin, official } = usePrintedOrigin();
  if (!origin) return null;
  return official ? (
    <p className="text-sm text-ink-soft">
      Mã QR trỏ về <strong className="text-ink">{origin}</strong>.
    </p>
  ) : (
    <p className="rounded-xl border border-accent/30 bg-accent-soft/60 p-3 text-sm">
      Mã QR đang trỏ về <strong>{origin}</strong>, địa chỉ của trang bạn đang mở. Hãy chốt tên miền chính thức và đặt
      biến <code>NEXT_PUBLIC_SITE_URL</code> trước khi in, vì đổi địa chỉ sau khi in thì mã đã dán sẽ hỏng.
    </p>
  );
}
