"use client";
import { useState } from "react";
type Chapter = { title: string; excerpts: string[] };
export function PatchTopics({
  version,
  initial,
}: {
  version: string;
  initial?: Chapter[];
}) {
  const [topics, setTopics] = useState(initial);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  async function load() {
    if (topics || status === "loading") return;
    setStatus("loading");
    try {
      const r = await fetch(
        "/api/patch-notes?version=" + encodeURIComponent(version),
      );
      if (!r.ok) throw Error();
      setTopics(await r.json());
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  }
  return (
    <details
      open={initial ? true : undefined}
      onToggle={(e) => {
        if (e.currentTarget.open) void load();
      }}
    >
      <summary>Patch notes by topic</summary>
      {!topics && (
        <noscript>
          <a href={"?patch=" + version + "#v-" + version}>Read topics</a>
        </noscript>
      )}
      {status === "loading" && <p role="status">Loading patch notes…</p>}
      {status === "error" && (
        <button type="button" onClick={load}>
          Could not load topics. Retry
        </button>
      )}
      {topics?.map(({ title, excerpts }, i) => (
        <details key={i}>
          <summary>{title}</summary>
          {excerpts.map((text, j) => (
            <p key={j}>{text}</p>
          ))}
        </details>
      ))}
    </details>
  );
}
