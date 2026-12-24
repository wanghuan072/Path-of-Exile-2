import { db } from "../../db";
import { artworkLookup } from "../../EntityArtwork";

// Public lookup only. Conversation text is matched on the device.
export function GET() {
  const skills = [];
  const entityImage = artworkLookup();
  for (const entry of db().byId.values()) {
    if (entry.kind !== "skill-gems" || entry.type !== "active") continue;
    const image = entityImage(entry.id);
    if (!image) continue;
    const tags = String(entry.props.Tags || "").split(", ")
      .filter(tag => /^[a-z]+$/.test(tag) && !["strength","dexterity","intelligence"].includes(tag))
      .slice(0,3).join(" · ");
    skills.push({name:entry.name, src:image.src, tags});
  }
  return Response.json(skills, {headers:{"Cache-Control":"public, max-age=3600"}});
}
