"use client";

import { Printer } from "lucide-react";

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex items-center gap-2 rounded-full bg-accent px-5 py-2.5 font-semibold text-white transition hover:bg-accent/90"
    >
      <Printer aria-hidden className="size-4" /> In nhãn
    </button>
  );
}
