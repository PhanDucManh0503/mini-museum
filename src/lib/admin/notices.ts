/**
 * Confirmations of admin actions whose card may leave the list on refresh (src/app/admin/action-notices.tsx): the
 * review queue, open reports, a tab of accounts. A card shows its own confirmation while it is on the page; once it
 * has left, the confirmation shows above the list instead.
 */

/** What an admin just did to one item; `key` is the item's id, the same one its card registers. */
export type ActionNotice = { key: string; title: string; message: string; href?: string; linkText?: string };

export const NOTICES_KEPT = 5;

/** The newest first, one per item (a second action on it replaces the first), at most NOTICES_KEPT. */
export function addNotice(kept: ActionNotice[], notice: ActionNotice): ActionNotice[] {
  return [notice, ...kept.filter((n) => n.key !== notice.key)].slice(0, NOTICES_KEPT);
}

/** Those whose card has left the page: a card still there shows its own, so nothing is said twice. */
export function noticesToShow(kept: ActionNotice[], onPage: ReadonlySet<string>): ActionNotice[] {
  return kept.filter((n) => !onPage.has(n.key));
}

/** Counts each key's cards on the page: one item may have more than one form for a moment while the list re-renders. */
export function countCard(onPage: ReadonlyMap<string, number>, key: string, change: 1 | -1): Map<string, number> {
  const next = new Map(onPage);
  const count = (next.get(key) ?? 0) + change;
  if (count > 0) next.set(key, count);
  else next.delete(key);
  return next;
}
