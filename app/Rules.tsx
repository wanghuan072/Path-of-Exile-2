"use client";
import { useState } from "react";
type Skill = { name: string; href: string; types: string };
export function Support({
  skills,
  allow,
  exclude,
}: {
  skills: Skill[];
  allow: string;
  exclude: string;
}) {
  const [id, set] = useState("");
  const skill = skills.find((e) => e.href === id);
  const types = new Set(skill?.types.split(", "));
  function check(rule: string, title: string) {
    if (!rule) return <p>{title} · No exported rule</p>;
    const complex = rule
      .split(" ")
      .some((t) => ["OR", "AND", "NOT"].includes(t));
    return (
      <p>
        {title} ·{" "}
        {complex
          ? "Compound rule requires review"
          : rule
              .split(" ")
              .map((t) => t + (types.has(t) ? " ✓ present" : " · not listed"))
              .join(", ")}
      </p>
    );
  }
  return (
    <div>
      <select
        aria-label="Check an active gem"
        value={id}
        onChange={(e) => set(e.target.value)}
      >
        <option value="">Choose an active gem</option>
        {skills.map((x) => (
          <option key={x.href} value={x.href}>
            {x.name}
          </option>
        ))}
      </select>
      {skill && (
        <>
          <p>
            <a href={skill.href}>{skill.name} ↗</a>
          </p>
          {check(allow, "Allowed types")}
          {check(exclude, "Excluded types")}
          <small>
            Check your other supports, socket limits and gem family restrictions
            in the game.
          </small>
        </>
      )}
    </div>
  );
}
export function History({
  rows,
  names,
  currencyId,
}: {
  rows: import("./market-data").Market[];
  names: Record<string, string>;
  currencyId: string;
}) {
  const [league, set] = useState(""),
    [pair, choose] = useState(""),
    [from, date] = useState("");
  const filtered = rows.filter(
    (r) =>
      (!league || r.league === league) &&
      (!pair || r.pair.join("|") === pair) &&
      (!from || r.hour * 1000 >= Date.parse(from)),
  );
  return (
    <>
      <select aria-label="League" onChange={(e) => set(e.target.value)}>
        <option value="">All leagues</option>
        {[...new Set(rows.map((r) => r.league))].map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
      <select aria-label="Pair" onChange={(e) => choose(e.target.value)}>
        <option value="">All pairs</option>
        {[...new Set(rows.map((r) => r.pair.join("|")))].map((x) => (
          <option key={x} value={x}>
            {x
              .split("|")
              .map((id) => names[id] ?? id)
              .join(" / ")}
          </option>
        ))}
      </select>
      <input
        type="date"
        aria-label="Since UTC"
        onChange={(e) => date(e.target.value)}
      />
      {!filtered.length ? (
        "No observations"
      ) : (
        <table>
          <thead>
            <tr>
              <th>Trade hour (UTC)</th>
              <th>League</th>
              <th>Volume by currency</th>
              <th>Implied historical rate</th>
              <th>Updated (UTC)</th>
            </tr>
          </thead>
          <tbody>
            {filtered
              .toSorted((a, b) => b.hour - a.hour)
              .slice(0, 100)
              .map((r) => {
                const first = r.pair.indexOf(currencyId);
                const second = 1 - first;
                const quote =
                  r.volumes[first] && r.volumes[second]
                    ? Number(
                        (r.volumes[second] / r.volumes[first]).toPrecision(6),
                      )
                    : 0;
                return (
                  <tr key={JSON.stringify([r.league, r.hour, r.pair])}>
                    <td>{new Date(r.hour * 1000).toISOString()}</td>
                    <td>{r.league}</td>
                    <td>
                      {r.pair.map((x, j) => (
                        <p key={j}>
                          {names[x] ?? x} · {r.volumes[j]}
                        </p>
                      ))}
                    </td>
                    <td>
                      {quote
                        ? `1 ${names[currencyId] ?? currencyId} = ${quote} ${names[r.pair[second]] ?? r.pair[second]}`
                        : "Unavailable"}
                    </td>
                    <td>{r.fetchedAt ?? "Unrecorded"}</td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      )}
    </>
  );
}
