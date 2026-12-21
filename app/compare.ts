export type Values = Record<string, number>;
export function compareItems(a: Values, b: Values) {
  return Object.keys({ ...a, ...b })
    .map((stat) => ({
      stat,
      a: a[stat] ?? null,
      b: b[stat] ?? null,
      delta:
        Number.isFinite(a[stat]) && Number.isFinite(b[stat])
          ? Number((b[stat] - a[stat]).toFixed(5))
          : null,
      unit: /resistance|%/i.test(stat) ? "pp" : "",
    }))
    .filter((x) => x.delta !== 0);
}
