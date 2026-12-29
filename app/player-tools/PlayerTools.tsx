import { entityImage } from "../EntityArtwork";
import { publicHref } from "../catalog-links";
import { db } from "../db";
import { treeReference } from "../tree-reference";
import materialPack from "../../data/player-materials.json";
import type { Supply } from "./gear";
import { Analyzer } from "./Workbench";
import { Currency } from "./Economy";
import { market } from "./market";
import { Guide } from "./Guide";
import { Hub } from "./Hub";
import { Anoint } from "./Anoint";

import { playerTools } from "./menu";
import { ToolExamples } from "./ToolExamples";
import s from "./tools.module.css";

export function PlayerTools({
  path,
  baseId,
  initialLevel,
}: {
  path: string;
  initialLevel?: string;
  baseId?: string;
}) {
  const current = playerTools.find((t) => t.href === path);
  const tools = db().playerTools;
  if (path === "/market")
    return (
      <section className={s.tools}>
        <header
          className={s.banner}
          style={{ backgroundImage: "url(/images/currency.webp)" }}
        >
          <div className={s.kicker}>Market</div>
          <h1>Currency Exchange</h1>
          <p>
            Browse recent rates in your league. Tap any currency to convert it
            or value a basket.
          </p>
        </header>
        <Currency book={market(true)} />
        <Guide path={path} />
        <footer>
          <a href="/database/currency">Currency database</a> ·{" "}
          <a href="https://www.pathofexile.com/developer/docs/reference#currency-exchange">
            GGG Currency Exchange history
          </a>
        </footer>
      </section>
    );
  const tree =
    tools && path === "/tools/anoint-calculator"
      ? treeReference(tools.commit)
      : null;
  return (
    <section className={s.tools}>
      <header
        className={current ? s.banner : s.hero}
        style={{
          backgroundImage:
            "url(/images/" + (current?.art ?? "database") + ".webp)",
        }}
      >
        <div className={s.kicker}>
          {current ? <a href="/tools">All tools</a> : "Path of Exile 2"}
        </div>
        <h1>{current?.title ?? "Player Tools"}</h1>
        <p>
          {current?.detail ??
            "Plan a craft before spending currency or find the three emotions for an amulet passive."}
        </p>
      </header>
      <Hub
        path={path}
        previews={
          path === "/tools"
            ? [
                ["Vile Robe", "Exalted Orb", "Regal Orb"],
                tools?.recipes.find((r) => r.name === "Cataclysm")?.liquids ??
                  [],
              ].map((names) =>
                names.map((n) => {
                  const e =
                    tools?.bases.find((b) => b.name === n) ??
                    db()
                      .list("currency")
                      .find((c) => c.name === n);
                  return {
                    name: n,
                    image: e ? entityImage(e.id)?.src : undefined,
                  };
                }),
              )
            : []
        }
      />
      {path === "/tools/item-analyzer" && (
        <Analyzer
          supplies={
            materialPack.id === db().id
              ? (materialPack.rows as Supply[]).map((r) => ({
                  ...r,
                  image: entityImage(r.id)?.src,
                }))
              : []
          }
          book={market()}
          baseId={baseId}
          initialLevel={initialLevel}
          bases={(tools?.bases ?? []).map((b) => ({
            ...b,
            image: entityImage(b.id)?.src,
          }))}
          mods={tools?.mods ?? []}
          pools={tools?.pools ?? []}
          materials={db()
            .list("currency")
            .filter((e) =>
              [
                "Exalted Orb",
                "Orb of Transmutation",
                "Orb of Alchemy",
                "Chaos Orb",
                "Regal Orb",
                "Orb of Augmentation",
                "Orb of Annulment",
              ].includes(e.name),
            )
            .map((e) => ({
              name: e.name,
              image: entityImage(e.id)?.src,
              href: publicHref(e.href),
            }))}
        />
      )}
      {path === "/tools/anoint-calculator" &&
        (tools ? (
          <Anoint
            book={market()}
            atlas={tree?.artwork}
            recipes={tools.recipes.map((r) => ({
              ...r,
              frame: tree?.icons[r.id],
            }))}
            images={Object.fromEntries(
              db()
                .list("currency")
                .filter((e) => e.name.includes("Liquid "))
                .map((e) => [e.name, entityImage(e.id)?.src]),
            )}
          />
        ) : (
          <p role="status">Recipe data is unavailable.</p>
        ))}

      <Guide path={path} />
      {path === "/tools" && <ToolExamples />}
      <footer>
        {tools && (
          <>
            <a href="https://repoe-fork.github.io/poe2/">
              RePoE {tools.version}
            </a>{" "}
            ·{" "}
          </>
        )}
        Game artwork © Grinding Gear Games
      </footer>
    </section>
  );
}
