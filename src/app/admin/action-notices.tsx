"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

/** What an admin just did to one work: shown above the list the work has left. */
export type ActionNotice = { key: string; title: string; message: string; href?: string; linkText?: string };

const NOTICES_KEPT = 5;
const AddNotice = createContext<(notice: ActionNotice) => void>(() => {});

/**
 * Confirmations that outlive the card they came from. Deciding on a work in the review queue takes it off the queue
 * (the action calls refresh()), which unmounts the card and any message inside it; this sits outside the list and
 * keeps the last few, newest first, in a live region that screen readers announce.
 */
export function ActionNotices({ children }: { children: ReactNode }) {
  const [notices, setNotices] = useState<ActionNotice[]>([]);
  const add = useCallback(
    (notice: ActionNotice) =>
      setNotices((kept) => [notice, ...kept.filter((n) => n.key !== notice.key)].slice(0, NOTICES_KEPT)),
    [],
  );

  return (
    <AddNotice value={add}>
      {/* Rendered from the start, so a notice added later is announced. */}
      <div role="status">
        {notices.length > 0 && (
          <ul className="mb-4 space-y-2">
            {notices.map((n) => (
              <li key={n.key} className="rounded-lg bg-wall-deep px-4 py-3 text-sm">
                <span className="font-semibold">{n.title}</span>: {n.message}{" "}
                {n.href && (
                  <Link href={n.href} className="font-semibold text-accent underline underline-offset-2">
                    {n.linkText}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      {children}
    </AddNotice>
  );
}

/** For a form inside ActionNotices: shows a confirmation that stays after the form itself is gone. */
export function useActionNotice(): (notice: ActionNotice) => void {
  return useContext(AddNotice);
}
