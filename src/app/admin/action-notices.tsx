"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { addNotice, countCard, noticesToShow, type ActionNotice } from "@/lib/admin/notices";

type Notices = { add: (notice: ActionNotice) => void; count: (key: string, change: 1 | -1) => void };
const NoticesContext = createContext<Notices>({ add: () => {}, count: () => {} });

/**
 * Confirmations that outlive the card they came from. An admin action often takes its item off the list (a decided
 * work leaves the review queue, closed reports leave /admin/reports, a confirmed account leaves "Chờ xác nhận"): the
 * action calls refresh(), which unmounts the card and any message inside it. Each card registers its key while it is
 * on the page; a confirmation whose card has gone shows here, above the list, in a live region that screen readers
 * announce. Rules in src/lib/admin/notices.ts.
 */
export function ActionNotices({ children }: { children: ReactNode }) {
  const [kept, setKept] = useState<ActionNotice[]>([]);
  const [onPage, setOnPage] = useState<ReadonlyMap<string, number>>(new Map());
  const add = useCallback((notice: ActionNotice) => setKept((list) => addNotice(list, notice)), []);
  const count = useCallback((key: string, change: 1 | -1) => setOnPage((map) => countCard(map, key, change)), []);
  const value = useMemo(() => ({ add, count }), [add, count]);
  const shown = noticesToShow(kept, new Set(onPage.keys()));

  return (
    <NoticesContext value={value}>
      {/* Rendered from the start, so a notice added later is announced. */}
      <div role="status">
        {shown.length > 0 && (
          <ul className="mb-4 space-y-2">
            {shown.map((n) => (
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
    </NoticesContext>
  );
}

/**
 * For the form on one item's card, inside ActionNotices: registers the card while it is on the page and returns the
 * function that records a confirmation. Call it straight from the action, not from an effect: the card may be gone
 * before it renders again.
 */
export function useActionNotice(key: string): (notice: Omit<ActionNotice, "key">) => void {
  const { add, count } = useContext(NoticesContext);
  useEffect(() => {
    count(key, 1);
    return () => count(key, -1);
  }, [key, count]);
  return useCallback((notice) => add({ ...notice, key }), [add, key]);
}
