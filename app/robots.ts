import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { PUBLIC_SITE_HOST, PUBLIC_SITE_ORIGIN } from "@/config/public-site";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const host = (await headers()).get("host")?.toLowerCase();
  if (host !== PUBLIC_SITE_HOST) return { rules: [{ userAgent: "*", disallow: "/" }] };
  // Public landing page is crawlable. Account/workspace HTML inherits noindex;
  // avoid crawling sensitive APIs, private/admin routes and embedded renderers.
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/admin/", "/auth/", "/account/", "/viewers/", "/notes-2/"] }],
    sitemap: PUBLIC_SITE_ORIGIN + "/sitemap.xml",
  };
}
