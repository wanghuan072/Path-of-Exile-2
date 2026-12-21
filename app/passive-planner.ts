import type { Point } from "./db";
import type { TreeReference } from "./tree-reference";

export type Lane = "shared" | "ascendancy" | "set1" | "set2" | "set3";
export const sets = ["set1", "set2", "set3"] as const;
export type WeaponSet = (typeof sets)[number];
export const laneNames: Record<Lane, string> = {
  shared: "Shared",
  ascendancy: "Ascendancy",
  set1: "Weapon Set I",
  set2: "Weapon Set II",
  set3: "Weapon Set III",
};

export type PassiveDraft = {
  ascendancy: string;
  earned: { passive: number; weapon: number; ascendancy: number };
  nodes: Record<string, Lane>;
  masteries?: Partial<Record<WeaponSet, number>>;
  variants?: Record<string, number>;
};

export const defaultDraft: PassiveDraft = {
  ascendancy: "",
  earned: { passive: 123, weapon: 24, ascendancy: 8 },
  nodes: {},
};
export const earnedLimits = {
  passive: 130,
  weapon: 25,
  ascendancy: 8,
} as const;

export function readDraft(value: unknown): PassiveDraft | undefined {
  if (Array.isArray(value)) {
    if (value.some((id) => !Number.isInteger(id) || id < 1 || id > 65535))
      return;
    return {
      ...defaultDraft,
      nodes: Object.fromEntries(value.map((id) => [id, "shared"])),
    };
  }
  if (typeof value !== "object" || !value) return;
  const { ascendancy, earned, nodes, masteries, variants } =
    value as PassiveDraft;
  if (
    typeof ascendancy !== "string" ||
    !earned ||
    !nodes ||
    Array.isArray(nodes) ||
    typeof nodes !== "object"
  )
    return;
  for (const key of Object.keys(
    earnedLimits,
  ) as (keyof typeof earnedLimits)[]) {
    if (
      !Number.isInteger(earned[key]) ||
      earned[key] < 0 ||
      earned[key] > earnedLimits[key]
    )
      return;
  }
  if (
    Object.entries(nodes).some(
      ([id, lane]) =>
        !/^[1-9]\d{0,4}$/.test(id) ||
        Number(id) > 65535 ||
        !Object.hasOwn(laneNames, lane),
    )
  )
    return;
  if (
    masteries &&
    (typeof masteries !== "object" ||
      Object.entries(masteries).some(
        ([set, id]) =>
          !sets.includes(set as WeaponSet) || !Number.isInteger(id),
      ))
  )
    return;
  if (
    variants &&
    (typeof variants !== "object" ||
      Object.entries(variants).some(
        ([id, effect]) => !/^\d+$/.test(id) || !Number.isInteger(effect),
      ))
  )
    return;
  return { ascendancy, earned, nodes, masteries, variants };
}

export function planTotals(draft: PassiveDraft, reference?: TreeReference) {
  const count = { shared: 0, ascendancy: 0, set1: 0, set2: 0, set3: 0 };
  let bonus = 0,
    converted = 0,
    thirdSet = false;
  for (const [id, lane] of Object.entries(draft.nodes)) {
    const rule = reference?.allocation[id];
    if (!rule?.free) count[lane]++;
    if (lane === "ascendancy") {
      bonus += rule?.bonus ?? 0;
      converted += rule?.conversion ?? 0;
      thirdSet ||= !!rule?.thirdSet;
    }
  }
  const passive = draft.earned.passive + bonus;
  const weapon = Math.min(passive, draft.earned.weapon + converted);
  return {
    count,
    passive,
    weapon,
    converted,
    thirdSet,
    effective: count.shared + Math.max(...sets.map((set) => count[set])),
  };
}

function placementIssue(
  node: Point | undefined,
  id: number,
  root: number,
  lane: Lane,
  branch: { id: string; root: number } | undefined,
  reference: TreeReference,
) {
  const rule = reference.allocation[id];
  if (rule?.weaponMastery)
    return "Choose one Weapon Mastery per set in the planner toolbar.";
  if (!node || node.id === root || rule?.unsupported)
    return "This node cannot be allocated in this planner.";
  if (lane === "ascendancy") {
    if (!branch || node.branch !== branch.id || node.id === branch.root)
      return "Choose the matching ascendancy before allocating this passive.";
  } else if (
    node.branch ||
    !["Passive", "Notable", "Keystone", "Jewel"].includes(node.type)
  ) {
    return "Use the ascendancy mode for ascendancy nodes.";
  } else if (
    lane !== "shared" &&
    (node.type === "Keystone" || node.type === "Jewel")
  ) {
    return "Keystones and jewel sockets require shared passive points.";
  }
  return "";
}

export function allocationPath(
  target: number,
  lane: Lane,
  draft: PassiveDraft,
  root: number,
  className: string,
  points: Map<number, Point>,
  reference: TreeReference,
): { path: number[]; issue?: undefined } | { path?: undefined; issue: string } {
  const branch = reference.ascendancies[className]?.find(
    (a) => a.id === draft.ascendancy,
  );
  const issue = placementIssue(
    points.get(target),
    target,
    root,
    lane,
    branch,
    reference,
  );
  if (issue) return { issue };
  if (lane === "set3" && !planTotals(draft, reference).thirdSet)
    return { issue: "Weapon Set III requires Manifold Master." };
  const start = lane === "ascendancy" ? branch?.root : root;
  if (start == null) return { issue: "Choose an ascendancy first." };
  const anchor = (id: number) =>
    id === start ||
    draft.nodes[id] === lane ||
    (lane !== "ascendancy" && draft.nodes[id] === "shared");
  const compatible = (id: number) => {
    if (draft.nodes[id]) return anchor(id);
    if (placementIssue(points.get(id), id, root, lane, branch, reference))
      return false;
    const parent = reference.allocation[id]?.choiceParent;
    if (
      parent != null &&
      Object.keys(draft.nodes).some(
        (key) => reference.allocation[key]?.choiceParent === parent,
      )
    )
      return false;
    const requirement = reference.details[id]?.ascendancy;
    return !requirement || draft.ascendancy === requirement;
  };
  // Walk back from the target to the nearest compatible part of the saved tree.
  // A set can attach to shared nodes and its own allocations only.
  const next = new Map<number, number | null>([[target, null]]);
  const queue = [target];
  let rejected: string | undefined;
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i];
    if (anchor(id)) {
      const path = [id];
      let following = next.get(id);
      while (following != null) {
        path.push(following);
        following = next.get(following);
      }
      const nodes = { ...draft.nodes };
      for (const addition of path.slice(1)) nodes[addition] = lane;
      const issue = validateDraft(
        { ...draft, nodes },
        root,
        className,
        points,
        reference,
      );
      if (!issue) return { path };
      rejected ??= issue;
      continue;
    }
    for (const neighbor of points.get(id)?.edges ?? []) {
      if (next.has(neighbor) || (!anchor(neighbor) && !compatible(neighbor)))
        continue;
      next.set(neighbor, id);
      queue.push(neighbor);
    }
  }
  return {
    issue:
      rejected ?? "No valid route from the current tree for this point type.",
  };
}

export function validateDraft(
  draft: PassiveDraft,
  root: number,
  className: string,
  points: Map<number, Point>,
  reference: TreeReference,
): string {
  const branch = reference.ascendancies[className]?.find(
    (a) => a.id === draft.ascendancy,
  );
  if (draft.ascendancy && !branch)
    return "Choose an ascendancy for the selected class.";
  const totals = planTotals(draft, reference);
  if (
    Object.values(draft.masteries ?? {}).some(
      (id) => !totals.thirdSet || !reference.allocation[id]?.weaponMastery,
    )
  )
    return "Weapon Masteries require Manifold Master.";
  for (const [id, effect] of Object.entries(draft.variants ?? {})) {
    if (
      !draft.nodes[id] ||
      !reference.details[id]?.variants?.some(
        (option) => option.effect === effect,
      )
    )
      return "Choose a valid effect for an allocated passive.";
  }
  if (totals.count.ascendancy > draft.earned.ascendancy)
    return "No ascendancy points left in this budget.";
  if (totals.count.set3 && !totals.thirdSet)
    return "Weapon Set III requires Manifold Master.";
  if (sets.some((set) => totals.count[set] > totals.weapon))
    return "This weapon set exceeds its specialization budget.";
  if (
    totals.effective > totals.passive ||
    totals.count.shared > Math.max(0, totals.passive - totals.converted)
  ) {
    return "This allocation exceeds the available regular passive points.";
  }
  const selections = Object.entries(draft.nodes);
  const choiceParents = new Set<number>();
  for (const [key, lane] of selections) {
    const id = Number(key),
      node = points.get(id),
      rule = reference.allocation[id],
      info = reference.details[id];
    const issue = placementIssue(node, id, root, lane, branch, reference);
    if (issue) return issue;
    if (rule?.choiceParent != null) {
      if (!draft.nodes[rule.choiceParent])
        return "Allocate the parent passive first.";
      if (choiceParents.has(rule.choiceParent))
        return "Choose only one option for this passive.";
      choiceParents.add(rule.choiceParent);
    }
    if (info?.ascendancy && draft.ascendancy !== info.ascendancy)
      return "This passive requires a different ascendancy.";
    if (
      info?.requires?.length &&
      !info.requires.some((required) => {
        const chosen = draft.nodes[required];
        return (
          required === root ||
          required === branch?.root ||
          (chosen &&
            (chosen === lane || chosen === "shared" || chosen === "ascendancy"))
        );
      })
    )
      return "Allocate a required passive first.";
  }
  function connected(start: number, lane: Lane) {
    const remaining = new Set(
      selections
        .filter(([, assigned]) => assigned === lane)
        .map(([id]) => Number(id)),
    );
    if (!remaining.size) return true;
    const seen = new Set([start]),
      queue = [start];
    for (let i = 0; i < queue.length; i++) {
      for (const id of points.get(queue[i])?.edges ?? []) {
        const assigned = draft.nodes[id];
        if (
          seen.has(id) ||
          !assigned ||
          (assigned !== lane &&
            (lane === "ascendancy" || assigned !== "shared"))
        )
          continue;
        seen.add(id);
        remaining.delete(id);
        queue.push(id);
      }
    }
    return remaining.size === 0;
  }
  if (branch && !connected(branch.root, "ascendancy"))
    return "Keep your ascendancy path connected to its starting point.";
  if (!connected(root, "shared") || sets.some((set) => !connected(root, set))) {
    return "Keep the path connected to the class start through shared nodes or nodes in the same weapon set.";
  }
  return "";
}
