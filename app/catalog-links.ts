import { buildRedirects } from "../seo/build-paths.js";
export const catalogPageSize = 48;
const listOnly =
  /^(\/database\/(?:items|skill-gems|support-gems|currency|bosses|modifiers))\/([^?#]+)/;

export function catalogList(path: string) {
  if (/^\/database\/bosses\/(campaign|endgame)$/.test(path)) return;
  return listOnly.exec(path)?.[1];
}

export function publicHref(href: string, name?: string) {
  if (Object.hasOwn(buildRedirects, href))
    return buildRedirects[href as keyof typeof buildRedirects];
  const match = listOnly.exec(href);
  if (!match || !catalogList(href)) return href;
  const [, list, key] = match;
  const params = new URLSearchParams(name ? { q: name } : { entry: key });
  if (list === "/database/bosses" && !key.startsWith("loot/"))
    params.set("view", "campaign");
  return list + "?" + params;
}
