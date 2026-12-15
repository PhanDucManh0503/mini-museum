import Link from "next/link";
import { EyeOff } from "lucide-react";
import { T } from "@/components/i18n/t";
import type { UnavailableReason } from "@/lib/artworks/page-status";

/**
 * Shown for links and printed QR codes of works that were taken off display: by src/app/(site)/khong-trung-bay, where
 * src/proxy.ts sends them, and by the work's page itself if its cached data already says so.
 */
export function WorkUnavailable({ reason }: { reason: UnavailableReason }) {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center">
      <EyeOff aria-hidden className="size-10 text-ink-soft" />
      <h1 className="mt-4 font-display text-3xl font-bold">
        <T vi="Tác phẩm này hiện không được trưng bày" en="This work is not on display" />
      </h1>
      <p className="mt-3 text-ink-soft">
        {reason === "removed" ? (
          <T vi="Tác phẩm đã được gỡ khỏi triển lãm." en="It has been taken out of the exhibition." />
        ) : (
          <T
            vi="Tác phẩm đang tạm ẩn và có thể sẽ được trưng bày lại sau."
            en="It is hidden for now and may be shown again later."
          />
        )}{" "}
        <T vi="Mời bạn xem các tác phẩm khác trong triển lãm." en="Have a look at the other works in the exhibition." />
      </p>
      <Link
        href="/gallery"
        className="mt-8 rounded-full bg-accent px-6 py-3 font-semibold text-white transition hover:bg-accent/90"
      >
        <T vi="Về khu triển lãm" en="Back to the exhibition" />
      </Link>
    </div>
  );
}
