import { SITE_URL } from "@/lib/site";

// Public pages are the landing, docs, and legal. Everything signed-in,
// the API, and the design-system gallery stay out of the index.
export default function robots() {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/dashboard", "/playbook", "/settings", "/design-system", "/login", "/auth/"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
