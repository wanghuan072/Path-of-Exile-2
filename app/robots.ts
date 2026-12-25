import { site } from "./db";
export default function robots() {
  const common = ["/api/", "/admin", "/catalog-render/"];
  const filters = [
    "slot",
    "q",
    "base",
    "stat",
    "type",
    "sort",
    "plan",
    "ilvl",
    "entry",
    "tag",
    "support",
    "skill",
    "check",
    "rarity",
    "level",
    "class",
    "ascendancy",
    "category",
    "group",
    "attribute",
    "defence",
  ];
  const combinations = filters.flatMap((key) => [
    "/database/*?" + key + "=",
    "/database/*?*&" + key + "=",
  ]);
  const disallow = [
    ...common,
    ...combinations,
    "/builds?class=",
    "/builds?ascendancy=",
    "/builds?q=",
    "/builds?*&class=",
    "/builds?*&ascendancy=",
  ];
  return {
    rules: [
      { userAgent: "*", disallow },
      {
        userAgent: ["ClaudeBot", "GPTBot"],
        disallow: [...disallow, "/database/modifiers?"],
      },
    ],
    sitemap: site + "/sitemap.xml",
  };
}
