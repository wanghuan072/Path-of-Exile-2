import { treeReference } from "../../tree-reference";
import { db, big, categories } from "../../db";
import { reply, vision, compare, chat, relatedQuestions } from "../../agent";
import { withAgentAccess } from "../../billing/trial";
import { decodeTree, encodeTree } from "../../../tools/tree-v7.mjs";
export async function GET(req: Request) {
  const url = new URL(req.url),
    [, , k, v] = url.pathname.split("/"),
    a = db();
  if (k === "poe") return reply({ error: "Account connection disabled." }, 403);
  if (k === "tree" && url.searchParams.get("view") === "reference") {
    const reference = v === a.commit ? treeReference(a.commit) : null;
    return reference
      ? Response.json(reference, {
          headers: { "Cache-Control": "private, no-store" },
        })
      : reply({}, 404);
  }
  if (k === "tree")
    return v === a.commit
      ? Response.json(
          {
            snapshot: a.commit,
            nodes: a.nodes,
            checksum: a.treeHash,
            atlas: [],
          },
          { headers: { "Cache-Control": "public,max-age=31536000,immutable" } },
        )
      : reply({}, 404);
  if (
    !["search", "database", "builds"].includes(k) ||
    (k === "database" && !categories.includes(v))
  )
    return reply({}, 404);
  const p = Object.fromEntries(url.searchParams);
  if (
    Object.keys(p).some(
      (key) =>
        !"q category kind page patch sort stage type class ascendancy budget focus rarity slot level defence attribute view"
          .split(" ")
          .includes(key) || p[key].length > 160,
    ) ||
    (p.page && !/^[1-9]\d{0,4}$/.test(p.page))
  )
    return reply({ error: "Invalid filter" }, 400);
  const kind = k === "builds" ? k : k === "database" ? v : p.kind || "";
  if (p.kind && !a.entries.some((e) => e.kind === p.kind))
    return reply({ error: "Invalid kind" }, 400);
  const result = a.query(kind, p);
  return Response.json(
    {
      ...result,
      version: a.version,
      items: result.items.map((e) => ({
        ...big(e),
        label: e.name,
        matchedAlias: null,
      })),
    },
    { headers: { "Cache-Control": "public,max-age=30" } },
  );
}
export async function POST(req: Request) {
  const k = new URL(req.url).pathname.split("/")[2];
  if (req.headers.get("sec-fetch-site") === "cross-site") return reply({}, 403);
  const size = Number(req.headers.get("content-length") || Infinity);
  if (size > (k === "vision" ? 5300000 : k === "related" ? 40000 : 800000))
    return reply({ error: "Request too large." }, 413);
  try {
    if (k === "vision") return await withAgentAccess(req, k, () => vision(req));
    const input = await req.json();
    if (k === "tree") {
      const tree = decodeTree(input.code);
      return reply({ ...tree, url: encodeTree(tree) });
    }
    if (k === "compare") return compare(input);
    if (k === "chat")
      return await withAgentAccess(req, k, (release) => chat(input, req, release));
    if (k === "related")
      return await withAgentAccess(req, k, () => relatedQuestions(input, req));
    return reply({}, 404);
  } catch {
    return reply({ error: "Invalid request or unsupported format." }, 400);
  }
}
