const advice: Record<string, string[]> = {
  "Ice Shot": [
    "Aim at the front enemy in a narrow lane. The first hit sends shards into the enemies behind it. Try firing from the side of a scattered pack and watch where the shards travel. When you can line up a second row, a single shot reaches enemies you would otherwise have to target separately.",
    "Keep your old bow while you test a new one. Ice Shot converts part of the arrow’s physical damage to cold, so compare physical damage alongside added cold damage. Check the quiver separately. If you change both at once, you will have a harder time working out why a pack now takes an extra shot.",
    "Take Ice Shot into an open layout and a narrow corridor. In the open, move to put a nearby enemy between you and the pack. In the corridor, shoot down the lane before moving forward. Check Gathering Winds on the Deadeye branch and see how often you use a skill while repositioning.",
    "Time a lone boss separately from the approach. A fast clear through dense packs tells you little about a fight with no second row of targets. Compare your current supports on the same encounter, keeping the bow fixed. If you keep running dry, record how many shots you can fire before the first flask use.",
    "Bow and quiver",
    "Compare a normal arrow hit and the shard pattern before changing projectile supports. Check Dexterity after a jewellery swap and keep enough movement speed to line up the next shot.",
  ],
  "Rolling Slam": [
    "Begin at the near edge of a group. The first impact pushes enemies away and the follow-through moves you into the second hit. Practise changing your approach angle until the second slam lands where the enemies end up. Against a boss, wait for the end of its attack before committing to both swings.",
    "Try the next weapon on an enemy that survives the opening hit. Watch the stun bar and count how many attacks you can finish before you need to move. A bigger hit helps less if you have to abandon the second swing each time. Keep the old weapon until you have tested both parts of the attack.",
    "Use the edge of the first pack to judge how far the slam carries you. If the second impact takes you into another group, change your angle and work across the edge of the room. Check Ancestral Empowerment on the Titan branch. Its condition counts every second Slam skill you use yourself.",
    "Pick a boss with a clear recovery window. Watch whether the first hit builds enough stun to let you finish the next attack safely. If you lose most of your life on the approach, check armour and resistances first. If you arrive safely but miss the follow-through, work on attack timing before upgrading damage.",
    "Melee weapon and armour",
    "Check weapon requirements and attack speed. Keep Strength available for your next gem level and compare life and armour on the chest. Test your movement in boots before replacing them for a small damage gain.",
  ],
  Arc: [
    "Cast at a target near the middle of a loose pack and watch the lightning move between enemies. In a doorway, wait until a few monsters step through together. Then try the same cast on a rare enemy standing alone. This gives you a useful comparison before you choose between more coverage and a stronger hit.",
    "Keep an eye on mana during a long fight. A support that raises the cost of each cast can leave you waiting during the safest part of a boss encounter. Compare two setups over the same stretch of time. Count completed casts, then check your remaining mana before using a flask.",
    "Compare a normal cast with one that consumes a Lightning Infusion. Arc gains damage and additional chains when infused. Check whether your setup can supply an infusion before relying on that extra reach. If packs die quickly but rares stall your progress, repeat the test against a single target.",
    "Read both lines of Strike Twice before spending your ascendancy points. Two Shocks can affect a target at once, but each Shock you inflict has less magnitude. Watch a longer encounter to see how often two are active together. Keep a copy of your earlier tree so you can compare the same fight.",
    "Caster weapon and mana",
    "Look for modifiers that apply to lightning spells. Separate bonuses to attacks from bonuses to spells. Check mana recovery alongside cast speed and keep enough Intelligence for your active gem and supports.",
  ],
};
export function BuildAdvice({
  skill,
  stage,
}: {
  skill: string;
  stage: string;
}) {
  const a = advice[skill];
  if (!a) return null;
  const sections = [
    {
      key: "campaign",
      heading: skill + " in the campaign",
      body: a[0],
      extra: a[1],
    },
    { key: "early-maps", heading: "First maps", body: a[2] },
    { key: "endgame", heading: "Endgame boss checks", body: a[3] },
  ];
  return (
    <>
      {sections
        .sort((x, y) => Number(y.key === stage) - Number(x.key === stage))
        .map((x) => (
          <section key={x.key}>
            <h2>{x.heading}</h2>
            <p>{x.body}</p>
            {x.extra && <p>{x.extra}</p>}
          </section>
        ))}
      <h2 id="Gear">{a[4]}</h2>
      <p>{a[5]}</p>
      <p>
        For {stage.replace("-", " ")}, compare the{" "}
        <a href="/database/items">equipment base</a> first. Check the{" "}
        <a href="/database/modifiers">modifier pool</a> at the level of your
        drop. Before changing rings or an amulet, equip the replacement in town
        and check that every skill is still usable on both weapon sets.
      </p>
    </>
  );
}
export function SniperNotes() {
  return (
    <section>
      <h2>Setting up Skeletal Snipers</h2>
      <p>
        Activate Skeletal Sniper and check how much Spirit you have left after
        your other reservations. Swap one piece of gear at a time. If a sniper
        disappears, put the old item back and compare the Spirit available in
        each setup before replacing another slot.
      </p>
      <p>
        Let your snipers fire at range and use their gas arrow command when a
        group slows down or a boss stops moving. When you reach the Infernalist
        branch, inspect Loyal Hellhound for Summon Infernal Hound. Compare the{" "}
        <a href="/classes/witch">Witch ascendancy options</a> and plan your
        route on the <a href="/skill-tree">passive tree</a>.
      </p>
    </section>
  );
}

export function EndgameTransition({ id }: { id: string }) {
  switch (id) {
    case "cyclone-duelist":
      return (
        <section>
          <h2>Level with Charged Slash, then switch to Cyclone</h2>
          <p>
            Use Bloodied Blade and Charged Slash while levelling. The six setups
            below keep that route through early maps. Cyclone first becomes an
            option with a tier 7 gem at level 22. Check the Strength and
            Dexterity on your gem and equip a two-handed sword or two swords.
          </p>
          <p>
            Try a short channel in a familiar area. Check mana while moving and
            test a single rare enemy before changing supports or refunding
            passives. Keep Charged Slash available if you cannot sustain the
            channel. For the first full Cyclone setup, follow the{" "}
            <a href="/builds/guides/cyclone-duelist-endgame#stage-1">
              single-sword endgame transition
            </a>
            .
          </p>
        </section>
      );
    case "earthshatter-warbringer":
      return (
        <section>
          <h2>Movement with a two-handed mace</h2>
          <p>
            Open with Rolling Slam and Boneshatter. Once Earthshatter appears
            below, place spikes and use Infernal Cry to detonate them. Dodge out
            of danger between slams.
          </p>
          <p>
            Optional swap from level 6 · Shield Charge needs an armoured shield.
            To use it, put a one-handed weapon and an armoured shield in weapon
            set II, assign Shield Charge to that set and check that the skill
            lights up. Switch back to the maul for slams.
          </p>
        </section>
      );
    case "plant-oracle-druid":
      return (
        <section>
          <h2>Stay on the staff for your spell rotation</h2>
          <p>
            Cast Entangle in the path of a pack, then aim Volcano where enemies
            gather. Use dodge rolls to reposition and keep your spell weapon
            equipped.
          </p>
          <p>
            Optional swap from level 6 · Pounce requires a talisman for the
            werewolf form. Equip one in weapon set II and assign Pounce to that
            set. Check the gem requirements before relying on the leap. Return
            to the staff before casting your main spells.
          </p>
        </section>
      );
    case "trap-shadow-infiltrator-endgame":
      return (
        <section>
          <h2>One endgame loadout</h2>
          <p>
            Shrapnel Trap, Cluster Trap, Contingency Plan and Despair share the
            same equipment here. The Masterwork Trap base requires level 78, 86
            Dexterity and 100 Intelligence. Check those requirements before
            replacing your current trap. Test a pack and an isolated target
            before replacing gear. Compare one skill change at a time while
            watching your available Spirit.
          </p>
        </section>
      );
    case "cyclone-duelist-endgame":
      return (
        <section>
          <h2>Moving from one sword to two</h2>
          <p>
            Coming from the{" "}
            <a href="/builds/guides/cyclone-duelist">
              Charged Slash levelling route
            </a>
            ? Start with a single Hungering Longsword. It is a two-handed sword.
            Read the <a href="#stage-2">dual-wield requirements</a> before
            buying a second one. Compare both setups on the same route before
            changing your helmet. The final setup also replaces the Warmonger
            Greathelm with Blood Price and the Ornate Plate with an Abyssal
            Cuirass. Check which resistances those two swaps would cost you
            together.
          </p>
          <p>
            Keep Cyclone and Engage on familiar keys while you try the new
            setup. Check the skill bar after the switch. Blood Rage appears in
            the earlier setup and Berserk in the later one. Test the new
            rotation against one tough enemy before taking it into a crowded
            map.
          </p>
        </section>
      );
    case "essence-drain-contagion-lich-endgame":
      return (
        <section>
          <h2>Before switching to Low Life</h2>
          <p>
            Tasalian Focus needs level 80 and 115 Intelligence. Use a lower
            focus until then. Check the damage bypassing energy shield on
            Atziri’s Disdain before lowering life. The second helmet is a
            separate mana conversion option, not a complete Low Life setup.
          </p>
          <p>
            Essence Drain, Contagion and Dark Effigy remain in both setups. The
            wand and focus do not grant Sigil of Power. Use a Chiming Staff in
            set II if you want the sigil. Check your defences when the focus is
            unequipped. Still in the acts? Start with the{" "}
            <a href="/builds/guides/essence-drain-contagion-lich">
              campaign progression
            </a>
            .
          </p>
        </section>
      );
    case "spark-stormweaver-endgame":
      return (
        <section>
          <h2>When to add Comet to Spark</h2>
          <p>
            Try the Spark stage before fitting the trigger setup. Check how
            often you can cast while moving through a map and how much mana
            remains after a long fight. Keep Mana Tempest and Mana Remnants in
            the same positions on your skill bar so you can compare the two
            stages without also learning a new layout.
          </p>
          <p>
            The second stage lists Cast on Elemental Ailment where the first
            uses Flame Wall. Read the trigger conditions in the{" "}
            <a rel="nofollow" href="/database/skill-gems?q=Cast+on+Elemental+Ailment">
              skill description
            </a>
            . Check the spell in the trigger socket before testing on a single
            target. If you plan to use Comet, confirm it is equipped. If it
            rarely triggers on the boss, check the ailments you actually inflict
            before spending currency on another weapon.
          </p>
        </section>
      );
    default:
      return null;
  }
}
