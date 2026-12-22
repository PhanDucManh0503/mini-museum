"use client";

import { PageError } from "@/components/page-error";

/** A public or student page that failed (P1.15), under the site's header. */
export default function SiteError({ error, retry }: { error: unknown; retry: () => void }) {
  return <PageError error={error} retry={retry} home="/" />;
}
