import { SITE_URL } from "@/lib/site";

// Only the public, indexable pages. Run pages are shareable by link,
// not listed here: a run id in a sitemap helps nobody.
export default function sitemap() {
  return ["/", "/docs", "/terms", "/privacy"].map((path) => ({
    url: `${SITE_URL}${path === "/" ? "" : path}`,
  }));
}
