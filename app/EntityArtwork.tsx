import { cache } from "react";
import fs from "node:fs";
import { db } from "./db";
import { matchesArtwork } from "./local-artwork";
import s from "./entity-artwork.module.css";

type Artwork = {
  src: string;
  width: number;
  height: number;
  name: string;
  source: string;
  credit: string;
};

type GameArtwork = Artwork & { kind: string };
const staticArtwork = cache(() => {
  const assets = JSON.parse(
    fs.readFileSync("data/artwork/entities.json", "utf8"),
  ) as Record<string, GameArtwork>;
  const { byId } = db();
  return new Map(
    Object.entries(assets).filter(
      ([id, asset]) =>
        /^\/images\/game\/[a-f0-9]{64}\.webp$/.test(asset.src) &&
        matchesArtwork(id, asset, byId.get(id)),
    ),
  );
});

const approvedArtwork = cache(() => {
  try {
    const { id } = db();
    const file = "data/releases/" + id + "/approved-artwork.json";
    if (!fs.existsSync(file)) return new Map<string, Artwork>();
    const approved = JSON.parse(fs.readFileSync(file, "utf8")) as Record<
      string,
      Artwork
    >;
    return new Map(
      Object.entries(approved).filter(([, asset]) =>
        /^\/images\/game\/[a-f0-9]{64}\.(png|webp|jpe?g)$/.test(asset.src),
      ),
    );
  } catch {
    return new Map<string, Artwork>();
  }
});

export function entityImage(id: string) {
  return approvedArtwork().get(id) ?? staticArtwork().get(id);
}

// Route handlers run outside the React render cache. Load each index once per request.
export function artworkLookup() {
  const approved = approvedArtwork();
  const assets = staticArtwork();
  return (id:string) => approved.get(id) ?? assets.get(id);
}

export function EntityArtwork({
  id,
  detail = false,
  viewable = false,
}: {
  id: string;
  detail?: boolean;
  viewable?: boolean;
}) {
  const asset = entityImage(id);
  if (asset)
    return (
      <ArtworkImage asset={asset} id={id} detail={detail} viewable={viewable} />
    );
  return null;
}

function ArtworkImage({
  asset,
  id,
  detail,
  viewable,
}: {
  asset: Artwork;
  id: string;
  detail: boolean;
  viewable: boolean;
}) {
  const img = (
    // Content-addressed files already change URL when their bytes change.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      loading="lazy"
      decoding="async"
      alt={asset.name}
      className={detail ? s.full : s.thumb}
      src={asset.src}
      width={asset.width}
      height={asset.height}
      data-entity-art={id}
    />
  );
  const view = viewable ? (
    <a href={asset.src} aria-label={"View artwork for " + asset.name}>
      {img}
    </a>
  ) : (
    img
  );
  return detail ? (
    <figure className={s.figure}>
      {view}
      <figcaption>{asset.credit}</figcaption>
    </figure>
  ) : (
    view
  );
}

export function ArtworkLabel({
  id,
  children,
  viewable = false,
}: {
  id?: string;
  children: React.ReactNode;
  viewable?: boolean;
}) {
  return (
    <span className={s.withArtwork}>
      {id && <EntityArtwork id={id} viewable={viewable} />}
      <span>{children}</span>
    </span>
  );
}

const scenery: Record<string, string> = {
  "/tools": "forge",
  "/tools/item-analyzer": "items",
  "/market": "currency",
  "/tools/anoint-calculator": "passives",

  "/": "world",
  "/builds": "forest",
  "/classes": "classes",
  "/database": "database",
  "/database/items": "forge",
  "/database/currency": "The Titan Grotto",
  "/database/skill-gems": "The Grelwood",
  "/database/support-gems": "Trial of the Sekhemas",
  "/database/modifiers": "Mawdun Quarry",
  "/database/bosses": "bosses",
  "/guides": "The Lost City",
  "/campaign": "The Manor Ramparts",
  "/campaign/rewards": "Freythorn",
  "/season": "Dreadnought",
  "/endgame": "The Drowned City",
  "/updates": "Noble Terraces",
  "/pricing": "Estate of the High Templar",
  "/legal/terms-of-service": "The Venom Crypts",
  "/refunds": "The Matlan Waterways",
  "/legal/privacy-policy": "Buried Shrines",
  "/legal/contact-us": "The Ardura Caravan",
  "/legal/about-us": "hero",
  "/skill-tree": "The Temple of Chaos",
  items: "items",
  currency: "currency",
  classes: "builds",
  builds: "ranger-wide",
  passives: "passives",
  guides: "Hunting Grounds",
  bosses: "Volcanic Warrens",
  modifiers: "The Halani Gates",
  "skill-gems": "skill-gems",
  "support-gems": "support-gems",
  updates: "Plaza of Patrons",
};
function AreaScene({ name }: { name: string }) {
  const asset = [...staticArtwork().values()].find(
    (x) => x.kind === "campaign-areas" && x.name === name,
  );
  if (!asset) return null;
  return (
    <div
      className={s.landscape}
      style={{ backgroundImage: "url(" + asset.src + ")" }}
    />
  );
}
export function Scene({ path, kind }: { path: string; kind?: string }) {
  const name =
    scenery[path] ??
    scenery[kind ?? ""] ??
    (path.startsWith("/campaign/")
      ? [
          "The Grim Tangle",
          "Keth",
          "Jungle Ruins",
          "Whakapanu Island",
          "Gardens of Cecilia",
          "Oriana's Dream",
        ][Number(path.at(-1)) - 1]
      : path.includes("/loot/")
        ? "Volcanic Warrens"
        : path.includes("/patch/")
          ? "Plaza of Patrons"
          : "builds") ??
    "eclipse";
  const local = /[ A-Z]/.test(name);
  const fallback = local
    ? path.startsWith("/database")
      ? "forge"
      : path.startsWith("/campaign")
        ? "forest"
        : "eclipse"
    : name;
  return (
    <div
      aria-hidden
      className={s.scene}
      data-scene={fallback}
      style={{ backgroundImage: "url(/images/" + fallback + ".webp)" }}
    >
      {local && <AreaScene name={name} />}
    </div>
  );
}
