import type { Entry } from "./db";

export function modifierSearchText(entry: Pick<Entry,"name"|"aliases"|"body"|"props">) {
  const effect = entry.body.split("\n").filter(line => !line.includes("(raw)")).join(" ");
  const group = String(entry.props.Group).replace(/([a-z])([A-Z])/g,"$1 $2").replaceAll("_"," ");
  return [entry.name,...entry.aliases,effect,group].join(" ").toLowerCase();
}
