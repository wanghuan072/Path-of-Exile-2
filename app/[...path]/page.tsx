import { metadataFor, pageLabels } from "../../seo/tdk";
import { isTrackingKey, pageMetadataParams } from "../catalog-routing";
import { additions } from "../directory";
import { library } from "../library-data";
import { catalogPageSize } from "../catalog-links";
import { catalogList, publicHref } from "../catalog-links";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { db, names, route } from "../db";
import { Site } from "../Site";
import { libraryTitle } from "../library-data";
import { legacyAtlasTarget } from "../endgame-data";
export const instant = false;
type Input = PageProps<"/[...path]">;
async function read({ params, searchParams }: Input) {
  const { path } = await params,
    url = "/" + path.join("/"),
    e = db().byPath.get(url),
    title = additions[url] || libraryTitle(url);
  if (e?.kind === "passives") permanentRedirect("/skill-tree?node=" + e.node);
  const atlas = legacyAtlasTarget(url);
  if (atlas) permanentRedirect(atlas);
  if (!e && !title && !Object.keys(names).some((k) => route(k) === url))
    notFound();
  if (catalogList(url)) redirect(publicHref(url, e?.name || title));
  const p = Object.fromEntries(
    Object.entries(await searchParams).filter(([k]) => !isTrackingKey(k)).map(([k, v]) => [
      k,
      Array.isArray(v) ? v.join(",") : v || "",
    ]),
  );
  if (p.entry && catalogList(url + "/" + p.entry) === url) {
    const original = url + "/" + p.entry;
    const label = db().byPath.get(original)?.name || libraryTitle(original);
    if (!label) notFound();
    p.q = label;
    delete p.entry;
  }

  if (url === "/database/bosses" && p.view === "campaign") {
    delete p.view;
    const rest = new URLSearchParams(p).toString();
    permanentRedirect("/database/bosses/campaign" + (rest ? "?" + rest : ""));
  }
  if (
    url === "/database/items" &&
    !p.q &&
    p.rarity !== "Base" &&
    (p.rarity === "Unique" ||
      (p.slot &&
        !db()
          .list("items")
          .some((x) => x.type === p.slot && x.props.Rarity === "Base") &&
        db()
          .list("items")
          .some((x) => x.type === p.slot && x.props.Rarity === "Unique")))
  ) {
    delete p.rarity;
    const rest = new URLSearchParams(p).toString();
    redirect("/database/unique-items" + (rest ? "?" + rest : ""));
  }
  if ("page" in p && Object.keys(p).length === 1) {
    if (!Object.hasOwn(pageLabels, url)) redirect(url);
    const kind = path.at(-1)!;
    const total =
      url === "/builds"
        ? library().guides.length
        : url === "/database/unique-items" || url === "/database/items"
          ? db()
              .list("items")
              .filter(
                (x) =>
                  x.props.Rarity ===
                  (url === "/database/items" ? "Base" : "Unique"),
              ).length
          : db().list(kind).length;
    const last = Math.max(
      1,
      Math.ceil(total / (url === "/builds" ? 12 : catalogPageSize)),
    );
    if (!/^[1-9]\d*$/.test(p.page) || +p.page < 2 || +p.page > last)
      redirect(url + (+p.page > last && last > 1 ? "?page=" + last : ""));
  }
  return { path, url, e, p, title };
}
export async function generateMetadata(input: Input) {
  const { url, p } = await read(input);
  const { page, index } = pageMetadataParams(p);
  return metadataFor(url, page, index);
}
export default async function Page(input: Input) {
  const { path, p } = await read(input);
  return <Site path={path} p={p} />;
}
