"use client";

import { useState } from "react";

/**
 * Plays a student's recording on the review desk (3D.7). Its private link works for 10 minutes only, and the file is
 * fetched when the admin presses play: when that comes too late, says why nothing plays. A fresh link (the page's
 * data reloaded) starts over.
 */
export function VoicePlayer({ src }: { src: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <>
      <audio controls preload="none" src={src} onError={() => setFailed(src)} className="mt-1 w-full">
        Trình duyệt không phát được âm thanh.
      </audio>
      {failed === src && (
        <p role="alert" className="mt-1 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          Chưa phát được bản thu: link nghe chỉ dùng được 10 phút. Tải lại trang để nghe.
        </p>
      )}
    </>
  );
}
