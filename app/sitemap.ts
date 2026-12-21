import type { MetadataRoute } from "next";
import dates from "../seo/lastmod.json";
import { origin } from "../seo/tdk";
export default function sitemap(): MetadataRoute.Sitemap {
  return Object.entries(dates).map(([path, { date }]) => ({
    url: origin + path,
    lastModified: date,
  }));
}
