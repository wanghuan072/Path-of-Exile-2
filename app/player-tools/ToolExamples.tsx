import s from "./tools.module.css";

export function ToolExamples() {
  return (
    <section className={s.guide}>
      <h2>Two upgrades to check before spending currency</h2>
      <h3>Can I finish this pair of boots?</h3>
      <p>
        You find boots with better movement speed, but your old pair supplies
        cold resistance. Take off the old boots in town and check your character
        panel. If you have 58% cold resistance and want to reach 75%, the new
        pair needs to cover a gap of 17 percentage points. Write down that
        number before looking at the best possible roll.
      </p>
      <p>
        Open the <a href="/tools/item-analyzer">Crafting Assistant</a>. Hover
        the boots in the English game client, press Ctrl + Alt + C and choose
        Paste from game. Check the item level and rarity, then select the
        resistance you want. Look at the available slots and the eligible
        modifiers. A spare prefix will not help if the effect needs a suffix.
        Even an eligible roll can land below your target.
      </p>
      <p>
        Try a preview and compare the result with the equipped boots. Would the
        swap still work if you rolled the minimum value? If it would leave you
        short, look for a second place to cover the difference. The{" "}
        <a href="/guides/poe-2-craft-or-buy">ring upgrade walkthrough</a> shows
        how to include that second purchase in your budget.
      </p>
      <h3>Which amulet recipe can I afford?</h3>
      <p>
        Open the <a href="/tools/anoint-calculator">Anoint Calculator</a> and
        search for a passive by name. For example, look up Cataclysm and choose
        Use this recipe. Read the three Liquid Emotions in order. Check whether
        the effect applies to the skill you actually use before you price the
        ingredients.
      </p>
      <p>
        If you already have several bottles, switch to My materials and enter
        each one, including duplicates. Select Include one missing to find
        recipes within a single purchase. Check the missing bottle against your
        league on the <a href="/market">currency market</a>. A recipe with a
        higher total value can cost less to finish today if you own its
        expensive ingredients.
      </p>
      <h3>Can I try the tools without an item?</h3>
      <p>
        Yes. Start with a sample or a blank base in the crafting tool. The
        example gives you a way to compare outcomes without spending anything in
        game. For anoints, browse by effect before adding any materials.
      </p>
      <h3>Why do the same three bottles give a different result?</h3>
      <p>
        The inventory search ignores order when checking what you own. The
        recipe itself uses an exact sequence. Load it again and compare each
        slot from left to right, especially when two bottles look alike.
      </p>
      <h3>What if a price is missing?</h3>
      <p>
        Leave that ingredient in your budget as an unknown cost. Check the
        league and price unit first. If there is no recent exchange rate,
        confirm the cost in game before deciding between recipes. Save enough
        currency for your{" "}
        <a href="/guides/poe-2-endgame-atlas-waystones">first maps</a> if you
        are just finishing the campaign.
      </p>
    </section>
  );
}
