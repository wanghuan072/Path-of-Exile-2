import type { Mod } from "./context.mjs";
export type State = {
  rarity: string;
  affixes: { group: string | null; side: string; name: string; id?: string }[];
};
export type Step = { orb: string; omen?: string; roll: Mod; rarity: string };
export const transmute = "Orb of Transmutation",
  augment = "Orb of Augmentation",
  regal = "Regal Orb",
  exalt = "Exalted Orb";
function conflict(a: string, b: string) {
  return a.split(", ").some((g) => b.split(", ").includes(g));
}
export function countSide(s: State, side: string) {
  return s.affixes.filter((a) => a.side === side).length;
}
export function obstruction(s: State, m: Mod, level: number) {
  if (!Number.isInteger(level) || level < 1 || level > 100 || level < m.level)
    return "Requires ilvl " + m.level;
  if (
    !["Rare", "Normal", "Magic"].includes(s.rarity) ||
    s.affixes.some((a) => !a.group)
  )
    return "Unsupported item";
  if (s.affixes.some((a) => conflict(a.group!, m.group)))
    return "Modifier group occupied";
  if (countSide(s, m.side) >= 3) return "No open " + m.side;
  return "";
}
export function advance(s: State, step: Step): State {
  return { rarity: step.rarity, affixes: [...s.affixes, step.roll] };
}
export function nextStep(s: State, roll: Mod, level: number): Step | null {
  if (obstruction(s, roll, level)) return null;
  const orb =
    s.rarity === "Normal"
      ? transmute
      : s.rarity === "Magic"
        ? countSide(s, roll.side)
          ? regal
          : augment
        : exalt;
  return {
    orb,
    roll,
    rarity: orb === transmute || orb === augment ? "Magic" : "Rare",
  };
}
export function route(start: State, goals: Mod[], level: number) {
  let state = start;
  const steps: Step[] = [];
  const blocked: { goal: Mod; reason: string }[] = [];
  const done: Mod[] = [];
  const queue = [...goals];
  while (queue.length) {
    // Use the remaining magic slot before committing to a rare item.
    const i =
      state.rarity === "Magic"
        ? queue.findIndex(
            (m) => !countSide(state, m.side) && !obstruction(state, m, level),
          )
        : -1;
    const [goal] = queue.splice(i < 0 ? 0 : i, 1);
    if (state.affixes.some((a) => a.id === goal.id)) {
      done.push(goal);
      continue;
    }
    const step = nextStep(state, goal, level);
    if (!step) {
      blocked.push({ goal, reason: obstruction(state, goal, level) });
      continue;
    }
    steps.push(step);
    state = advance(state, step);
  }
  return { steps, blocked, done };
}
export type Draft = {
  goals: Mod[];
  history: Step[];
  useOmen?: boolean;
  pick?: string;
};
export function planState(initial: State, draft: Draft, level: number) {
  const current = draft.history.reduce(advance, initial);
  const plan = route(current, draft.goals, level);
  // Reserve only slots that can still be filled after a miss.
  const reserved = plan.steps.reduce(advance, current);
  function reason(target: Mod) {
    if (draft.goals.some((g) => g.id === target.id))
      return "Already in your plan";
    if (draft.goals.length >= 6) return "Remove a target first";
    if (draft.goals.some((g) => conflict(g.group, target.group)))
      return "Remove the other target in this modifier group first";
    return obstruction(reserved, target, level);
  }
  return { current, plan, reason };
}
export function possibleRolls(
  state: State,
  step: Step,
  pool: Mod[],
  level: number,
  restricted: boolean,
) {
  return pool.filter(
    (m) =>
      !obstruction(state, m, level) &&
      (!restricted || m.side === step.roll.side) &&
      (step.rarity !== "Magic" || countSide(state, m.side) === 0),
  );
}
function validPrice(rate: number | undefined) {
  return rate !== undefined && Number.isFinite(rate) && rate > 0
    ? rate
    : undefined;
}
export function bill(steps: Step[], quote: (n: string) => number | undefined) {
  const counts = new Map<string, number>();
  for (const step of steps)
    for (const name of [step.orb, step.omen])
      if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
  const lines = Array.from(counts, ([name, qty]) => ({
    name,
    qty,
    price: validPrice(quote(name)),
  }));
  return {
    lines,
    priced: lines.some((l) => l.price !== undefined),
    total: lines.reduce((sum, l) => sum + (l.price ?? 0) * l.qty, 0),
    missing: lines.filter((l) => !l.price).map((l) => l.name),
  };
}
