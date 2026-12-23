"use client";

import type { Mod } from "./context.mjs";
import type { Supply } from "./gear";
import {
  type Draft,
  countSide,
  bill,
  type planState,
  route,
  possibleRolls,
  type Step,
  type State,
} from "./simulation";
import { Thumb } from "./Thumb";
import s from "./tools.module.css";
const fmt = (n: number) =>
  Number(n.toPrecision(5)).toLocaleString("en-US", {
    maximumSignificantDigits: 5,
  });
export function Planner({
  draft,
  simulation,
  omen,
  save,
  leagues,
  changeLeague,
  initial,
  pool,
  level,
  target,
  materials,
  price,
  league,
}: {
  draft: Draft;
  omen?: Supply;
  simulation: ReturnType<typeof planState>;
  save: (draft: Draft) => void;
  leagues: string[];
  changeLeague: (name: string) => void;
  initial: State;
  pool: Mod[];
  level: number;
  target?: Mod;
  materials: Supply[];
  price: (name: string) => number | undefined;
  league: string;
}) {
  const { goals, history, useOmen, pick } = draft;
  const { current, plan } = simulation;
  const first = plan.steps[0];
  function editGoals(next: Mod[]) {
    const upcoming = route(current, next, level).steps[0];
    const keep =
      first &&
      upcoming &&
      upcoming.orb === first.orb &&
      upcoming.roll.id === first.roll.id;
    save({ goals: next, history, ...(keep ? { pick, useOmen } : {}) });
  }
  const guided = !!useOmen && !!omen;
  const actions = plan.steps.map((step, i) =>
    i === 0 && guided ? { ...step, omen: omen.name } : step,
  );
  const total = bill([...history, ...actions], price);
  const options = first
    ? possibleRolls(current, first, pool, level, guided)
    : [];
  const preview =
    options.find((m) => m.id === pick) ??
    options.find((m) => m.id === first?.roll.id);
  const image = (n: string) => materials.find((m) => m.name === n)?.image;
  const reason = target ? simulation.reason(target) : "Choose an effect above";
  function simulate(roll: Mod | undefined) {
    if (!roll || !options.includes(roll)) return;
    save({ goals, history: [...history, { ...actions[0], roll }] });
  }
  function amount(b: ReturnType<typeof bill>, title = "") {
    if (b.lines.length && !b.priced) return "Price unavailable";
    return (
      (b.missing.length ? "Known subtotal · " : title) +
      fmt(b.total) +
      " Exalted Orb"
    );
  }
  function cost(steps: Step[], label: string) {
    const b = bill(steps, price);
    return (
      <div className={s.ledger}>
        <small>{label}</small>
        <strong>{amount(b)}</strong>
        {b.lines.map((l) => (
          <div className={s.material} key={l.name}>
            <Thumb src={image(l.name)} />
            <span>
              {l.qty + " × " + l.name}
              <small>
                {l.price
                  ? "≈ " + fmt(l.qty * l.price) + " Exalted Orb"
                  : "Price missing · excluded"}
              </small>
            </span>
          </div>
        ))}
        {b.missing.length > 0 && (
          <small>
            Incomplete estimate. Unpriced materials are still needed.
          </small>
        )}
      </div>
    );
  }
  return (
    <section className={s.panel}>
      <div className={s.row}>
        <h2>Plan a craft</h2>
        {leagues.length > 0 && (
          <label>
            Price league
            <select
              value={league}
              onChange={(e) => changeLeague(e.target.value)}
            >
              {leagues.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
        )}
        <button
          disabled={!goals.length && !history.length}
          onClick={() => {
            save({ goals: [], history: [] });
          }}
        >
          Reset plan
        </button>
      </div>
      <p>
        Choose a tier above and add it here. Pick another effect to build a
        route. Simulation uses a copy and leaves your original item unchanged.
        Targets are exact tiers. Switching tabs keeps each plan here. Editing
        the pasted item or changing its level starts over.
      </p>
      <div className={s.row}>
        <button
          disabled={!!reason || goals.length >= 6}
          onClick={() => {
            if (target) {
              editGoals([...goals, target]);
            }
          }}
        >
          Add target
        </button>
        <strong>
          {target ? target.side + " · " + target.text : "Choose a target above"}
        </strong>
      </div>
      {target && reason && (
        <small>
          {goals.some((g) => g.id === target.id)
            ? "Already in your plan"
            : "Cannot add · " + reason}
        </small>
      )}
      {goals.length > 0 && (
        <>
          <h3>
            {"Targets · " +
              plan.done.length +
              " of " +
              goals.length +
              " reached"}
          </h3>
          {goals.map((g) => (
            <div className={s.row} key={g.id}>
              <span>
                {(plan.done.includes(g)
                  ? "✓ Reached"
                  : (plan.blocked.find((b) => b.goal === g)?.reason ??
                    "Pending")) +
                  " · " +
                  g.text}
              </span>
              <button
                aria-label={"Remove " + g.name}
                onClick={() => {
                  editGoals(goals.filter((x) => x !== g));
                }}
              >
                Remove
              </button>
            </div>
          ))}
        </>
      )}
      {!!(goals.length || history.length) && (
        <>
          <div className={s.routeBox}>
            <div className={s.row}>
              <h3>Simulated item</h3>
              <strong>
                {current.rarity +
                  " · " +
                  countSide(current, "prefix") +
                  "/" +
                  (current.rarity === "Magic" ? 1 : 3) +
                  " prefixes · " +
                  countSide(current, "suffix") +
                  "/" +
                  (current.rarity === "Magic" ? 1 : 3) +
                  " suffixes"}
              </strong>
            </div>
            {current.affixes.map((a, i) => (
              <div key={i} className={s.affix}>
                <small>{a.side}</small>
                <span>
                  {i < initial.affixes.length
                    ? a.name
                    : "+ " + history[i - initial.affixes.length].roll.text}
                </span>
              </div>
            ))}
            {history.length > 0 && (
              <>
                <h3>Steps taken</h3>
                {history.map((h, i) => (
                  <div key={i}>
                    {i +
                      1 +
                      ". " +
                      (h.omen ? h.omen + " + " : "") +
                      h.orb +
                      " → " +
                      h.roll.text}
                  </div>
                ))}
              </>
            )}
            <div className={s.chips}>
              <button
                disabled={!history.length}
                onClick={() => {
                  save({ goals, history: history.slice(0, -1) });
                }}
              >
                Undo last step
              </button>
              <button
                disabled={!history.length}
                onClick={() => {
                  save({ goals, history: [] });
                }}
              >
                Restart simulation
              </button>
            </div>
          </div>
          <div role="status">
            {plan.blocked.length > 0 && (
              <p>
                Some goals are blocked. Undo the last simulated roll or change
                your targets. Do not repeat the same action on a filled slot.
              </p>
            )}
            {goals.length > 0 && plan.done.length === goals.length && (
              <strong>All targets reached in this scenario.</strong>
            )}
          </div>
          {first && (
            <>
              <h3>Suggested route · if each roll hits</h3>
              {actions.map((step, i) => (
                <div className={s.material} key={step.roll.id}>
                  <Thumb src={image(step.orb)} />
                  <div>
                    <strong>
                      {i +
                        1 +
                        ". " +
                        (step.omen ? step.omen + " + " : "") +
                        step.orb +
                        " → " +
                        step.rarity}
                    </strong>
                    <small>{step.roll.side + " · " + step.roll.text}</small>
                  </div>
                </div>
              ))}
              <p>
                Keep existing modifiers. Use a free magic slot first, then
                upgrade when needed. A miss can block another goal. Recheck each
                result.
              </p>
              {omen && (
                <button
                  aria-pressed={guided}
                  onClick={() => {
                    save({ goals, history, useOmen: !guided });
                  }}
                >
                  <Thumb src={omen.image} />
                  {(guided ? "Remove " : "Use ") +
                    omen.name +
                    " · next step only"}
                </button>
              )}
              <label>
                Preview the next outcome
                <select
                  value={preview?.id ?? ""}
                  onChange={(e) => save({ ...draft, pick: e.target.value })}
                >
                  {options.map((m) => (
                    <option key={m.id} value={m.id}>
                      {(m.id === first.roll.id ? "Target · " : "") +
                        m.side +
                        " · ilvl " +
                        m.level +
                        " · " +
                        m.text}
                    </option>
                  ))}
                </select>
              </label>
              <div className={s.chips}>
                <button disabled={!preview} onClick={() => simulate(preview)}>
                  Apply preview
                </button>
                <button
                  disabled={!options.length}
                  onClick={() =>
                    simulate(
                      options[Math.floor(Math.random() * options.length)],
                    )
                  }
                >
                  Try random outcome
                </button>
              </div>
              <small>
                The preview lets you choose a possible tier. Random mode samples
                eligible tiers equally for practice. Neither predicts in-game
                odds. Omens limit the affix side only.
              </small>
            </>
          )}
          <h3>{"Material costs · " + (league || "No prices")}</h3>
          <strong>
            {amount(
              total,
              plan.blocked.length
                ? "Reachable steps only · "
                : "Used + remaining · ",
            )}
          </strong>
          {plan.blocked.length > 0 && (
            <p>
              Blocked targets are excluded. Undo a roll or change your plan.
            </p>
          )}
          <div className={s.duo}>
            {cost(history, "Used in simulation")}
            {actions.length === 0 && plan.blocked.length > 0 ? (
              <div className={s.ledger}>No route for the blocked targets.</div>
            ) : (
              cost(actions, "Remaining · one hit per target")
            )}
          </div>
          <small>
            Changing league reprices all steps at historical rates. Excludes the
            base and future retries. Removing a target keeps completed steps.
            Undo reverses the last step and its cost.
          </small>
        </>
      )}
    </section>
  );
}
