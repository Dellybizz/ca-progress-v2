import type { MetadataRoute } from "next";
import { PUBLIC_INDEXABLE_PATHS, PUBLIC_SITE_ORIGIN } from "@/config/public-site";

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_INDEXABLE_PATHS.map(path => ({ url: PUBLIC_SITE_ORIGIN + path }));
}
