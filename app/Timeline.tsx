import { publicHref } from "./catalog-links";
import { PatchTopics } from "./PatchTopics";
import { db } from "./db";
import { library } from "./library-data";
import s from "./timeline.module.css";

// GGG community post IDs and UTC publication dates, checked against /en/community/patch-notes/top.
export const archive: Record<
  string,
  { published: string; title: string; fixes: [number, string, string][] }
> = {
  "1.0.0c": {
    published: "2026-12-17",
    title: "Recruitment, map rewards & reforging",
    fixes: [
      [
        15409,
        "2026-12-18",
        "Dying to the map boss no longer brings back invading Citadel bosses. The minimum enemy army power in endgame is now 1,800.",
      ],
      [
        15301,
        "2026-12-18",
        "Cyclone now respects chilled ground. Flask charges are granted between phases of the Act 6 finale.",
      ],
      [
        13854,
        "2026-12-17",
        "Fixed disappearing textures on consoles and lower-spec PCs.",
      ],
      [
        13417,
        "2026-12-17",
        "Blocking can no longer prevent the self-damage from Melting Maelstrom.",
      ],
      [
        13080,
        "2026-12-17",
        "Resolved an instance crash introduced with this patch.",
      ],
    ],
  },
  "1.0.0b": {
    published: "2026-12-14",
    title: "Conquerors missions & skill fixes",
    fixes: [
      [
        10735,
        "2026-12-15",
        "Burning Monolith completion now registers correctly on the Atlas in a previously failing case.",
      ],
      [
        9380,
        "2026-12-15",
        "Only troops serving in your army benefit from the Vampiric property.",
      ],
      [
        8957,
        "2026-12-15",
        "Respawn after a death to retry a Conquerors battle in an endgame map.",
      ],
    ],
  },
  "1.0.0": {
    published: "2026-12-08",
    title: "Full release · Conquerors of Wraeclast",
    fixes: [
      [
        7232,
        "2026-12-14",
        "Copied projectiles from Blazing Vortex and Tornado Shot no longer deal damage on their return.",
      ],
      [
        6360,
        "2026-12-13",
        "Equipping Pale Sovereign’s Demand no longer triggers an instance crash.",
      ],
      [
        4505,
        "2026-12-13",
        "Lightning Slam from the Gemling Mage deals 75% less damage.",
      ],
      [
        4349,
        "2026-12-13",
        "Ailith now grants the ability needed to burn through Breach Hive walls.",
      ],
      [
        2941,
        "2026-12-12",
        "Corrected attacks that could not be dodged during the Lumerius and final Act 6 encounters.",
      ],
      [
        2895,
        "2026-12-12",
        "Several attacks in the second phase of the Lumerius fight deal less damage.",
      ],
      [2591, "2026-12-12", "Earthquake aftershocks deal damage again."],
      [
        2301,
        "2026-12-12",
        "Removed stray Conquerors recruitment notifications from Standard and Early Access.",
      ],
      [
        1956,
        "2026-12-11",
        "Resolved two client crashes and four instance crashes.",
      ],
    ],
  },
};
export const formatPatchDate = (v: string) =>
  new Date(v + "T00:00:00Z").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
export function Timeline({
  notes,
  selected,
}: {
  selected?: string;
  notes: Record<string, string[]>;
}) {
  const patches = [...library().patches].sort(([a], [b]) =>
    b.localeCompare(a, "en", { numeric: true }),
  );
  const earlier = db()
    .list("updates")
    .filter((x) => !library().patches.has(x.patch))
    .sort((a, b) =>
      String(b.props.Published).localeCompare(String(a.props.Published)),
    );
  return (
    <div className={s.history}>
      <header>
        <small>Path of Exile 2　 ◆　 Update archive</small>
        <h1>Path of Exile 2 Patch Notes</h1>
        <p>
          Balance changes, new content and fixes by version. Dates are shown in
          UTC.
        </p>
        <nav aria-label="Jump to version">
          {patches.map(([v]) => (
            <a key={v} href={"#v-" + v}>
              {v}
            </a>
          ))}
          {earlier.length > 0 && (
            <a href={"#v-" + earlier[0].patch}>Earlier updates</a>
          )}
        </nav>
      </header>
      <ol>
        {patches.map(([version, chapters], index) => {
          const entry = archive[version],
            fixes = entry?.fixes || [];
          return (
            <li key={version} id={"v-" + version}>
              <aside>
                <strong>{version}</strong>
                {entry && (
                  <time dateTime={entry.published}>
                    {formatPatchDate(entry.published)}
                  </time>
                )}
              </aside>
              <article>
                <small>
                  {index === 0
                    ? "Latest version"
                    : version === "1.0.0"
                      ? "Content update"
                      : "Patch"}
                  　 /　{chapters.length} sections
                </small>
                <h2>{entry?.title || "Patch " + version}</h2>
                <ul>
                  {(
                    notes[version] || chapters.slice(0, 3).map((c) => c.title)
                  ).map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
                <PatchTopics
                  version={version}
                  initial={
                    selected === version
                      ? chapters.map(({ title, excerpts }) => ({
                          title,
                          excerpts,
                        }))
                      : undefined
                  }
                />
                {fixes.length > 0 && (
                  <details open={index === 0}>
                    <summary>Hotfixes · {fixes.length}</summary>
                    {fixes.map(([post, day, text], i) => (
                      <div key={post}>
                        <b>
                          Hotfix {fixes.length - i}
                          <time dateTime={day}>{formatPatchDate(day)}</time>
                        </b>
                        <span>{text}</span>
                        {db()
                          .list("skill-gems")
                          .filter(
                            (e) =>
                              e.name.length > 4 &&
                              text.includes(e.name) &&
                              text
                                .split(e.name)
                                .some(
                                  (_, i, a) =>
                                    i < a.length - 1 &&
                                    !/[a-zA-Z]$/.test(a[i]) &&
                                    !/^[a-zA-Z]/.test(a[i + 1]),
                                ),
                          )
                          .map((e) => (
                            <a
                              key={e.id}
                              rel={publicHref(e.href, e.name).includes("?") ? "nofollow" : undefined}
                              href={publicHref(e.href, e.name) + "#inspect"}
                            >
                              View {e.name} ↗{" "}
                            </a>
                          ))}
                      </div>
                    ))}
                  </details>
                )}
              </article>
            </li>
          );
        })}
        {earlier.map((x) => (
          <li key={x.id} id={"v-" + x.patch}>
            <aside>
              <strong>{x.patch}</strong>
              {x.props.Published && (
                <time>{formatPatchDate(String(x.props.Published))}</time>
              )}
            </aside>
            <article>
              <small>Archive</small>
              <h2>{x.name}</h2>
              <p>{x.body}</p>
            </article>
          </li>
        ))}
      </ol>
    </div>
  );
}
