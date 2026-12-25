import changes from "../data/game-patches.json" with { type: "json" };
import { researchLabels, specificTopics } from "./play-guides";
import { fitsVersion, type VersionPlan } from "./agent-version";
import { inspectReference, referenceLink } from "./game-search";

type Stats=Record<string,number>;
type RecordPage={name:string;body:string;source:string[]};
const normalize=(s:string)=>" "+s.toLowerCase().replace(/[^a-z0-9]+/g," ").trim()+" ";
function mentions(text:string,name:string){
  const key=normalize(name).trim();
  return key.length>=3 && normalize(text).includes(" "+key+" ");
}

// These rows come from the scheduled import, not a new network request.
// Rank individual changes rather than returning the enclosing patch section.
export function patchPassages(names:string[],plan:VersionPlan,imageQuestion?:string):RecordPage[]{
  if(imageQuestion!==undefined){
    names=names.filter(name=>mentions(imageQuestion,name) &&
      !/^(?:passive( skill)? tree|skills?|equipment|gear|items?|build|passives?|damage|defences|character|bosses?)$/i.test(name));
  }
  if(!names.length)return [];
  const specific=specificTopics(names);
  const focus=specific.length?specific:names;
  const hits:{score:number;name:string;body:string;url:string}[]=[];
  for(const patch of changes){
    if(!fitsVersion(patch.patch,plan.targets))continue;
    const url=referenceLink(patch.source)?.url;
    if(!url?.startsWith("https://pathofexile2.com/en/community/post/"))continue;
    for(const body of patch.body.split(/\n+/).map(line=>line.trim())){
      if(body.length<30 || body.length>650 || !/^[A-Z]/.test(body) || !/[.!?]$/.test(body))continue;
      const found=focus.filter(term=>mentions(body,term));
      if(!found.length)continue;
      const direct=found.some(term=>mentions(body.split(/\b(?:now|is|was|has|are|have|will)\b/i)[0].slice(0,65),term));
      const general=/ — (?:Player Changes|Monster Changes|General Changes|Core Changes|Bug Fixes)$/i.test(patch.title);
      if(!direct && !general && !found.some(term=>mentions(patch.title,term)))continue;
      if(plan.incoming && !general && !found.some(term=>mentions(patch.title,term)))continue;
      hits.push({name:patch.title,url,body,score:found.length*3+Number(direct)*4+Number(general)*2+Number(patch.patch===plan.latest)});
    }
  }
  const pages=new Map<string,RecordPage>();
  for(const hit of hits.sort((a,b)=>b.score-a.score)){
    const prior=pages.get(hit.url);
    if(!prior && pages.size<2)pages.set(hit.url,{name:hit.name,source:[hit.url],body:hit.body});
    else if(prior && prior.name===hit.name && !prior.body.includes(hit.body) && prior.body.length+hit.body.length<900)
      prior.body+="\n"+hit.body;
  }
  return [...pages.values()];
}

const clean=(text:string)=>text.replace(/<[^>]{1,800}>/g," ").replace(/&(?:nbsp|#160);/g," ")
  .replace(/&amp;/g,"&").replace(/&#(?:39|x27);/g,"'").replace(/&quot;/g,'"').replace(/\s+/g," ").trim();
const cache=new Map<string,{until:number;text:string}>();
const pause=new Map<string,number>();
// Every outbound request uses a fixed origin and public catalogue labels.
// Never dereference returned links. Cache only public material.
async function load(url:string,signal:AbortSignal,xml=false){
  const hit=cache.get(url);
  if(hit && hit.until>Date.now())return hit.text;
  const host=new URL(url).hostname;
  if(signal.aborted || (pause.get(host)??0)>Date.now())return "";
  const res=await fetch(url,{signal,redirect:"error",credentials:"omit",cache:"no-store",
    headers:{"User-Agent":"PathOfExile2Tools-GuideReader/1.0"}});
  if([403,429,503].includes(res.status))pause.set(host,Date.now()+600000);
  if(!res.ok || !(xml?/xml/i:/text\/html/i).test(res.headers.get("content-type")??"")){
    await res.body?.cancel();return "";
  }
  const reader=res.body?.getReader();
  if(!reader)return "";
  const decoder=new TextDecoder();
  let text="",size=0;
  try{
    while(size<192000){
      const chunk=await reader.read();
      if(chunk.done)break;
      size+=chunk.value.length;
      text+=decoder.decode(chunk.value,{stream:true});
      if(host==="www.poe2way.com" && text.includes("</head>"))break;
    }
  }finally{await reader.cancel();}
  if(cache.size>=64)cache.delete(cache.keys().next().value!);
  cache.set(url,{text,until:Date.now()+600000});
  return text;
}

export function wikiIntro(html:string,name:string){
  const title=clean(html.match(/<title\b[^>]*>([\s\S]{1,250}?)<\/title>/i)?.[1]??"");
  if(title.split(/\s+[-–—|]\s+/)[0]!==name || !/\s+[-–—|]\s+(?:Path of Exile 2|PoE2) Wiki/i.test(title))return "";
  const content=html.split('id="mw-content-text"')[1]?.split(/<h2\b/)[0]??"";
  return [...content.matchAll(/<p\b[^>]*>([\s\S]{15,6000}?)<\/p>/gi)]
    .map(m=>clean(m[1])).filter(line=>line.length>=35 && line.length<=800 && mentions(line,name))
    .slice(0,2).join("\n");
}

// RSS links are metadata only. Decode a single known wrapper locally and
// subject the destination to the same allowlist as a direct result.
function discoveryLink(raw:string,stats:Stats){
  let href=raw;
  try{
    const u=new URL(raw);
    if(u.origin==="https://www.bing.com" && u.pathname==="/ck/a" && !u.username && !u.password){
      const targets=u.searchParams.getAll("u");
      if(targets.length!==1 || !/^a1[A-Za-z0-9_-]{8,2000}={0,2}$/.test(targets[0]))return "invalid_wrapper";
      href=Buffer.from(targets[0].slice(2),"base64url").toString("utf8");
      if(!/^https:\/\/[^\s\\]+$/i.test(href) || new URL(href).hostname.endsWith("bing.com"))return "invalid_wrapper";
      stats.webUnwrapped=(stats.webUnwrapped??0)+1;
    }
    const dest=new URL(href);
    if(dest.username || dest.password || dest.port)return "unsafe_authority";
    if([...dest.searchParams.keys()].some(k=>!/^(utm_(source|medium|campaign|content|term)|gclid|fbclid)$/i.test(k)))return "query";
    dest.hash="";
    dest.search="";
    const result=inspectReference(dest.href);
    if(result==="unknown_domain" && /(?:poe-?2|path-of-exile-2)/i.test(dest.pathname))return "unapproved_path";
    return result;
  }catch{return "invalid_url";}
}

export function discoverRows(xml:string,term:string,stats:Stats){
  const rows:RecordPage[]=[];
  const reject=(key:string)=>{stats[key]=(stats[key]??0)+1;};
  for(const item of xml.split(/<item(?:\s[^>]*)?>/i).slice(1,13)){
    stats.webReturned=(stats.webReturned??0)+1;
    const get=(tag:string)=>clean((item.match(new RegExp("<"+tag+"(?:\\s[^>]*)?>([\\s\\S]*?)</"+tag+">","i"))?.[1]??"")
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1"));
    const name=get("title"),raw=get("description"),target=discoveryLink(get("link"),stats);
    if(typeof target==="string"){
      reject("webInvalidUrl");
      reject("url_"+target);
      continue;
    }
    const ref=target;
    // Use whole, self-contained sentences before a truncated tail only.
    const chunks=raw.split(/\.{3}|…/);
    const body=chunks.length===1?raw:chunks[0].match(/^(.+[.!?])\s+[^.!?]+$/)?.[1]??"";
    const canonicalWiki=ref?.host==="poe2wiki.net" &&
      new URL(ref.url).pathname==="/wiki/"+term.replaceAll(" ","_");
    const reason=!canonicalWiki && ref.tier!=="guide"?"webSourceTier":
      !canonicalWiki && !/\b(?:poe\s*2|path of exile\s*2)\b/i.test(name+" "+body)?"webOtherGame":
      !name || name.length>160 || /\b(?:buy|boosting|coupon|rmt|shop)\b/i.test(raw+" "+name)?"webPromotional":
      !body || body.length<35 || body.length>820?"webIncomplete":
      !mentions(body,term)?"webOffTopic":
      rows.some(row=>row.source[0]===ref.url || row.body===body)?"webDuplicate":"";
    if(reason){reject(reason);continue;}
    rows.push({name,body,source:[ref.url]});
  }
  stats.webEligible=(stats.webEligible??0)+rows.length;
  return rows.slice(0,3);
}

export async function publicPages(terms:string[],signal:AbortSignal,stats:Stats,verifiedLabels:string[]=[]){
  const known=terms.filter(n=>(researchLabels.includes(n)||verifiedLabels.includes(n)) && /^[A-Za-z][a-zA-Z0-9 '’-]{2,55}$/.test(n));
  const names=[...new Set([...known.filter(n=>verifiedLabels.includes(n)),...specificTopics(known),...known])].slice(0,2);
  if(!names.length)return [];
  const tasks:Promise<{kind:"wiki"|"way"|"web";rows:RecordPage[]}>[]=[];
  for(const label of names){
    const name=label==="Resistances"?"Resistance":label;
    if(process.env.AI_WIKI_ENABLED!=="0"){
      const url="https://www.poe2wiki.net/wiki/"+encodeURIComponent(name.replaceAll(" ","_"));
      tasks.push(load(url,signal).then(html=>({kind:"wiki",rows:[{name,body:wikiIntro(html,name),source:[url]}]})));
    }
    if(process.env.AI_PLAY_GUIDES!=="0"){
      const slug=label.toLowerCase().replace(/['’]/g,"").replaceAll(" ","-");
      const url="https://www.poe2way.com/db/keyword/"+slug+"/en";
      tasks.push(load(url,signal).then(html=>{
        const desc=html.match(/<meta name="description" content="([^"]{35,2000})"/i)?.[1]??"";
        const body=html.includes("<title>"+label+" — POE2 Keyword") && mentions(desc,label)?clean(desc):"";
        return {kind:"way",rows:[{name:label,body,source:[url]}]};
      }));
    }
  }
  if(process.env.AI_PLAY_GUIDES!=="0" && process.env.AI_PUBLIC_DISCOVERY!=="0"){
    for(const term of names){
      const feed="https://www.bing.com/search?format=rss&setlang=en-US&q=";
      const url=feed+encodeURIComponent("Path of Exile 2 "+term+" mechanics guide");
      tasks.push(load(url,signal,true).then(async xml=>{
        let rows=discoverRows(xml,term,stats);
        // One scoped fallback for the primary term within the shared deadline.
        // Do not retry empty/failed feeds or broaden the URL policy.
        if(!rows.length && term===names[0] && !signal.aborted && /<item(?:\s|>)/i.test(xml)){
          stats.scopedQuery=1;
          const sites="(site:poe2wiki.net OR site:maxroll.gg OR site:mobalytics.gg OR site:poe2way.com)";
          const narrow=feed+encodeURIComponent('"'+term+'" "Path of Exile 2" '+sites);
          const extra=await load(narrow,signal,true);
          rows=discoverRows(extra,term,stats);
          stats.scopedEligible=rows.length;
        }
        return {kind:"web" as const,rows};
      }));
    }
  }
  return (await Promise.allSettled(tasks)).flatMap(result=>{
    if(result.status==="fulfilled"){
      const group=result.value;
      if(group.kind!=="web")return [group];
      const wiki=group.rows.filter(row=>referenceLink(row.source[0])?.host==="poe2wiki.net");
      return [{kind:"wiki" as const,rows:wiki},{kind:"web" as const,rows:group.rows.filter(r=>!wiki.includes(r))}];
    }
    stats.publicFailed=(stats.publicFailed??0)+1;
    return [];
  });
}
