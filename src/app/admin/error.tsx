"use client";

import { PageError } from "@/components/page-error";

/** An admin page that failed (P1.15), beside the admin menu. */
export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  return <PageError error={error} retry={retry} home="/admin" />;
}
