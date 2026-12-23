import type { Entry } from "../db";
export type Recipe = {
  id: number;
  name: string;
  effect: string;
  only: boolean;
  liquids: string[];
};
export type Metric = "armour" | "energy_shield" | "evasion" | "ward" | "pdps";
export type Base = Record<Metric, number> & {
  id: string;
  name: string;
  type: string;
  pool: number;
  level: number;
  str: number;
  dex: number;
  int: number;
};
export type Mod = {
  id: string;
  name: string;
  side: "prefix" | "suffix";
  group: string;
  level: number;
  text: string;
};
export type ToolData = {
  bases: Base[];
  mods: Mod[];
  pools: number[][];
  recipes: Recipe[];
  version: string;
  commit: string;
};
export function prepareTools(
  catalog: { entries: Entry[]; id: string; commit: string; version: string },
  index: unknown,
): ToolData;
export function toolEvidence(
  data: ToolData,
  text: string,
  kind?: string,
): Entry[];
