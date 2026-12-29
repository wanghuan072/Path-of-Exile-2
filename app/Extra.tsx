import { cache } from "react";
import { EstimateAge } from "./EstimateAge";
import { GearStats } from "./GearStats";
import facts from "../data/base-facts.json";
import { uniqueDetails } from "./library-data";
const bases = cache(() => {
  const map = new Map<string, Entry | undefined>();
  for (const e of db().list("items"))
    if (e.props.Rarity === "Base") {
      const k = cleanName(e.name);
      map.set(k, map.has(k) ? undefined : e);
    }
  return map;
});
function resolve(e: Entry) {
  const u =
    e.props.Rarity === "Unique"
      ? uniqueDetails()[cleanName(e.name)]
      : undefined;
  const base = u
    ? bases().get(cleanName(u.base))
    : e.props.Rarity === "Base"
      ? e
      : undefined;
  const fact =
    base && facts.id === db().id
      ? (
          facts.facts as Record<
            string,
            { drop: number; size: string; lines: string[] }
          >
        )[base.id]
      : undefined;
  const supplemental =
    u && !base && facts.id === db().id
      ? (
          facts.supplemental as Record<
            string,
            { type: string; props: Entry["props"]; size: string }
          >
        )[u.base]
      : undefined;
  return {
    base,
    u,
    fact,
    stats: base ?? supplemental,
    size: fact?.size ?? supplemental?.size,
  };
}
import data from "../data/catalog-extra.json";
import { db, type Entry } from "./db";
import { equipmentEstimates } from "./market-data";
import { encounterLoot } from "./encounter-loot";
import { library, cleanName } from "./library-data";
import { EntityArtwork } from "./EntityArtwork";
type Extra = {
  name: string;
  level: number;
  stack?: number;
  effects?: Record<string, string[]>;
};
export function extraFor(e: Entry) {
  const x = (data.extra as Record<string, Extra>)[
    e.id.replace(/^(base:|bulk:repoe:item:)/, "")
  ];
  return data.id === db().id && x?.name === e.name ? x : undefined;
}
export const readable = (v: string) =>
  v
    .replace("Expedition2Logbooks", "Expedition Logbooks")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replaceAll("_", " ");
export function ExtraInfo({ entry: e }: { entry: Entry }) {
  const x = extraFor(e),
    p = e.props;
  const unique = p.Rarity === "Unique";
  const { u, fact, stats, size } = resolve(e);
  const prices = unique
    ? equipmentEstimates(e.name)
        .filter(
          (v) =>
            !u || !v.baseType || cleanName(v.baseType) === cleanName(u.base),
        )
        .slice(0, 4)
    : [];
  const loot = unique
    ? library().bosses.flatMap((b) => {
        const pools =
          encounterLoot[b.slug]?.pools.filter((z) =>
            z.items.some((n) => cleanName(n) === cleanName(e.name)),
          ) || [];
        if (
          !pools.length &&
          !b.loot.some((n) => cleanName(n) === cleanName(e.name))
        )
          return [];
        return [
          <div key={b.slug}>
            <a
              rel="nofollow" href={"/database/bosses/endgame?q=" + encodeURIComponent(b.name)}
            >
              {b.name}
            </a>
            {pools.map((z) => (
              <p key={z.method}>
                {[z.method, z.difficulty, z.league].filter(Boolean).join(" ")}
              </p>
            ))}
          </div>,
        ];
      })
    : [];
  return (
    <>
      {stats && (
        <GearStats
          props={stats.props}
          unique={unique}
          drop={fact?.drop}
          size={size}
          martial={!["Wand", "Staff", "Sceptre"].includes(stats.type)}
        />
      )}
      {!unique && fact?.lines.length ? (
        <div>
          <small>Implicit</small>
          {fact.lines.map((l, i) => (
            <div key={i}>{l}</div>
          ))}
        </div>
      ) : null}
      {u &&
        [true, false].map((implicit) => {
          const lines = u.modifiers.filter((m) => !!m.implicit === implicit);
          return lines.length ? (
            <div key={String(implicit)}>
              <small>{implicit ? "Implicit" : "Explicit"}</small>
              {lines.map((m, i) => (
                <div style={{ color: "#b7c6fe" }} key={i}>
                  {[m.qualifier, m.text].filter(Boolean).join(" · ")}
                </div>
              ))}
            </div>
          ) : null;
        })}
      {u?.league && <small>League · {u.league}</small>}
      {u?.obtained && <div>{u.obtained}</div>}
      {x && (
        <div>
          Drop level · {x.level}
          {x.stack ? " · Stack " + x.stack : ""}
        </div>
      )}
      {x?.effects &&
        Object.entries(x.effects).map(([slot, lines]) => (
          <div key={slot}>
            <small>{readable(slot)}</small>
            <br />
            {lines.join("\n")}
          </div>
        ))}
      {loot}
      {prices.map((v, i) => (
        <div key={i}>
          Estimate · {v.value} {v.currency} {v.variant}{" "}
          {v.corrupted ? "Corrupted" : ""}
          <br />
          <small>
            {v.listingCount != null ? v.listingCount + " listings · " : ""}
            {v.league} · {v.fetchedAt.slice(0, 16).replace("T", " ")} UTC
            <EstimateAge staleAfter={v.staleAfter} />
          </small>
        </div>
      ))}
    </>
  );
}
export function Drop({ name }: { name: string }) {
  const e = db()
    .list("items")
    .find(
      (x) =>
        x.props.Rarity === "Unique" && cleanName(x.name) === cleanName(name),
    );
  return e ? (
    <a
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        margin: 5,
      }}
      rel="nofollow" href={"/database/unique-items?q=" + encodeURIComponent(name) + "#inspect"}
    >
      <span style={{ width: 36 }}>
        <EntityArtwork id={e.id} />
      </span>
      {name}
    </a>
  ) : (
    <span>{name} </span>
  );
}
