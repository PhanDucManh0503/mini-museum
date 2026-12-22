import { PageNotFound } from "@/components/page-not-found";

/** A page of the site that calls notFound() itself: the site's layout is already around it (src/app/not-found.tsx). */
export default function SiteNotFound() {
  return <PageNotFound />;
}
