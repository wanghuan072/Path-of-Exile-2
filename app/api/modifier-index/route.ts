import { modifierIndex } from "../../modifier-index";
import { cacheLife } from "next/cache";
async function catalogue() {
  "use cache";
  cacheLife("max");
  return modifierIndex();
}
export async function GET() {
  return Response.json(await catalogue(), {
    headers: {
      "X-Robots-Tag": "noindex",
      "Cache-Control": "public, max-age=300, s-maxage=86400",
    },
  });
}
