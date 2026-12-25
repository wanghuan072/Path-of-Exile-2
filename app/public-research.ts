import { createHash } from "node:crypto";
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
async function load(url:string,signal:AbortSignal,xml=false,stats?:Stats){
  const hit=cache.get(url);
  if(hit && hit.until>Date.now())return hit.text;
  const host=new URL(url).hostname;
  if(signal.aborted || (pause.get(host)??0)>Date.now())return "";
  const json=url.startsWith("https://www.poe2wiki.net/w/api.php?");
  const res=await fetch(url,{signal,redirect:"error",credentials:"omit",cache:"no-store",
    headers:{"User-Agent":"PathOfExile2Tools-GuideReader/1.0"}});
  if([403,429,503].includes(res.status))pause.set(host,Date.now()+600000);
  if(stats)stats["wikiHttp"+res.status]=(stats["wikiHttp"+res.status]??0)+1;
  if(!res.ok || !(json?/application\/json/i:xml?/xml/i:/text\/html/i).test(res.headers.get("content-type")??"")){
    await res.body?.cancel();return "";
  }
  const reader=res.body?.getReader();
  if(!reader)return "";
  const decoder=new TextDecoder();
  let text="",size=0;
  try{
    while(size<(json?512000:192000)){
      const chunk=await reader.read();
      if(chunk.done)break;
      size+=chunk.value.length;
      text+=decoder.decode(chunk.value,{stream:true});
      if(host==="www.poe2way.com" && text.includes("</head>"))break;
    }
  }finally{await reader.cancel();}
  if(json && (!text.trimEnd().endsWith("}") || !text.includes('"parse"')))return "";
  if(cache.size>=64)cache.delete(cache.keys().next().value!);
  cache.set(url,{text,until:Date.now()+600000});
  return text;
}

// Keep current effect lines and mechanics separate. An infobox is not a
// complete article, and changelog rows must never become current rules.
export function wikiIntro(html:string,name:string){
  const title=clean(html.match(/<title\b[^>]*>([\s\S]{1,250}?)<\/title>/i)?.[1]??"");
  const canonical=title.replace(/\s+[-–—|]\s+(?:the )?(?:Path of Exile 2|PoE\s?2)(?: Community)? Wiki.*$/i,"");
  if(canonical===title || canonical!==name)return "";
  const content=html.split(/\bid\s*=\s*["']mw-content-text["']/i)[1];
  if(!content)return "";
  return wikiSections(content);
}
function wikiSections(content:string){
  const safe=content
    .replace(/<div\b[^>]*class=["'][^"']*\b(?:explicitMod|item-stat|itembox-mod|itembox-stat|stat-line)\b[^"']*["'][^>]*>([^]{1,1200}?)<\/div>/gi,"<p>$1</p>")
    .replace(/<(script|style|nav|noscript|sup|footer)\b[^>]*>[\s\S]*?<\/\1>/gi,"")
    .split(/<!--\s*NewPP|<div\b[^>]*id=["'](?:catlinks|mw-navigation)["']/i)[0];
  const lines=new Set<string>();
  let current=true;
  for(const m of safe.matchAll(/<(h[2-6]|p|li|td)\b([^>]{0,500})>([\s\S]{1,6000}?)<\/\1>/gi)){
    const text=clean(m[3]);
    if(/^h/i.test(m[1])){
      if(/history|patch|changelog|references|trivia|external links|gallery/i.test(text))break;
      current=/mechanic|effect|usage|interaction|strategy|detail|function|overview|behavio[u]?r|modifier|example/i.test(text);
      continue;
    }
    if(!current || /navbox|mw-editsection|class=["']reference|<table/i.test(m[0]))continue;
    for(const raw of m[3].split(/<br\s*\/?>/i)){
      const line=clean(raw);
      if(line.length>=8 && line.length<=820 && /[a-z]+ [a-z]+/i.test(line) &&
         !/^(?:introduced|added in|version|patch|formerly|previously)\b/i.test(line))lines.add(line);
    }
  }
  return [...lines].join("\n").slice(0,1800);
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
    if(dest.hostname.replace(/^www\./,"")==="poe2wiki.net" && dest.pathname==="/w/index.php" &&
       /^[A-Za-z][A-Za-z0-9_'() -]{1,90}$/.test(dest.searchParams.get("title")??"") &&
       /^\d{1,12}$/.test(dest.searchParams.get("oldid")??"") && dest.searchParams.size===2)
      return inspectReference(dest.href);
    if([...dest.searchParams.keys()].some(k=>!/^(utm_(source|medium|campaign|content|term)|gclid|fbclid)$/i.test(k)))return "query";
    dest.hash="";
    dest.search="";
    const result=inspectReference(dest.href);
    if(result==="unknown_domain"){
      // Group repeat publishers without retaining queries, paths or raw host names.
      const id="publisher_"+createHash("sha256").update(dest.hostname.replace(/^www\./,"")).digest("hex").slice(0,10);
      stats[id]=(stats[id]??0)+1;
    }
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
      (new URL(ref.url).pathname==="/wiki/"+encodeURIComponent(term.replaceAll(" ","_")) ||
       (new URL(ref.url).pathname==="/w/index.php" && new URL(ref.url).searchParams.get("title")?.replaceAll("_"," ")===term));
    const reason=!canonicalWiki && ref.tier!=="guide"?"webSourceTier":
      !canonicalWiki && !/\b(?:poe\s*2|path of exile\s*2)\b/i.test(name+" "+body)?"webOtherGame":
      !name || name.length>160 || /\b(?:buy|boosting|coupon|rmt|shop)\b/i.test(raw+" "+name)?"webPromotional":
      !body || body.length<35 || body.length>820?"webIncomplete":
      !mentions(body,term)?"webOffTopic":
      rows.some(row=>row.source[0]===ref.url || row.body===body)?"webDuplicate":"";
    if(reason){reject(reason);continue;}
    rows.push({name:canonicalWiki?term:name,body,source:[ref.url]});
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
      tasks.push(load(url,signal,false,stats).then(async html=>{
        const body=wikiIntro(html,name);
        if(body.length>=30){
          stats.wikiHtml=(stats.wikiHtml??0)+1;
          return {kind:"wiki" as const,rows:[{name,body,source:[url]}]};
        }
        // TextExtracts can omit the entire stat block. Ask MediaWiki for
        // rendered content only on an accessible site, under the same deadline.
        if(!html || signal.aborted || (pause.get(new URL(url).hostname)??0)>Date.now())
          return {kind:"wiki" as const,rows:[]};
        const params=new URLSearchParams({action:"parse",format:"json",formatversion:"2",page:name,prop:"text|revid",disableeditsection:"1",maxlag:"5"});
        const raw=await load("https://www.poe2wiki.net/w/api.php?"+params,signal,false,stats);
        const page=raw && JSON.parse(raw)?.parse;
        if(page?.title!==name || !Number.isSafeInteger(page.revid) || page.revid<=0 || typeof page.text!=="string")
          return {kind:"wiki" as const,rows:[]};
        const rendered=wikiSections(page.text);
        if(rendered.length<30)return {kind:"wiki" as const,rows:[]};
        stats.wikiParsed=(stats.wikiParsed??0)+1;
        const revision=new URLSearchParams({title:name.replaceAll(" ","_"),oldid:String(page.revid)});
        return {kind:"wiki" as const,rows:[{name,body:rendered,source:["https://www.poe2wiki.net/w/index.php?"+revision]}]};
      }));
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
      const url=feed+encodeURIComponent('"Path of Exile 2" "'+term+'" mechanics');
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
