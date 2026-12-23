import type { Base, Metric, Mod, Recipe } from "./context.mjs";
export const metrics: Record<Metric, string>;
export const slots: string[];
export function rank<T extends Base>(
  bases: T[],
  metric: Metric,
  slot?: string,
  level?: number,
  pure?: boolean,
  forged?: boolean,
): T[];
export function recipesFor<T extends Recipe>(
  rows: T[],
  query: string,
  liquids: string[],
): T[];
export function analyse<T extends Base>(
  text: string,
  bases: T[],
  pools: number[][],
  mods: Mod[],
): null | {
  base?: T;
  title: string;
  rarity: string;
  level: number;
  quality: number;
  stats: string[];
  flags: string[];
  prefix: number;
  suffix: number;
  status: string;
  dps: number | null;
  affixes: {
    side: string;
    name: string;
    tier?: string;
    group: string | null;
  }[];
  free: null | { prefix: number; suffix: number };
  candidates: Mod[];
};
