"use client";
import { useState } from "react";
export function BaseChoice({
  rows,
  value,
}: {
  rows: [string, string][];
  value?: string;
}) {
  return (
    <label>
      Base
      <select name="base" defaultValue={value || ""}>
        <option value="">Choose base</option>
        {rows.map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
export function SlotLinks({ slots, name }: { slots: string[]; name: string }) {
  const [all, setAll] = useState(false);
  return (
    <>
      {(all ? slots : slots.slice(0, 3)).map((t) => (
        <a
          key={t}
          href={
            "/database/modifiers?" + new URLSearchParams({ slot: t, q: name })
          }
        >
          {t.replace(/([a-z])([A-Z])/g, "$1 $2").replaceAll("_", " ")}{" "}
        </a>
      ))}
      {slots.length > 3 && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Show fewer" : "+" + (slots.length - 3) + " slots"}
        </button>
      )}
    </>
  );
}
