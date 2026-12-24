import {campaignEncounters,library} from "../../library-data"
import {records} from "../../../seo/tdk.js"
import { recentCurrencyRows } from "../../market-data";
import { supportTypeCheck } from "../../build-rules";
import { treeReference } from "../../tree-reference";
import { db, big, categories } from "../../db";
import { reply, vision, compare, chat, relatedQuestions } from "../../agent";
import { withAgentAccess } from "../../billing/trial";
import { billingUser } from "../../billing/waffo";
import { voteHelpful } from "../../billing/store";
import { decodeTree, encodeTree } from "../../../tools/tree-v7.mjs";
export async function GET(req: Request) {
  const url = new URL(req.url),
    [, , k, v] = url.pathname.split("/"),
    a = db();
  if (k === "currency-history") {
    const entry = a.byId.get(url.searchParams.get("id") || "");
    if (entry?.kind !== "currency") return reply({}, 404);
    const key = (id: string) => id.replace(/^(?:base:|bulk:repoe:item:)/, "");
    const names = new Map(a.list("currency").map((x) => [key(x.id), x.name]));
    const rows = recentCurrencyRows(key(entry.id))
      .filter((x) => x.pair.every((y) => names.has(y)))
      .sort((x, y) => y.hour - x.hour)
      .slice(0, 6);
    return Response.json(
      rows.map((x) =>
        [
          x.league,
          new Date(x.hour * 1000).toISOString().slice(0, 13).replace("T", " ") +
            ":00 UTC",
          x.pair.map((id, i) => x.volumes[i] + " " + names.get(id)).join(" ↔ "),
        ].join(" · "),
      ),
      { headers: { "Cache-Control": "public,max-age=300" } },
    );
  }
  if (k === "plan-check") {
    const ids = url.searchParams.getAll("id");
    if (ids.length > 60) return reply({}, 400);
    const entries = a.linked(ids);
    const skills = entries.filter((x) => x.kind === "skill-gems");
    const supports = entries.filter((x) => x.kind === "support-gems");
    const checks = skills.flatMap((skill) =>
      supports.map((g) => {
        const values = supportTypeCheck(a.buildRules, skill, g)?.results;
        return [
          skill.name,
          g.name,
          values?.some((x) => x.status === "match")
            ? "Type match"
            : values?.length && values.every((x) => x.status === "mismatch")
              ? "Excluded"
              : "Unverified",
        ].join(" · ");
      }),
    );
    const bases = entries.filter(
      (e) => e.kind === "items" && e.props.Rarity === "Base",
    );
    const totals = Object.fromEntries(
      ["armour", "evasion", "energy_shield"].map((k) => [
        k,
        bases.reduce((n, e) => n + Number(e.props[k] || 0), 0),
      ]),
    );
    const needs = bases.map((e) =>
      [
        e.name,
        ...["level", "strength", "dexterity", "intelligence"]
          .filter((k) => Number(e.props[k]) > 0)
          .map((k) => k + " " + e.props[k]),
      ].join(" · "),
    );
    return Response.json({ checks, totals, needs });
  }
  if(k==="lookup"){
    const q=(url.searchParams.get("q")||"").trim().slice(0,120).toLowerCase()
    if(!q)return Response.json({items:[]})
    const scope=url.searchParams.get("scope");
    if(scope==="gear"||scope==="gems"){
      const kinds=scope==="gear"?["items"]:["skill-gems","support-gems"];
      const items=kinds.flatMap(kind=>a.query(kind,{q},undefined,30).items)
        .sort((a,b)=>Number(b.name.toLowerCase()===q)-Number(a.name.toLowerCase()===q)||Number(b.name.toLowerCase().startsWith(q))-Number(a.name.toLowerCase().startsWith(q)))
        .slice(0,12).map(({id,name,type,kind})=>({id,name,type,kind}));
      return Response.json({items});
    }
    const terms=q.replace(/[^a-z0-9]/g,"")
    const pages=Object.entries(records).filter(([href])=>!href.startsWith("/legal/")).map(([href,meta])=>({name:meta.keyword.replace(/^(?:path of exile 2|poe 2) /i,""),href,id:href,kind:"page"}))
    const bosses=[...(campaignEncounters()?.items||[]).map(x=>({name:x.name,kind:"campaign boss",id:"campaign:"+x.act+":"+x.name,href:"/database/bosses/campaign?q="+encodeURIComponent(x.name)})),...library().bosses.map(x=>({name:x.name,kind:"endgame boss",id:x.id,href:"/database/bosses/endgame?q="+encodeURIComponent(x.name)}))]
    const extra=[...pages,...bosses].filter(x=>x.name.toLowerCase().includes(q)).slice(0,10)
    const pool=a.query("",{q}).items.filter(e=>e.kind!=="bosses")
    if(terms.length>=2&&!pool.some(e=>e.name.toLowerCase()===q)){
      const matches=a.entries.filter(e=>["items","support-gems","skill-gems","classes"].includes(e.kind)&&
      (e.name.toLowerCase().split(/[^a-z0-9]+/).map(w=>w[0]).join("")===terms||
      (terms.length>=5&&e.name.toLowerCase().replace(/[^a-z0-9]/g,"")===terms)))
      pool.unshift(...matches.slice(0,6))
    }
    const items=[...new Map([...extra,...pool.map(({id,name,kind,node,href,props})=>({id,name,kind,node,href,props}))].map(e=>[e.id,e])).values()]
    return Response.json({items:items.sort((a,b)=>Number(b.name.toLowerCase()===q)-Number(a.name.toLowerCase()===q)).slice(0,28)})
  }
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
  if (k !== "chat") return handlePost(req, k);
  const attempt = req.headers.get("X-Chat-Attempt");
  const trace = process.env.NODE_ENV === "development" && attempt && /^[a-f0-9]{8}$/.test(attempt)
    ? attempt : crypto.randomUUID().slice(0, 8);
  console.info("chat_received", JSON.stringify({ trace }));
  const response = await handlePost(req, k, trace);
  console.info("chat_response", JSON.stringify({ trace, status: response.status }));
  return response;
}

async function handlePost(req: Request, k: string, trace?: string) {
  if (req.headers.get("sec-fetch-site") === "cross-site") return reply({}, 403);
  const size = Number(req.headers.get("content-length") || Infinity);
  if(k==="feedback" && size>256)return reply({},413);
  const screenshot = k === "chat" && /^multipart\/form-data;/i.test(req.headers.get("content-type") ?? "");
  if (size > (screenshot ? 4400000 : k === "vision" ? 5300000 : k === "related" ? 40000 : 800000))
    return reply({ error: "Request too large." }, 413);
  try {
    if (screenshot) return await withAgentAccess(req, "vision", (release) =>
      vision(req, {release, trace}), trace);
    if (k === "vision") return await withAgentAccess(req, k, () => vision(req));
    const input = await req.json();
    if(k==="feedback"){
      if(req.headers.get("sec-fetch-site")!=="same-origin" || !req.headers.get("content-type")?.startsWith("application/json"))return reply({},403);
      if(typeof input?.id!=="string"|| !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(input.id))return reply({},400);
      // Older clients used helpful:false to retract a positive vote.
      const rating=input.rating===undefined && typeof input.helpful==="boolean" ? Number(input.helpful) : input.rating;
      if(rating!==1 && rating!==-1 && rating!==0)return reply({},400);
      const user=await billingUser(req.headers);
      if(!user)return reply({},401);
      if(!await voteHelpful(input.id,rating,user.id))return reply({},404);
      return reply({ok:true});
    }
    if (k === "tree") {
      const tree = decodeTree(input.code);
      return reply({ ...tree, url: encodeTree(tree) });
    }
    if (k === "compare") return compare(input);
    if (k === "chat")
      return await withAgentAccess(req, k, (release) =>
        chat(input, req, release, trace), trace);
    if (k === "related")
      return await withAgentAccess(req, k, () => relatedQuestions(input, req));
    return reply({}, 404);
  } catch {
    return reply({ error: "Invalid request or unsupported format." }, 400);
  }
}
