import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WorkUnavailable } from "@/components/work-unavailable";
import { isUnavailableReason, UNAVAILABLE_REASONS } from "@/lib/artworks/page-status";

/**
 * The notice for a hidden or removed work. src/proxy.ts shows it at the work's own link (/artworks/<code>, the URL
 * stays) once the database says the work is off display; asked for directly, the proxy answers 404. It reads no data,
 * so a cache can never keep a hidden work's page here (src/lib/artworks/page-status.ts).
 */
export function generateStaticParams() {
  return UNAVAILABLE_REASONS.map((reason) => ({ reason }));
}

export const metadata: Metadata = { title: "Tác phẩm không còn trưng bày", robots: { index: false } };

export default async function UnavailablePage({ params }: PageProps<"/khong-trung-bay/[reason]">) {
  const { reason } = await params;
  if (!isUnavailableReason(reason)) notFound();
  return <WorkUnavailable reason={reason} />;
}
