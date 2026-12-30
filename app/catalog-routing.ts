// Only bounded public views have a build-time render. Filters share one
// noindex shell, with the visible URL left intact for sharing and history.
export const publicLists = [
  "modifiers",
  "items",
  "unique-items",
  "skill-gems",
  "support-gems",
  "currency",
  "bosses",
];
const keys = [
  "slot",
  "base",
  "q",
  "ilvl",
  "type",
  "stat",
  "sort",
  "plan",
  "page",
];
export function modifierParams(input: URLSearchParams) {
  const out = new URLSearchParams();
  for (const key of keys) {
    const v = input.get(key)?.trim();
    if (!v) continue;
    if (
      key === "page" &&
      (!/^\d+$/.test(v) || !Number.isSafeInteger(Number(v)) || Number(v) < 2)
    )
      continue;
    if (
      key === "ilvl" &&
      (!/^\d+$/.test(v) || Number(v) < 1 || Number(v) > 100)
    )
      continue;
    if (key === "sort" && !["level", "name"].includes(v)) continue;
    if (key === "type" && !["prefix", "suffix"].includes(v)) continue;
    if (key === "plan") {
      if (!out.has("base")) continue;
      const ids = [...new Set(v.split(",").filter(Boolean))].slice(0, 6);
      if (ids.length) out.set(key, ids.join(","));
      continue;
    }
    out.set(key, key === "page" || key === "ilvl" ? String(Number(v)) : v);
  }
  return out;
}
// A shared filter is browser state. Only plain pagination needs another document.
export function modifierLocation(input: URLSearchParams, hash: string) {
  const params = modifierParams(input);
  if (!params.size || (params.size === 1 && params.has("page")))
    return (params.size ? "?" + params : "") + hash;
  return (hash === "#affixes" ? "#affixes?" : "#filters?") + params;
}

export function readModifierLocation(search: string, hash: string) {
  const fragment = /^#(?:filters|affixes)[?](.+)$/.exec(hash);
  return modifierParams(new URLSearchParams(fragment?.[1] ?? search));
}

export function pageMetadataParams(p: Record<string, string>) {
  const keys = Object.keys(p).filter((k) => !isTrackingKey(k));
  const page =
    keys.length === 1 &&
    keys[0] === "page" &&
    /^[1-9]\d*$/.test(p.page) &&
    Number.isSafeInteger(+p.page)
      ? +p.page
      : 1;
  return { page, index: keys.length === 0 || page > 1 };
}
export function publicView(path: string, input: URLSearchParams) {
  const kind = path.split("/")[2];
  if (path !== "/database/" + kind || !publicLists.includes(kind)) return;
  if (!input.size) return { kind, part: "1" };
  if (kind !== "modifiers" || input.has("entry")) return;
  const params = modifierParams(input);
  if (params.toString() !== input.toString())
    return { redirect: params.toString() };
  return {
    kind,
    part:
      params.size === 1 && params.has("page") ? params.get("page")! : "filters",
  };
}

// Tracking tags stay on the browser URL, never in filter state or canonical URLs.
export function isTrackingKey(key: string) {
  return /^(?:utm_[a-z0-9_]+|gclid|dclid|msclkid|fbclid|gbraid|wbraid|mc_cid|mc_eid)$/i.test(
    key,
  );
}
