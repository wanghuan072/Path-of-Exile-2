const slugs = {
  "grenade-gemling": "grenade-tactician",
  "spark-stormweaver": "ember-fusillade-stormweaver",
  "twister-huntress": "spear-spirit-walker",
};
export const mergedBuild = "/builds/skeletal-sniper-infernalist";
export function guideSlug(source) {
  const id = new URL(source).pathname.split("/").at(-1);
  return Object.hasOwn(slugs, id) ? slugs[id] : id;
}
export const buildRedirects = {
  [mergedBuild]: "/builds/guides/skeletal-sniper-infernalist",
  ...Object.fromEntries(
    Object.entries(slugs).map(([a, b]) => [
      "/builds/guides/" + a,
      "/builds/guides/" + b,
    ]),
  ),
};
