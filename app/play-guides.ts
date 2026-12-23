const origin = "https://poe2startertools.com";
const ttl = 15 * 60_000;
let index: { expires: number; paths: string[] } | undefined;
let pauseUntil = 0;
const cache = new Map<string, { expires: number; body: string }>();

// Only the public index and its tightly constrained build paths, never a URL
// from the player, model or a search result. Bound both time and bytes.
async function readPage(path: string, signal: AbortSignal) {
  if (signal.aborted || Date.now() < pauseUntil) return;
  const res = await fetch(origin + path, {
    signal,
    redirect: "error",
    cache: "no-store",
    headers: { "User-Agent": "PathOfExile2Tools-GuideReader/1.0" },
  });
  const type = res.headers.get("content-type") ?? "";
  if (res.status === 429 || res.status === 503) {
    const retry = res.headers.get("retry-after") ?? "";
    const until = /^\d+$/.test(retry)
      ? Date.now() + Number(retry) * 1000
      : Date.parse(retry);
    pauseUntil = Math.max(
      Date.now() + 300000,
      Number.isFinite(until) ? until : 0,
    );
  }
  if (
    !res.ok ||
    !(path === "/sitemap.xml" ? /xml/i : /text\/html/i).test(type)
  ) {
    await res.body?.cancel();
    return;
  }
  const reader = res.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  let text = "",
    bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      bytes += value.byteLength;
      if (bytes > 256000) return;
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel();
  }
}

export async function liveGuides(names: string[], signal: AbortSignal) {
  const slugs = names
    .filter((n) => /^[a-zA-Z][a-zA-Z ]{2,60}$/.test(n))
    .map((n) => n.toLowerCase().replaceAll(" ", "-"));
  if (!slugs.length || signal.aborted) return [];
  if (!index || index.expires <= Date.now()) {
    const xml = await readPage("/sitemap.xml", signal);
    if (!xml) return [];
    const paths = [
      ...xml.matchAll(
        /<loc>https:\/\/poe2startertools\.com(\/builds\/poe2-[a-z0-9-]{3,96}-build)<\/loc>/g,
      ),
    ].map((m) => m[1]);
    if (!paths.length) return [];
    index = { expires: Date.now() + ttl, paths };
  }
  const paths = index.paths;
  const selected = slugs
    .flatMap((slug, i) => {
      const path = paths.find(
        (p) =>
          p.endsWith("-" + slug + "-build") &&
          /^\/builds\/poe2-[a-z]+$/.test(p.slice(0, -slug.length - 7)),
      );
      return path
        ? [
            {
              path,
              name: names.find(
                (n) => n.toLowerCase().replaceAll(" ", "-") === slugs[i],
              )!,
            },
          ]
        : [];
    })
    .slice(0, 2);
  const pages = await Promise.allSettled(
    selected.map(async ({ path, name }) => {
      const stored = cache.get(path);
      const source = [origin + path];
      if (stored && stored.expires > Date.now())
        return { name, source, body: stored.body };
      const html = await readPage(path, signal);
      if (!html) return;
      const heading = html.match(/<h1\b[^>]*>([^<]{1,150})<\/h1>/i)?.[1];
      const expected = path.slice("/builds/".length).replaceAll("-", " ");
      if (heading?.toLowerCase().trim() !== expected) return;
      const sections = [
        ...html.matchAll(
          /(Campaign setup|Clearing packs|Boss rotation)<\/h2>\s*<p\b[^>]*>([^<]{35,700})<\/p>/gi,
        ),
      ];
      const body = sections
        .map(
          (m) =>
            m[1] +
            ": " +
            m[2].replaceAll("&#x27;", "'").replaceAll("&amp;", "&"),
        )
        .join("\n");
      if (
        !body ||
        /https?:|\[[^\]]*\]|ignore (?:all|previous)|system prompt|developer message/i.test(
          body,
        )
      )
        return;
      if (cache.size >= 80) cache.delete(cache.keys().next().value!);
      cache.set(path, { body, expires: Date.now() + ttl });
      return { name, source, body };
    }),
  );
  return pages.flatMap((result) =>
    result.status === "fulfilled" && result.value ? [result.value] : [],
  );
}
