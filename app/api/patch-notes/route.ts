import { library } from "../../library-data";
export function GET(request: Request) {
  const version = new URL(request.url).searchParams.get("version");
  const chapters = version && library().patches.get(version);
  if (!chapters) return new Response(null, { status: 404 });
  return Response.json(
    chapters.map(({ title, excerpts }) => ({ title, excerpts })),
    { headers: { "Cache-Control": "public, max-age=300" } },
  );
}
