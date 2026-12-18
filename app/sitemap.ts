import type { MetadataRoute } from "next";
import { sitemapEntries } from "@/lib/site/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return sitemapEntries(new Date());
}
