"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import type { Gallery3DEntry } from "@/components/gallery-3d/gallery-3d";

// three.js only loads on this page and only in the browser, so other pages stay light.
const Gallery3D = dynamic(() => import("@/components/gallery-3d/gallery-3d"), {
  ssr: false,
  loading: () => <Message text="Đang mở cửa phòng tranh…" />,
});

const noopSubscribe = () => () => {};

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

export function Gallery3DLoader({ entries }: { entries: Gallery3DEntry[] }) {
  // null on the server and during hydration, then the real answer in the browser.
  const webgl = useSyncExternalStore<boolean | null>(noopSubscribe, hasWebGL, () => null);

  if (webgl === null) return <Message text="Đang mở cửa phòng tranh…" />;
  if (!webgl) {
    return (
      <Message text="Thiết bị hoặc trình duyệt này chưa hỗ trợ xem 3D.">
        <Link href="/gallery" className="mt-4 rounded-full bg-accent px-5 py-2.5 font-semibold text-white">
          Xem tranh dạng danh sách
        </Link>
      </Message>
    );
  }
  return <Gallery3D entries={entries} />;
}

function Message({ text, children }: { text: string; children?: React.ReactNode }) {
  return (
    <div className="flex h-full flex-col items-center justify-center bg-wall px-6 text-center">
      <p className="font-display text-lg font-semibold">{text}</p>
      {children}
    </div>
  );
}
