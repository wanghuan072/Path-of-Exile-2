import type { ReactNode } from "react";
import { db, type Entry } from "./db";
import { classPortraitKey } from "./class-portraits";
import {
  buildGuideIdentity,
  findLibraryEntry,
  guideSlug,
  library,
  stageId,
} from "./library-data";
import { publicHref } from "./catalog-links";
import { EntityArtwork } from "./EntityArtwork";
import type { Guide } from "./build-rules";
import s from "./ClassGuide.module.css";

// Editorial comparisons based on the linked guides and exported notable effects.
const styles: Record<string, string> = {
  Warrior:
    "Start with Warrior if you enjoy committing to a heavy swing. Try Rolling Slam for a moving attack, then compare the cost of investing in slam damage with the protection you can get from armour, shields or totems.",
  Ranger:
    "Try Ranger if you like lining up shots from a distance. The Lightning Arrow route pairs a projectile attack with Lightning Rod. Your first big choice is whether to invest in extra projectiles and speed or build around poison and flask effects.",
  Witch:
    "Decide who will deal the damage. Skeletal Sniper puts a minion at the centre of your setup, while the Essence Drain guide pairs two spells. If you prefer casting directly, check what Blood Mage asks you to spend on each cast.",
  Sorceress:
    "Try Spark or Flame Wall to get a feel for elemental casting. When comparing ascendancies, consider whether you want to stack shock effects, repeat spells or rely on mana to absorb elemental hits.",
  Monk: "Start with the quarterstaff route if you like following up close-range hits with Tempest Bell. For a very different approach, compare the Poisonburst Arrow guide. Check which damage types your leech and extra damage bonuses actually cover.",
  Duelist:
    "The Cyclone guide starts with Bloodied Blade and Charged Slash. Look at when Cyclone enters the setup before planning your first weapon. Compare Warband skills with Knight’s Valour and Glory options.",
  Mercenary:
    "Try alternating explosive, gas and flash grenades. Tactician offers ways to support allies, Witchhunter changes how you approach enemy defences, and Gemling Legionnaire rewards planning your gems together.",
  Huntress:
    "Try the spear route to switch between attacking from range and moving out of danger with Disengage. Compare bonuses to your own weapon attacks with benefits for companions or jewellery.",
  Shadow:
    "Choose between a dagger setup with Viper Strike and a trap setup with Freezing Trap. Both have Infiltrator guides, so compare their opening weapons and skill changes before committing to a route.",
  Druid:
    "The Plant Oracle route opens with Entangle and Volcano. Compare how Oracle changes your passive choices with how Shaman connects Rage to spell damage. Check both attack and spell bonuses near your starting point.",
};
const choices: Record<string, [string, string, string]> = {
  Titan: [
    "Boost your slams and build up life",
    "Ancestral Empowerment",
    "Mysterious Lineage",
  ],
  Warbringer: [
    "Block with a shield or share hits with a totem",
    "Renly's Training",
    "Wooden Wall",
  ],
  "Smith of Kitava": [
    "Build around a normal body armour",
    "Smith's Masterwork",
    "Leather Bindings",
  ],
  Deadeye: [
    "Fire more projectiles and gain Tailwind",
    "Endless Munitions",
    "Gathering Winds",
  ],
  Pathfinder: [
    "Stack poison or sustain life flask effects",
    "Overwhelming Toxicity",
    "Enduring Elixirs",
  ],
  Infernalist: [
    "Summon and expand your pack of hounds",
    "Loyal Hellhound",
    "Loyal Pack",
  ],
  "Blood Mage": [
    "Spend life on skills and leech it back with spells",
    "Sanguimancy",
    "Vitality Siphon",
  ],
  Lich: [
    "Keep curses active and exploit cursed kills",
    "Incessant Cacophony",
    "Rupture the Soul",
  ],
  "Master at Arms": [
    "Learn skills from a Warband",
    "Warband: Training",
    "Lessons in War",
  ],
  Knight: [
    "Generate Valour and Glory in combat",
    "Honourbound",
    "Lead the Crusade",
  ],
  Assassin: [
    "Take on contracts and mark targets",
    "Prospero's Blade",
    "Marked for Death",
  ],
  Infiltrator: [
    "Use Shades and Blind to survive hits",
    "Perfect Crime",
    "Stolen Sight",
  ],
  Stormweaver: [
    "Stack shocks and trigger storms with spell crits",
    "Strike Twice",
    "Tempest Caller",
  ],
  Chronomancer: [
    "Repeat casts and gain Temporal Rift",
    "Now and Again",
    "Footprints in the Sand",
  ],
  "Disciple of Varashta": [
    "Spend mana on defence and pair a staff with a Focus",
    "Varashta's Intuition",
    "Instruments of Power",
  ],
  Amazon: [
    "Turn accuracy into critical chance and damage",
    "Critical Strike",
    "Penetrate",
  ],
  "Spirit Walker": [
    "Empower companions and tame unique beasts",
    "The Mórrigan's Balance",
    "The Natural Order",
  ],
  Ritualist: [
    "Add a ring slot and improve jewellery bonuses",
    "Unfurled Finger",
    "Mystic Attunement",
  ],
  Tactician: [
    "Support allies with totems and attack bonuses",
    "Strategic Embankments",
    "Watch How I Do It",
  ],
  Witchhunter: [
    "Specialise weapon sets or trigger explosions on kill",
    "Weapon Master",
    "Zealous Inquisition",
  ],
  "Gemling Legionnaire": [
    "Plan around gem quality and attributes",
    "Advanced Thaumaturgy",
    "Adaptive Capability",
  ],
  "Martial Artist": [
    "Explore Hollow techniques and rune tattoos",
    "Hollow Form Technique",
    "Runic Meridians",
  ],
  Invoker: [
    "Add lightning or cold damage to your hits",
    "I am the Thunder...",
    "I am the Blizzard...",
  ],
  "Acolyte of Chayula": [
    "Leech from chaos damage and use Void Illusion",
    "Sap of Nightmares",
    "Grasp of the Void",
  ],
  Oracle: [
    "Plan around keystones and mana protection",
    "Entwined Realities",
    "Harmony Within",
  ],
  Shaman: [
    "Sustain Rage and use it to scale spells",
    "Furious Wellspring",
    "Druidic Champion",
  ],
};

function progression(guide: Guide) {
  const href = "/builds/guides/" + guideSlug(guide.source);
  return (
    <article className={s.build} key={href}>
      <header>
        <h3>
          <a href={href}>{guide.title} ↗</a>
        </h3>
        <small>{guide.stages.length} stages</small>
      </header>
      {guide.stages.map((stage, i) => {
        const before = guide.stages[i - 1];
        const added = stage.skills.filter(
          (name) => !before?.skills.includes(name),
        );
        const gear = stage.gear.filter((item) =>
          /, (Weapon [12]|Body Armour)$/.test(item),
        );
        return (
          <div className={s.step} key={i}>
            <a href={href + "#" + stageId(i)}>{stage.stage} ↗</a>
            <div>
              <small>
                {!before
                  ? "Opening skills"
                  : added.length
                    ? "Skills added"
                    : "Skill setup"}
              </small>
              {(added.length ? added : stage.skills).join(" · ")}
            </div>
            {gear.length > 0 && (
              <div>
                <small>Weapons & body armour</small>
                {gear.map((item, j) => {
                  const name = item.slice(0, item.lastIndexOf(", "));
                  const entry = findLibraryEntry(name, "items");
                  return (
                    <span key={item}>
                      {j > 0 && " · "}
                      {entry ? (
                        <a
                          rel="nofollow"
                          href={publicHref(entry.href, entry.name)}
                        >
                          {name}
                        </a>
                      ) : (
                        name
                      )}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </article>
  );
}

export function ClassGuide({
  entry,
  builds,
  map,
}: {
  entry: Entry;
  builds: Entry[];
  map: ReactNode;
}) {
  const a = db();
  const branches = a.ascendancies(entry);
  const guides = library()
    .guides.filter((g) => buildGuideIdentity(g).cls?.id === entry.id)
    .sort(
      (x, y) =>
        Number(y.stages[0]?.stage === "Act 1") -
        Number(x.stages[0]?.stage === "Act 1"),
    );
  const skills = new Map<string, { skill: Entry; origin: string }>();
  for (const guide of guides)
    for (const stage of guide.stages)
      for (const name of stage.skills) {
        const skill = findLibraryEntry(name, "skill-gems");
        if (skill && !skills.has(skill.id))
          skills.set(skill.id, {
            skill,
            origin: guide.title + " · " + stage.stage,
          });
      }
  for (const build of builds)
    for (const skill of a.linked(build.links))
      if (skill.kind === "skill-gems" && !skills.has(skill.id))
        skills.set(skill.id, { skill, origin: build.name });
  const start = a.nodes.find((node) => node.id === entry.node);
  const neighbours = a.nodes.filter(
    (node) => start?.edges.includes(node.id) && node.body && !node.branch,
  );
  const art = classPortraitKey(entry);
  const sections = [
    ["branches", "Ascendancies"],
    ...(skills.size ? [["skills", "Skills"]] : []),
    ...(guides.length || builds.length ? [["paths", "Build progression"]] : []),
    ["start", "Starting passives"],
  ];
  function skillCard({ skill, origin }: { skill: Entry; origin: string }) {
    const supports = a
      .linked(skill.links)
      .filter((g) => g.kind === "support-gems");
    return (
      <article key={skill.id}>
        <a
          className={s.gem}
          rel="nofollow"
          href={publicHref(skill.href, skill.name)}
        >
          <EntityArtwork id={skill.id} />
          <span>
            {skill.name}
            <small>{origin}</small>
          </span>
        </a>
        <p>{skill.body.split("\n")[0]}</p>
        {supports.length > 0 && (
          <details>
            <summary>Suggested supports ({supports.length})</summary>
            <div className={s.links}>
              {supports.map((g) => (
                <form key={g.id} action="/database/support-gems" method="get">
                  <button type="submit" name="q" value={g.name}>
                    {g.name}
                  </button>
                </form>
              ))}
            </div>
          </details>
        )}
      </article>
    );
  }
  const cards = [...skills.values()];
  return (
    <div className={s.guide}>
      <section className={s.intro}>
        {art && (
          <div
            className={s.portrait}
            style={{ backgroundImage: "url(/images/" + art + ".webp)" }}
          />
        )}
        <div>
          <small>Playstyle · {entry.type}</small>
          <h2>Playing the {entry.name}</h2>
          <p>{styles[entry.name]}</p>
          <dl aria-label="Starting attributes and resources">
            {["Strength", "Dexterity", "Intelligence", "Life", "Mana"].map(
              (key) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>{entry.props[key]}</dd>
                </div>
              ),
            )}
          </dl>
        </div>
      </section>
      <nav aria-label="Class sections">
        {sections.map(([id, label]) => (
          <a key={id} href={"#" + id}>
            {label}
          </a>
        ))}
      </nav>
      <h2 id="branches">Choose an ascendancy</h2>
      <div className={s.branches}>
        {branches.map((branch) => {
          const choice = choices[branch.name];
          const notable = branch.passives.filter(
            (n) => n.type === "Notable" && n.body,
          );
          const picks = [
            ...new Set([
              ...(choice?.slice(1) ?? []).flatMap((name) =>
                notable.filter((p) => p.name === name),
              ),
              ...notable,
            ]),
          ].slice(0, 2);
          const rest = branch.passives
            .filter((n) => !picks.includes(n))
            .sort(
              (a, b) =>
                Number(b.type === "Notable") - Number(a.type === "Notable"),
            );
          function passive(n: Entry) {
            return (
              <div className={s.passive} key={n.id}>
                <a rel="nofollow" href={n.href}>
                  {n.name}
                </a>
                {n.body && <p>{n.body.replace(/[{}]/g, "")}</p>}
              </div>
            );
          }
          return (
            <article key={branch.id}>
              <h3>{branch.name}</h3>
              {choice && picks.length > 0 && (
                <p className={s.focus}>{choice[0]}</p>
              )}
              {picks.map(passive)}
              {rest.length > 0 && (
                <details>
                  <summary>More passives ({rest.length})</summary>
                  {rest.map(passive)}
                </details>
              )}
              {!branch.passives.length && (
                <p>
                  Passive effects are not available for this ascendancy yet.
                </p>
              )}
              {guides
                .filter((g) => buildGuideIdentity(g).ascendancy === branch.name)
                .map((g) => (
                  <a
                    className={s.route}
                    key={g.source}
                    href={"/builds/guides/" + guideSlug(g.source)}
                  >
                    {g.title} ↗
                  </a>
                ))}
            </article>
          );
        })}
      </div>
      {cards.length > 0 && (
        <>
          <h2 id="skills">Skills in {entry.name} builds</h2>
          <p>
            Each skill shows a guide and the stage where it first appears in
            that guide. Check support requirements against your setup.
          </p>
          <div className={s.skills}>{cards.slice(0, 6).map(skillCard)}</div>
          {cards.length > 6 && (
            <details className={s.more}>
              <summary>Show {cards.length - 6} more skills</summary>
              <div className={s.skills}>{cards.slice(6).map(skillCard)}</div>
            </details>
          )}
        </>
      )}
      {(guides.length > 0 || builds.length > 0) && (
        <>
          <h2 id="paths">Build progression</h2>
          {guides.length > 0 && (
            <p>
              Select a stage for the full equipment list and upgrade priorities.
              These are example loadouts.
            </p>
          )}
          {guides.map(progression)}
          {builds.length > 0 && (
            <div className={s.links}>
              {builds.map((b) => (
                <a key={b.id} href={b.href}>
                  {b.name} ↗
                </a>
              ))}
            </div>
          )}
        </>
      )}
      <section id="start">
        {map}
        {neighbours.length > 0 && (
          <div className={s.neighbours}>
            {neighbours.map((n) => (
              <a key={n.id} rel="nofollow" href={"/skill-tree?node=" + n.id}>
                <small>Adjacent passive ↗</small>
                {n.body}
              </a>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
