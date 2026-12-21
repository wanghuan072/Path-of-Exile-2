import { db } from "./db";
import s from "./library.module.css";

export function TreeHelp() {
  return (
    <section className={s.panel}>
      <h2>How to plan a PoE 2 passive skill tree</h2>
      <p>
        Pick the portrait of your class to find its starting point. If you
        already have a character in mind, open the tree in game and check how
        many passive points you can spend. Enter that number under Point budget
        before planning a route. A path that works at the end of the campaign
        can be several levels out of reach in the act you are playing.
      </p>
      <h3>How much does a notable really cost?</h3>
      <p>
        Hover over a target to preview the path, then click it and check the
        change in your allocated points. Count the small passives along the way.
        If two routes end at the same notable, use Undo allocation and try the
        other approach. One route may take an extra point but supply the
        Dexterity you need for a bow or put you next to a useful defensive
        cluster.
      </p>
      <h3>When should I spend ascendancy points?</h3>
      <p>
        Choose an ascendancy to see its branch and track its points separately.
        Read the condition on each passive before you plan around it. A bonus to
        attacks will do little for a character dealing damage through spells.
        Compare the branches on the <a href="/classes">class pages</a> if you
        are still deciding which way to go.
      </p>
      <h3>Shared points or weapon set I and II?</h3>
      <p>
        Start with the passives you want on both sets. Leave a shared path to
        the areas where the two setups diverge. Switch to weapon set I for the
        first setup and II for the second. Check the counters for both sets,
        then switch back to Shared before extending the common path. If swapping
        weapons leaves you short of an attribute, check which set supplies it
        before you change your gear.
      </p>
      <h3>Can I keep two versions of a build?</h3>
      <p>
        Use Export build before changing your route. Save a campaign copy and a
        second copy for maps. Use Import build to reopen a saved plan. For a V7
        passive tree link, use Import V7. Check your starting class and
        allocated points after importing, especially if the tree version has
        changed.
      </p>
    </section>
  );
}

export function ClassHelp() {
  return (
    <section className={s.panel}>
      <h2>Compare Path of Exile 2 classes</h2>
      <p>
        Think about a boss fight where you have room for just one action before
        you need to move. Would you fire a shot, commit to a heavy swing, cast a
        spell or direct your minions? That choice tells you more about your
        first character than a ranking based on fully equipped builds.
      </p>
      <h3>Which class suits the way I play?</h3>
      <ul>
        {db()
          .list("classes")
          .map((c) => (
            <li key={c.id}>
              <a href={c.href}>{c.name}</a> · {c.type} ·{" "}
              {c.asc?.map((a) => a.name).join(" / ")}
            </li>
          ))}
      </ul>
      <h3>Ranger or Mercenary for ranged combat?</h3>
      <p>
        Try the Ranger if you like lining up shots. With{" "}
        <a href="/builds/ice-shot-deadeye">Ice Shot</a>, the first target
        determines where the cone of ice shards starts. If you prefer setting up
        attacks in advance, look at the{" "}
        <a href="/builds/guides/grenade-tactician">Grenade Tactician</a> and
        check the equipment used in the opening acts before committing to the
        build.
      </p>
      <h3>Warrior or Sorceress for a first character?</h3>
      <p>
        Rolling Slam carries the Warrior forward into a second impact. Leave
        space for the follow-through and watch where you will land. Arc lets the
        Sorceress pick a target from a distance and chain lightning through
        nearby enemies. Try each skill on a lone enemy as well as a pack. A
        quick clear can hide a weakness against bosses.
      </p>
      <h3>What should I compare before choosing an ascendancy?</h3>
      <p>
        Start with the skill you use most. Check its tags, then read the exact
        wording of the passives on each branch. For example, a Witch who
        commands Skeletal Snipers will want to know whether a bonus applies to
        minions or only to her own hits. Use the class comparison above to check
        starting attributes, then trace the first few points on the{" "}
        <a href="/skill-tree">passive tree</a>.
      </p>
    </section>
  );
}

export function DatabaseHelp() {
  return (
    <section className={s.panel}>
      <h2>How to use the Path of Exile 2 database</h2>
      <h3>Is this drop worth crafting?</h3>
      <p>
        Find the base in <a href="/database/items">Items</a>. Compare its
        requirements and defences with the piece you wear now. If you like the
        base, open <a href="/database/modifiers">Modifiers</a>, choose the slot
        and enter the item level shown on your drop. The level you need to equip
        an item and the item level used to check a modifier are different
        numbers.
      </p>
      <p>
        If you are looking for a named item such as Goldrim, open{" "}
        <a href="/database/unique-items">Unique Items</a>. Check the base name
        below the item, then inspect its modifiers. Two copies with the same
        name can have different rolls. Compare the actual values on the item
        before you trade.
      </p>
      <h3>Why does a support gem fail to work?</h3>
      <p>
        Read the action described by the active skill first. A skill can have
        several parts, such as the arrow and the shards created on impact by Ice
        Shot. Open the support gem and check which part it affects. Look for
        restrictions on what can be supported, then check the requirements on
        your character before changing the socket.
      </p>
      <h3>Where do I look for a particular drop?</h3>
      <p>
        For an act boss, use the{" "}
        <a href="/database/bosses/campaign">campaign list</a> to find the
        encounter by act. For a named reward in maps, check{" "}
        <a href="/database/bosses/endgame">endgame bosses</a> and read any
        conditions beside the drop. A listed reward may take more than one
        attempt.
      </p>
    </section>
  );
}
