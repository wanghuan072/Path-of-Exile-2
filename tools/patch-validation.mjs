// Brief hotfixes must have a complete sentence corroborated by the same feed card.
export function validShortHotfix(sections, card) {
  if (!card || sections.length !== 1) return false;
  const [{ title, blocks }] = sections;
  const normalize = (value) => value.replace(/\s+/g, " ").trim();
  const body = normalize(blocks.join(" "));
  const heading = normalize(title);
  if (!/\bHotfix(?:\s+\d+)?$/i.test(heading) || !/^[A-Z].{8,}[.!?]$/.test(body))
    return false;
  const summary = normalize(card).split(" Patch Notes Posted by ")[0];
  return summary.startsWith(heading + " ") && summary.endsWith(" " + body);
}
