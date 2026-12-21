export function classPortraitKey(entry?: { name: string; image?: string }) {
  if (entry?.name === "Duelist") return "duelist-portrait";
  return entry?.image;
}
