import { site } from "./db";
export default function robots() {
  return {
    rules: { userAgent: "*", disallow: ["/api/", "/admin"] },
    sitemap: site + "/sitemap.xml",
  };
}
