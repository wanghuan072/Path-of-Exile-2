import changes from "../data/game-patches.json" with { type: "json" };
import { researchLabels, specificTopics } from "./play-guides";
import { fitsVersion, type VersionPlan } from "./agent-version";
import { referenceLink } from "./game-search";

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
  if(!html.includes("<title>"+name+" - Path of Exile 2 Wiki"))return "";
  const content=html.split('id="mw-content-text"')[1]?.split(/<h2\b/)[0]??"";
  return [...content.matchAll(/<p\b[^>]*>([\s\S]{15,6000}?)<\/p>/gi)]
    .map(m=>clean(m[1])).filter(line=>line.length>=35 && line.length<=800 && mentions(line,name))
    .slice(0,2).join("\n");
}

export function discoverRows(xml:string,term:string,stats:Stats){
  const rows:RecordPage[]=[];
  for(const item of xml.split("<item>").slice(1,13)){
    stats.webReturned=(stats.webReturned??0)+1;
    const get=(tag:string)=>clean(item.split("<"+tag+">")[1]?.split("</"+tag+">")[0]??"");
    const name=get("title"),body=get("description"),ref=referenceLink(get("link"));
    if(!ref || ref.tier!=="guide" || !/poe\s*2|path of exile 2/i.test(name+" "+body) ||
      !mentions(body,term) || body.length<50 || body.length>820 || name.length>160 || !name ||
      /\.{3}|…|\b(?:buy|boosting|coupon|rmt|shop)\b/i.test(body+" "+name))continue;
    rows.push({name,body,source:[ref.url]});
  }
  stats.webEligible=rows.length;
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
    const url="https://www.bing.com/search?format=rss&setlang=en-US&q="+encodeURIComponent("PoE2 "+names[0]);
    tasks.push(load(url,signal,true).then(xml=>({kind:"web",rows:discoverRows(xml,names[0],stats)})));
  }
  return (await Promise.allSettled(tasks)).flatMap(result=>{
    if(result.status==="fulfilled")return [result.value];
    stats.publicFailed=(stats.publicFailed??0)+1;
    return [];
  });
}
