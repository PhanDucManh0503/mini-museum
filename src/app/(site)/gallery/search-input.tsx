"use client";

import { useT } from "@/components/i18n/use-lang";

/** The gallery's search box: a client component only so its placeholder follows the interface language. */
export function SearchInput({ defaultValue }: { defaultValue?: string }) {
  const t = useT();
  return (
    <input
      id="q"
      name="q"
      type="search"
      defaultValue={defaultValue}
      placeholder={t("Tên tranh, nhân vật, người vẽ…", "Title, character, artist…")}
      className="w-full rounded-full border border-ink/15 bg-white px-4 py-2 text-[16px] placeholder:text-ink-soft/70 sm:text-sm"
    />
  );
}
