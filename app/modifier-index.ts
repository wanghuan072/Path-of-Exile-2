import { cache } from "react";
import { db } from "./db";
import { catalogPageSize } from "./catalog-links";

export const modifierIndex = cache(() => {
  const data = db();
  const entries = data.list("modifiers");
  const numbers = new Map(entries.map((e, i) => [e.id, i]));
  const slots = entries.map(() => new Set<string>());
  const pools: number[][] = [];
  const seen = new Map<string, number>();
  const bases = data
    .list("items")
    .filter(
      (x) =>
        x.props.Rarity === "Base" &&
        x.links.some((id) => id.startsWith("mod:")),
    )
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(({ name, id, type, links }) => {
      const ids = links
        .flatMap((key) => numbers.get(key) ?? [])
        .sort((a, b) => a - b);
      for (const i of ids) slots[i].add(type);
      const key = ids.join(",");
      const pool = seen.get(key) ?? pools.length;
      if (!seen.has(key)) {
        seen.set(key, pool);
        pools.push(ids);
      }
      return { id, type, name, pool };
    });
  const rows = entries.map(
    ({ id, name, body, aliases, props, type, kind }, i) => ({
      id,
      name,
      type,
      kind,
      aliases,
      body: body
        .split("\n")
        .filter((line) => !line.includes("(raw)"))
        .join(" "),
      props: {
        Group: props.Group,
        "Required level (export)": props["Required level (export)"],
      },
      groups: data.buildRules?.mods[id]?.groups ?? [],
      slots: [...slots[i]],
    }),
  );
  return {
    bases,
    pools,
    rows,
    planning: !!data.buildRules,
    total: rows.length,
    offset: 0,
    options: [...new Set(bases.map((b) => b.type))].sort(),
  };
});
export type ModifierIndex = ReturnType<typeof modifierIndex>;
export function initialModifiers(page: number) {
  const { rows, planning, total, options } = modifierIndex();
  const offset = (page - 1) * catalogPageSize;
  return {
    offset,
    total,
    planning,
    options,
    rows: rows.slice(offset, offset + catalogPageSize),
    bases: [],
    pools: [],
  };
}
