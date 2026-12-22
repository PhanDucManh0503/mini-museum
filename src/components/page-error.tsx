"use client";

import { useEffect } from "react";
import Link from "next/link";
import { T } from "@/components/i18n/t";
import { restoreLang } from "@/components/i18n/use-lang";

/**
 * What a page shows when it could not be made (P1.15), usually because the database did not answer: inside the frame
 * of the area it belongs to, so the menu still works. `retry` asks the server for the page again.
 */
export function PageError({ error, retry, home }: { error: unknown; retry: () => void; home: "/" | "/admin" }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  // A page that failed from the start is made again in the browser, where the root layout's language script does not run.
  useEffect(restoreLang, []);
  // Matches the full error in the server's log; the message itself never reaches the browser.
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null;

  return (
    <div role="alert" className="mx-auto flex max-w-xl flex-col items-center px-4 py-16 text-center sm:py-24">
      <h1 className="font-display text-2xl font-bold sm:text-3xl">
        <T vi="Trang này đang gặp trục trặc" en="Something went wrong on this page" />
      </h1>
      <p className="mt-3 text-ink-soft">
        <T
          vi="Lỗi ở phía Mini Museum, không phải do bạn. Bạn chờ một chút rồi thử lại nhé."
          en="The problem is on our side, not yours. Please wait a moment and try again."
        />
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={() => retry()}
          className="rounded-full bg-accent px-6 py-3 font-semibold text-white transition hover:bg-accent/90"
        >
          <T vi="Thử lại" en="Try again" />
        </button>
        <Link
          href={home}
          className="rounded-full border border-ink/15 px-6 py-3 font-semibold transition hover:bg-wall-deep"
        >
          {home === "/" ? <T vi="Về trang chủ" en="Home page" /> : <T vi="Về Tổng quan" en="Overview" />}
        </Link>
      </div>
      {digest && (
        <p className="mt-6 text-sm text-ink-soft">
          <T vi="Mã lỗi:" en="Error code:" /> {digest}
        </p>
      )}
    </div>
  );
}
