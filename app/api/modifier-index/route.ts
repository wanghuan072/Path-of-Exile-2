import { modifierIndex } from "../../modifier-index";
export const dynamic = "force-static";
export async function GET() {
  return Response.json(modifierIndex(), {
    headers: {
      "X-Robots-Tag": "noindex",
      "Cache-Control": "public, max-age=300, s-maxage=86400",
    },
  });
}
