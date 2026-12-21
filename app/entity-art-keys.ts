export const pinnacleArtId = (slug: string) => "pinnacle:" + slug;

export const campaignArtId = (act: number, name: string, location: string) =>
  ["campaign", act, name, location].join(":");

export const campaignAreaArtId = (act: number, name: string) =>
  ["campaign-area", act, name].join(":");

export const atlasArtId = (name: string) => "atlas:" + name;
