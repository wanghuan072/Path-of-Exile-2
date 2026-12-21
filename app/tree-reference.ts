import { readFileSync } from "node:fs";
import { cache } from "react";

export type IconFrame = { x: number; y: number; w: number; h: number };
type Grant = {
  typeLine?: string;
  secDescrText?: string;
  properties?: { name: string; values: [string, number][] }[];
};
type Variant = { effect?: number; stats?: string[]; grantedSkill?: Grant };
export type TreeReference = {
  source: string;
  artwork?: string;
  icons: Record<string, IconFrame>;
  arcs: Record<string, [number, number]>;
  hidden: number[];
  branches: Record<string, string>;
  ascendancies: Record<string, { id: string; name: string; root: number }[]>;
  allocation: Record<
    string,
    {
      free?: boolean;
      choiceParent?: number;
      bonus?: number;
      conversion?: number;
      thirdSet?: boolean;
      unsupported?: boolean;
      weaponMastery?: boolean;
    }
  >;
  details: Record<
    string,
    {
      lore?: string[];
      recipe?: string[];
      requires?: number[];
      ascendancy?: string;
      grants?: Grant;
      variants?: Variant[];
    }
  >;
};

export const treeReference = cache((commit: string): TreeReference | null => {
  const packed = JSON.parse(readFileSync("data/artwork/tree.json", "utf8")) as {
    commit: string;
    reference: TreeReference;
  };
  return packed.commit === commit ? packed.reference : null;
});
