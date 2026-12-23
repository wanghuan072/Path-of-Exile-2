import type { craftAdvice } from "./player-tools/craft-advice";
import type { compareItems } from "./compare";

type Gate = {
  base: string;
  kind: string;
  stat: string;
  minimumItemLevel: number | string;
  group: string | number;
};
export type Facts = {
  entries?: {
    name: string;
    kind: string;
    props: Record<string, string | number>;
    levels?: Record<string, string | number>[];
  }[];
  crafting?: ReturnType<typeof craftAdvice>;
  modifierLevelRequirements?: Gate[];
  calculation?: ReturnType<typeof compareItems>;
};

// Check only a bound subject and unit. No global bag of valid numbers.
// Replace conflicting lines before citation numbering and output moderation.
export function checkNumbers(body: string, facts: Facts) {
  const craft = facts.crafting;
  const gates = facts.modifierLevelRequirements ?? [];
  const audit = { checked: 0, rejected: 0 };
  const replacements = new Set<string>();
  const lines = body.split("\n").map((line) => {
    const text = line
      .replace(/[*_~\x60]/g, "")
      .replace(/\[(?:D|C)?\d+\]/gi, "")
      .replace(/(\d),(?=\d{3}\b)/g, "$1");
    let correction = "";
    function check(valid: boolean, trusted: string) {
      audit.checked++;
      if (!valid) {
        audit.rejected++;
        correction ||= trusted;
      }
    }
    if (
      craft?.stop &&
      /\b(?:use|apply|spend|add|roll|prefixes?|suffixes?|orb|essence|omen)\b/i.test(
        text,
      )
    )
      check(false, craft.stop);
    if (craft?.free) {
      const { prefix, suffix } = craft.free;
      const summary =
        "Open slots on the pasted item: " +
        prefix +
        " " +
        (prefix === 1 ? "prefix" : "prefixes") +
        " and " +
        suffix +
        " " +
        (suffix === 1 ? "suffix" : "suffixes") +
        ".";
      if (!/\b(?:if|after|would|will|could|once)\b/i.test(text)) {
        for (const m of text.matchAll(
          /\b(\d+)\s+(?:open|free|available|empty)\s+(prefix|suffix)(?:es)?\b|\b(?:open|free|available|empty)\s+(prefix|suffix)(?:es)?\s*(?:[:=]|are|is)?\s*(\d+)\b/gi,
        ))
          check(
            +(m[1] ?? m[4]) ===
              ((m[2] ?? m[3]).toLowerCase() === "prefix" ? prefix : suffix),
            summary,
          );
      }
    }
    if (
      (craft || gates.length) &&
      /(?:\d+(?:\.\d+)?\s*%|\b1\s+in\s+\d+)\s*(?:base |success )?(?:chance|odds|probability)\s+(?:of|to)\s+(?:hit|roll|get|land|add)|(?:roll chance|success rate|odds of (?:rolling|hitting)|crafting probability)\D{0,20}\d+(?:\.\d+)?\s*%/i.test(
        text,
      )
    )
      check(
        false,
        "The exact roll chance is unknown. Check item level, open slots and modifier groups before spending currency.",
      );
    const weapons = craft?.weapons;
    if (weapons?.length) {
      const parts = text.split(/(?=\b(?:weapon|bow|item)\s+[12ab]\b)/i);
      for (const part of parts) {
        const index = part.match(/^(?:weapon|bow|item)\s+([12ab])\b/i)?.[1];
        const w =
          weapons[
            index
              ? /[1a]/i.test(index)
                ? 0
                : 1
              : weapons.length === 1
                ? 0
                : -1
          ];
        if (
          !w ||
          /\b(?:gain|difference|more|less|increase|skill|character)\b/i.test(
            part,
          )
        )
          continue;
        for (const m of part.matchAll(
          /\b(?:(physical|elemental|chaos|total|p|e)\s*)?dps\s*(?:[:=]|is|of)?\s*(\d+(?:\.\d+)?)\b|\b(\d+(?:\.\d+)?)\s*(physical|elemental|chaos|total|p|e)?\s*dps\b/gi,
        )) {
          const key = (m[1] ?? m[4] ?? "total").toLowerCase();
          const actual =
            w[
              key === "p"
                ? "physical"
                : key === "e"
                  ? "elemental"
                  : (key as keyof typeof w)
            ];
          const number = m[2] ?? m[3];
          check(
            +actual.toFixed(Math.min(6, number.split(".")[1]?.length ?? 0)) ===
              +number,
            weapons
              .map(
                (v, i) =>
                  "Weapon " +
                  (i + 1) +
                  " has " +
                  v.total.toFixed(2) +
                  " displayed DPS (" +
                  v.physical.toFixed(2) +
                  " physical, " +
                  v.elemental.toFixed(2) +
                  " elemental, " +
                  v.chaos.toFixed(2) +
                  " chaos).",
              )
              .join(" "),
          );
        }
      }
    }
    for (const row of facts.calculation ?? []) {
      if (row.delta === null || !/^[a-z][a-z %'-]{2,50}$/i.test(row.stat))
        continue;
      const label = row.stat.toLowerCase();
      const pos = text.toLowerCase().indexOf(label);
      if (pos < 0) continue;
      const delta = text
        .slice(pos + label.length)
        .match(
          /^\s*(?:delta|change|changes by|difference)\s*[:=]?\s*([+-]?\d+(?:\.\d+)?)/i,
        );
      if (delta)
        check(
          +delta[1] === row.delta,
          "The change for this stat is " +
            row.delta +
            " " +
            row.unit +
            " (second item minus first).",
        );
    }
    const named =
      facts.entries?.filter(
        (e) =>
          (e.props.Rarity === "Base" || e.kind === "skill-gems") &&
          text.toLowerCase().includes(e.name.toLowerCase()),
      ) ?? [];
    if (
      named.length === 1 &&
      !/\b(?:modified|equipped|increased|reduced|supported|with supports|quality|after|added|bonus)\b/i.test(
        text,
      )
    ) {
      const { name, props, levels } = named[0];
      const lvl = text.match(/\b(?:gem )?(?:level|lvl)\s+(\d+)\b/i);
      const cost = text.match(
        /\b(?:costs?|uses?)\s*:?\s*(\d+)\s+mana\b|\bmana cost\s*(?:is|:)?\s*(\d+)/i,
      );
      const row = levels?.find((r) => String(r.level) === lvl?.[1]);
      if (cost && row && Number.isFinite(row.Mana))
        check(
          +(cost[1] ?? cost[2]) === row.Mana,
          name +
            " costs " +
            row.Mana +
            " mana at gem level " +
            row.level +
            " before modifiers.",
        );
      if (props.Rarity === "Base" && /\bbase\b/i.test(text)) {
        const stats = [
          [
            /\b(\d+)\s+(?:base )?(?:es|energy shield)\b/i,
            "energy_shield",
            "Energy Shield",
          ],
          [/\b(\d+)\s+(?:base )?armou?r\b/i, "armour", "Armour"],
          [/\b(\d+)\s+(?:base )?evasion\b/i, "evasion", "Evasion"],
          [/\brequires?\s+level\s+(\d+)\b/i, "level", "required level"],
        ] as const;
        for (const [pattern, key, label] of stats) {
          const m = text.match(pattern);
          if (m && Number.isFinite(+props[key]))
            check(
              +m[1] === +props[key],
              name + " · " + label + " (base): " + props[key] + ".",
            );
        }
      }
    }
    if (
      gates.length &&
      new Set(gates.map((g) => g.base)).size === 1 &&
      !gates[0].base.includes(", ")
    ) {
      const upper =
        /\b(?:t1|tier 1|top tier|highest tier|highest roll)\b/i.test(text);
      const range = text.match(/\+?\(?(\d+)\s*[–—-]\s*(\d+)\)?/);
      const candidates = gates.filter((g) => {
        const stat = g.stat.toLowerCase();
        const attrs = [
          "energy shield",
          "life",
          "mana",
          "movement speed",
          "attack speed",
          "armour",
          "evasion",
          "physical damage",
          "fire resistance",
          "cold resistance",
          "lightning resistance",
          "chaos resistance",
        ];
        const subject = text.toLowerCase().replace(/\bes\b/g, "energy shield");
        return (
          attrs.some((a) => subject.includes(a) && stat.includes(a)) &&
          (!/\bflat\b/i.test(text) || !stat.includes("%")) &&
          (!/\bprefix\b/i.test(text) || g.kind === "prefix") &&
          (!/\bsuffix\b/i.test(text) || g.kind === "suffix")
        );
      });
      const match =
        range &&
        candidates.find((g) => g.stat.includes(range[1] + "-" + range[2]));
      const top =
        upper && new Set(candidates.map((g) => g.group)).size === 1
          ? candidates.reduce((a, b) =>
              +a.minimumItemLevel >= +b.minimumItemLevel ? a : b,
            )
          : undefined;
      const target = top || match;
      if (target) {
        const level = Number(target.minimumItemLevel);
        const fact =
          target.base +
          " · " +
          target.stat +
          " requires item level " +
          level +
          " or higher. The roll is not guaranteed.";
        const expected = target.stat.match(/(\d+)-(\d+)/);
        if (
          top &&
          range &&
          expected &&
          !/\b(?:ilvl|item level)\s*\d+\s*[-–]/i.test(text)
        )
          check(+range[1] === +expected[1] && +range[2] === +expected[2], fact);
        for (const m of text.matchAll(
          /\b(?:requires?|needs?|minimum|min\.?|unlocks? at|starts? at)\s+(?:an?\s+)?(?:ilvl|item level)(?:\s+of)?\s*[:=]?\s*(\d+)|\b(?:minimum )?(?:ilvl|item level) (?:requirement|threshold|minimum)\s*(?:is|[:=])?\s*(\d+)/gi,
        ))
          check(+(m[1] ?? m[2]) === level, fact);
        if (
          upper &&
          /\bcan roll\b/i.test(text) &&
          !/\b(?:not|cannot|unless|if)\b/i.test(text)
        ) {
          const at = text.match(/\b(?:ilvl|item level)\s*(\d+)\b/i);
          if (at) check(+at[1] >= level, fact);
        }
      }
    }
    if (!correction) return line;
    if (replacements.has(correction)) return "";
    replacements.add(correction);
    return correction;
  });
  return { body: lines.join("\n"), audit };
}
