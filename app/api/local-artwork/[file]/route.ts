import { readFile } from "node:fs/promises";
import {
  isLocalArtworkRequest,
  LOCAL_ARTWORK_DIRECTORY,
  LOCAL_ARTWORK_FILE,
} from "../../../local-artwork";

export async function GET(
  req: Request,
  { params }: RouteContext<"/api/local-artwork/[file]">,
) {
  const { file } = await params;
  const fetchSite = req.headers.get("sec-fetch-site");
  if (
    !isLocalArtworkRequest(req.headers) ||
    !LOCAL_ARTWORK_FILE.test(file) ||
    (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none")
  )
    return new Response(null, { status: 404 });
  try {
    const bytes = await readFile(LOCAL_ARTWORK_DIRECTORY + file);
    return new Response(bytes, {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "private, max-age=3600",
        "Cross-Origin-Resource-Policy": "same-origin",
        "X-Content-Type-Options": "nosniff",
        "X-Robots-Tag": "noindex",
      },
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT")
      return new Response(null, { status: 404 });
    throw error;
  }
}
