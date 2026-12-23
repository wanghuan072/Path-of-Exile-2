import s from "./tools.module.css";
const guides: Record<string, string[]> = {
  "/tools": [
    "Choose a tool",
    "Use the two tools above to check crafting options or plan an amulet anoint. Every tool works without a game clipboard.",
    "Choose a card to start. You can switch tools with the tabs above each workspace. Visit Market for currency prices and conversions.",
  ],
  "/tools/item-analyzer": [
    "Check a craft before spending currency",
    "Start with an example or choose a base in Database → Items → Base Rankings. A blank base is a hypothetical normal item. Set its item level to match the one you plan to use.",
    "Choose an upgrade and a modifier. Check whether the item level, available slots and existing modifier groups allow it. A possible roll is never guaranteed. After each craft, copy the updated item and check again.",
    "Add one or more targets in Plan a craft. Apply a preview to explore a possible result or try a random outcome. Costs reflect the selected league and simulated materials. Restart or undo to compare scenarios before spending anything.",
    "For owned gear, hover the item in the English client, press Ctrl + Alt + C and choose Paste from game. Select an effect to check the next step. Use as Weapon A or B sends a weapon to DPS comparison and keeps the opposite slot. Ask AI opens a draft for review. Special crafting methods and market resale values are not assessed.",
    "Compare gear checks two items of the same type. Choose your priority and review lost stats. Materials are filtered by equipment type, rarity and target. Runes need a compatible socket. A prefix or suffix omen does not guarantee a specific modifier.",
    "Compare weapon DPS uses displayed damage and attack speed. It excludes skills, critical hits, character bonuses and crossbow reloads. Try both example weapons to see the difference.",
  ],
  "/tools/anoint-calculator": [
    "Plan an amulet anoint",
    "Find a passive and its three Liquid Emotions before using your materials. The order matters, even when the bottles are the same.",
    "Choose an effect or open Search & prices to find a passive. Use this recipe loads its bottles in order. To work backwards, tap three bottles or adjust individual slots. Switching between search, categories and bottles clears the previous filter.",
    "My materials ignores order. Add each bottle you own, including repeats. Include one missing shows which bottle to buy and its estimated cost. Use this recipe restores the exact order.",
    "Select your league and price unit under Search & prices. Cheapest first sorts known costs before unpriced recipes. Estimates include all three bottles and may use indirect exchange rates. Anoint-only passives have no tree link.",
  ],
  waystone: [
    "Decide what to check before opening a map",
    "Review effects that could threaten your build. Avoid means a high priority to check. Watch means a potential concern. Unrated means the rule set did not recognise a line.",
    "Choose a build and tap each effect on the Waystone. Check overlapping risks, then compare the warnings with your resistances, recovery and defences. Tap again to remove an effect.",
    "Personal rules saves your build and phrases in this browser. Click a saved name to load it. Review the original warnings before relying on personal ratings.",
    "For a full check, hover one identified English Waystone, press Ctrl + C and choose Paste from game. Add comma-separated words to flag personal risks. These rules cannot guarantee a safe run.",
  ],
  "/market": [
    "Estimate a trade or value a basket",
    "The board uses completed transactions in your selected league. Each price is the ratio of traded amounts over the latest available 24 hours. Change compares the previous 24 hours. These are historical estimates, not live offers.",
    "Choose a price unit and tap a currency to open its converter. Pick a quick quantity or enter your own, then add it to your basket. Swap the pair to see the reverse rate.",
    "Open a pair to switch between seven daily or eight six-hour periods. Volume counts direct trades in the source currency. Gaps indicate missing trades. Indirect quotes use one intermediate currency. Thin markets can distort the result.",
  ],
};
export function Guide({ path }: { path: string }) {
  const [title, ...copy] = guides[path] ?? guides["/tools"];
  return (
    <section className={s.guide}>
      <div className={s.kicker}>How to use</div>
      <h2>{title}</h2>
      {copy.map((p, i) => (
        <p key={i}>{p}</p>
      ))}
    </section>
  );
}
