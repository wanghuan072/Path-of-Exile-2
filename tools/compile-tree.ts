import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import type { IconFrame, TreeReference } from "../app/tree-reference";
type Grant = {
  typeLine?: string;
  secDescrText?: string;
  properties?: { name: string; values: [string, number][] }[];
};
type Variant = { effect?: number; stats?: string[]; grantedSkill?: Grant };
type RawNode = {
  icon?: string;
  isNotable?: boolean;
  isKeystone?: boolean;
  isMastery?: boolean;
  isAscendancyStart?: boolean;
  ascendancyId?: string;
  isFree?: boolean;
  in?: string[];
  isMultipleChoiceOption?: boolean;
  multipleChoiceParent?: number;
  grantedPassivePoints?: number;
  weaponPassivePointsGranted?: number;
  isBlighted?: boolean;
  hideConnection?: boolean;
  flavourText?: string[];
  recipe?: string[];
  unlockConstraint?: { nodes?: number[]; ascendancy?: string };
  grantedSkill?: Grant;
  variantEffects?: Variant[];
  connections?: { to: string; orbit: number; orbitX: number; orbitY: number }[];
};
export function compileTree(
  snapshot: string,
  commit: string,
  sheet: { file: string; frames: Record<string, { frame: IconFrame }> },
): TreeReference | null {
  const dir = "data/raw/" + snapshot;
  try {
    const manifest = JSON.parse(readFileSync(dir + "/manifest.json", "utf8"));
    const bytes = readFileSync(dir + "/tree.json");
    if (
      manifest.commit !== commit ||
      manifest.files.tree.sha256 !==
        createHash("sha256").update(bytes).digest("hex")
    )
      return null;
    const raw = JSON.parse(bytes.toString("utf8")) as {
      nodes: Record<string, RawNode>;
      classes: {
        name: string;
        ascendancies: { id: string; name: string }[];
      }[];
    };
    const branches = Object.fromEntries(
      raw.classes.flatMap((c) => c.ascendancies.map((a) => [a.id, a.name])),
    );
    const ingredients = new Map<string, string>();
    try {
      const items = JSON.parse(
        readFileSync(dir + "/base_items.min.json", "utf8"),
      ) as Record<string, { name: string }>;
      for (const item of Object.values(items))
        if (item.name)
          ingredients.set(
            item.name.replace(/[^a-zA-Z0-9]/g, "").toLowerCase(),
            item.name,
          );
    } catch {
      /* The official ingredient IDs remain available. */
    }
    function grant(skill?: Grant): Grant | undefined {
      if (!skill) return undefined;
      return {
        typeLine: skill.typeLine,
        secDescrText: skill.secDescrText,
        properties: skill.properties?.filter((p) => p.values?.length),
      };
    }
    const source =
      "https://github.com/grindinggear/poe2-skilltree-export/blob/" +
      commit +
      "/data.json";
    const reference: TreeReference = {
      source,
      branches,
      ascendancies: Object.fromEntries(
        raw.classes.map((c) => [
          c.name,
          c.ascendancies.flatMap((a) => {
            const start = Object.entries(raw.nodes).find(
              ([, n]) => n.isAscendancyStart && n.ascendancyId === a.id,
            );
            return start && a.name
              ? [{ id: a.id, name: a.name, root: Number(start[0]) }]
              : [];
          }),
        ]),
      ),
      allocation: {},
      icons: {},
      arcs: {},
      hidden: [],
      details: {},
    };
    reference.artwork = "/images/game/" + sheet.file;
    for (const [id, node] of Object.entries(raw.nodes)) {
      const thirdSet =
        node.ascendancyId === "Duelist1" &&
        Number(id) === 50042 &&
        node.weaponPassivePointsGranted === 6;
      const weaponMastery = !!(
        node.ascendancyId === "Duelist1" &&
        node.isFree &&
        node.in?.includes("50042")
      );
      const unsupported =
        node.isMastery ||
        node.isAscendancyStart ||
        node.isBlighted ||
        (node.isMultipleChoiceOption && node.multipleChoiceParent == null);
      if (
        node.isFree ||
        node.isMultipleChoiceOption ||
        node.grantedPassivePoints ||
        node.weaponPassivePointsGranted ||
        thirdSet ||
        unsupported
      ) {
        reference.allocation[id] = {
          free: node.isFree || node.isMultipleChoiceOption,
          choiceParent: node.multipleChoiceParent,
          bonus: node.grantedPassivePoints,
          conversion: node.weaponPassivePointsGranted,
          thirdSet: thirdSet || undefined,
          unsupported: unsupported || undefined,
          weaponMastery: weaponMastery || undefined,
        };
      }
      if (node.hideConnection) reference.hidden.push(Number(id));
      for (const arc of node.connections ?? []) {
        if (
          arc.orbit > 0 &&
          Number.isFinite(arc.orbitX) &&
          Number.isFinite(arc.orbitY)
        ) {
          reference.arcs[
            [Number(id), Number(arc.to)].sort((a, b) => a - b).join(":")
          ] = [arc.orbitX, arc.orbitY];
        }
      }
      if (node.icon) {
        const type = node.isKeystone
          ? "keystoneActive"
          : node.isNotable
            ? "notableActive"
            : "normalActive";
        const frame = sheet.frames[type + ":" + node.icon]?.frame;
        if (frame) reference.icons[id] = frame;
      }
      if (
        node.flavourText ||
        node.recipe ||
        node.unlockConstraint ||
        node.grantedSkill ||
        node.variantEffects
      ) {
        reference.details[id] = {
          lore: node.flavourText,
          recipe: node.recipe?.map(
            (key) => ingredients.get(key.toLowerCase()) ?? key,
          ),
          requires: node.unlockConstraint?.nodes,
          ascendancy: node.unlockConstraint?.ascendancy,
          grants: grant(node.grantedSkill),
          variants: node.variantEffects?.map((v) => ({
            effect: v.effect,
            stats: v.stats,
            grantedSkill: grant(v.grantedSkill),
          })),
        };
      }
    }
    return reference;
  } catch {
    return null;
  }
}
