// Reveal complete words, emphasis and reference groups. Never persist a prefix.
export function revealStops(text: string) {
  const stops: number[] = [];
  for (const match of text.matchAll(/\*\*[^*\n]+\*\*[.,!?;:]*\s*|\S+\s*/g)) {
    if (!/^(?:#{1,6}|[-*•]|\d+[.)])\s+$/.test(match[0]))
      stops.push(match.index + match[0].length);
  }
  return stops;
}

export function revealEnd(stops: number[], elapsedMs: number) {
  const duration = Math.min(6500, Math.max(420, stops.length * 24));
  if (elapsedMs >= duration) return;
  return stops[Math.floor((elapsedMs / duration) * stops.length)];
}
