import { getSessionCookie } from "better-auth/cookies";
import { isTrackingKey, publicView } from "./app/catalog-routing";
import { redirects } from "./seo/tdk";
import { additions } from "./app/directory";
let passives: Map<string, number> | undefined;
import { fieldGuides } from "./app/field-guides";
import { catalogList, publicHref } from "./app/catalog-links";
import fs from "node:fs";
import { NextResponse, type NextRequest } from "next/server";
import { legacyAtlasTarget } from "./app/endgame-data";
let current = "",
  routes = new Set<string>();
// Validate before the streaming shell commits HTTP 200.
export function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname.replace(/\/$/, "");
  if (path === "/ads.txt") return NextResponse.next();
  // Empty GET controls must not turn an unfiltered list into a noindex URL.
  if (
    (req.method === "GET" || req.method === "HEAD") &&
    /^\/(database(?:\/|$)|builds$|campaign(?:\/|$))/.test(path)
  ) {
    const target = req.nextUrl.clone();
    for (const [key, value] of req.nextUrl.searchParams) {
      if (
        !value.trim() &&
        /^(q|act|reward|group|class|ascendancy|stage|slot|rarity|category|tag|type|sort|level|ilvl|base|stat)$/.test(
          key,
        )
      )
        target.searchParams.delete(key, value);
    }
    if (target.search !== req.nextUrl.search)
      return NextResponse.redirect(target, 307);
  }
  if (
    path === "/database" &&
    req.nextUrl.searchParams.has("page") &&
    !req.nextUrl.searchParams.get("q")?.trim()
  ) {
    const target = req.nextUrl.clone();
    target.searchParams.delete("page");
    target.searchParams.delete("q");
    target.hash = "database-search";
    return NextResponse.redirect(target, 308);
  }
  if (Object.hasOwn(redirects, path)) {
    const target = new URL(redirects[path as keyof typeof redirects], req.url);
    if (path.startsWith("/builds/")) target.search = req.nextUrl.search;
    return NextResponse.redirect(target, 308);
  }
  if (path.startsWith("/updates/")) {
    const version = path
      .match(/^\/updates\/patch[/-](\d+[.-]\d+[.-]\d+[a-z]?)$/)?.[1]
      .replaceAll("-", ".");
    return NextResponse.redirect(
      new URL("/updates" + (version ? "#v-" + version : ""), req.url),
      308,
    );
  }
  if (
    path === "/database/bosses" &&
    req.nextUrl.searchParams.get("view") === "campaign"
  ) {
    const target = req.nextUrl.clone();
    target.pathname += "/campaign";
    target.searchParams.delete("view");
    return NextResponse.redirect(target, 308);
  }
  if (fieldGuides.some((g) => path === "/guides/" + g.slug)) return;
  const atlas = legacyAtlasTarget(path);
  if (atlas)
    return NextResponse.redirect(
      new URL("/database/bosses/endgame", req.url),
      307,
    );
  if (path.startsWith("/catalog-render/"))
    return new Response(null, {
      status: 404,
      headers: { "X-Robots-Tag": "noindex" },
    });
  const input = new URLSearchParams(req.nextUrl.searchParams);
  input.delete("_rsc");
  const tracking = new URLSearchParams();
  for (const [key, value] of req.nextUrl.searchParams) {
    if (isTrackingKey(key)) {
      tracking.append(key, value);
      input.delete(key);
    }
  }
  const view = publicView(path, input);
  if (view) {
    const target = req.nextUrl.clone();
    if (view.redirect !== undefined) {
      target.search = view.redirect;
      for (const [key, value] of tracking)
        target.searchParams.append(key, value);
      return NextResponse.redirect(target, 307);
    }
    // Never serve a shared account header to a signed-in player.
    if (getSessionCookie(req.headers)) return;
    target.pathname = "/catalog-render/" + view.kind + "/" + view.part;
    target.search = "";
    return NextResponse.rewrite(target);
  }
  if (Object.hasOwn(additions, path)) return;
  if (catalogList(path))
    return NextResponse.redirect(new URL(publicHref(path), req.url), 307);
  if (
    !path ||
    /^\/(?:agent|account|admin(?:\/(?:ai-usage|budget|users|members|quality|service))?|pricing|refunds|builds|guides|updates|classes|skill-tree|campaign|database(?:\/(?:items|skill-gems|support-gems|modifiers|bosses|currency))?)$/.test(
      path,
    ) ||
    /^\/(?:campaign\/(?:act-[1-6]|rewards)|builds\/guides\/[a-z0-9-]+|database\/(?:bosses\/loot|currency\/materials)\/[a-z0-9-]+)$/.test(
      path,
    )
  )
    return;
  const root = process.cwd() + "/data/";
  const { id } = JSON.parse(fs.readFileSync(root + "active.json", "utf8"));
  if (current !== id) {
    const dir = root + "releases/" + id + "/";
    routes = new Set(
      fs.existsSync(dir + "routes.json")
        ? JSON.parse(fs.readFileSync(dir + "routes.json", "utf8"))
        : JSON.parse(fs.readFileSync(dir + "catalog.json", "utf8")).entries.map(
            (e: { href: string }) => e.href,
          ),
    );
    passives = undefined;
    current = id;
  }
  if (path.startsWith("/skill-tree/passives/")) {
    passives ??= new Map(
      JSON.parse(
        fs.readFileSync(root + "releases/" + id + "/catalog.json", "utf8"),
      )
        .entries.filter((e: { kind: string }) => e.kind === "passives")
        .map((e: { href: string; node: number }) => [e.href, e.node]),
    );
    const node = passives.get(path);
    if (node != null)
      return NextResponse.redirect(
        new URL("/skill-tree?node=" + node, req.url),
        308,
      );
  }
  if (path.startsWith("/guides/") && routes.has(path))
    return NextResponse.redirect(new URL("/guides", req.url), 308);
  if (!routes.has(path))
    return new Response(
      '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Entry not found | Path of Exile 2</title><body style="background:#101315;color:#f4ead5;padding:10%"><h1>Entry not found</h1><a style="color:#e2c58a" href="/database">Search the database ↗</a></body></html>',
      {
        status: 404,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "X-Robots-Tag": "noindex",
        },
      },
    );
}
export const config = {
  matcher:
    "/((?!api/|_next/|images/|ocr/|tree-data/|favicon.ico|apple-icon.png|sitemap.xml|robots.txt).*)",
};
