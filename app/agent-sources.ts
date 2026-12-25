import { namedStat,statKey } from "./stat-facts";
import type { GamePage, PlayerReport } from "./agent-enrichment";
import { currentDefinition, offensiveOnly, usableSource, type VersionPlan } from "./agent-version";
import { versionScopes } from "./chat-context";
import {
  citationView,
  claimAt,
  validateCitations,
  translatedMatch,
  referenceLink,
  normalizeMarkers,
  stripEvidenceTags,
  inspectReference,
  sourceDiagnostics,
} from "./game-search";
import { hasNonLatinText } from "./player-language";
type SearchMessage = {
  search_results?: unknown;
  search_info?: { search_results?: unknown };
  web_search_results?: unknown;
  annotations?: unknown;
  content?: unknown;
};
function citationRows(value: unknown) {
  if (!Array.isArray(value)) return;
  return value.slice(0, 64).flatMap((entry) => {
    if (entry?.type !== "url_citation" && !(entry?.type == null && entry?.url_citation)) return [];
    const citation = entry.url_citation ?? entry;
    return [
      {
        index: citation.index ?? entry.index,
        url: citation.url,
        name: citation.title ?? citation.name,
        snippet: citation.snippet ?? citation.excerpt,
      },
    ];
  });
}
export class SearchSources {
  readonly rows: unknown[] = [];
  readonly paths: Record<string, number> = {};
  private seen = new Set<string>();
  invalidFields = 0;
  missingUrl = 0;
  duplicates = 0;
  truncated = 0;

  collect(frame: {
    choices?: {
      message?: SearchMessage;
      delta?: SearchMessage;
      search_results?: unknown;
    }[];
    search_results?: unknown;
  }) {
    const choice = frame?.choices?.[0];
    const before = this.rows.length;
    for (const [path, group] of Object.entries({
      message: choice?.message?.search_results,
      messageWeb: choice?.message?.web_search_results,
      deltaWeb: choice?.delta?.web_search_results,
      rootWeb: (frame as SearchMessage)?.web_search_results,
      choiceInfo: (choice as SearchMessage)?.search_info?.search_results,
      messageInfo: choice?.message?.search_info?.search_results,
      deltaInfo: choice?.delta?.search_info?.search_results,
      rootInfo: (frame as SearchMessage)?.search_info?.search_results,
      rootAnnotations: citationRows((frame as SearchMessage)?.annotations),
      choiceAnnotations: citationRows((choice as SearchMessage)?.annotations),
      delta: choice?.delta?.search_results,
      choice: choice?.search_results,
      root: frame?.search_results,
      annotations: citationRows(choice?.message?.annotations),
      deltaAnnotations: citationRows(choice?.delta?.annotations),
      deltaParts: Array.isArray(choice?.delta?.content)
        ? citationRows(
            choice.delta.content
              .slice(0, 64)
              .flatMap((part) =>
                Array.isArray(part?.annotations)
                  ? part.annotations.slice(0, 64)
                  : [],
              ),
          )
        : undefined,
      parts: Array.isArray(choice?.message?.content)
        ? citationRows(
            choice.message.content
              .slice(0, 64)
              .flatMap((part) =>
                Array.isArray(part?.annotations)
                  ? part.annotations.slice(0, 64)
                  : [],
              ),
          )
        : undefined,
    })) {
      if (group === undefined) continue;
      // Some gateways wrap the native rows. Never parse assistant prose or
      // synthesize a result index from its position in a returned array.
      const bucket = group as {results?:unknown;search_results?:unknown;items?:unknown};
      const rows = Array.isArray(group) ? group : bucket?.results ?? bucket?.search_results ?? bucket?.items;
      if (!Array.isArray(rows)) {
        this.invalidFields++;
        continue;
      }
      this.paths[path] = (this.paths[path] ?? 0) + rows.length;
      this.truncated += Math.max(0, rows.length - 64);
      for (const raw of rows.slice(0, 64)) {
        const row = raw?.url_citation && !raw.url ? {...raw.url_citation,index:raw.url_citation.index??raw.index} : raw;
        if (typeof row?.url !== "string" || !row.url.trim()) {
          this.missingUrl++;
          continue;
        }

        // Keep different IDs for the same URL and conflicting URLs for the same ID.
        const snippet = typeof row.snippet==="string" && row.snippet.trim() ? row.snippet : [row.excerpt,row.description,row.summary,row.content].find(
          v=>typeof v==="string" && v.trim() && !/<[^>]+>|https?:\/\//i.test(v),
        );
        const key = JSON.stringify([
          row.index,
          row.url,
          row.name ?? row.title,
          snippet,
        ]);
        if (this.seen.has(key)) {
          this.duplicates++;
          continue;
        }
        if (this.rows.length >= 64) {
          this.truncated++;
          continue;
        }
        this.seen.add(key);
        this.rows.push(snippet && snippet!==row.snippet ? {...row,snippet} : row);
      }
    }
    return this.rows.length > before;
  }

  get state() {
    return this.rows.length
      ? "rows"
      : this.missingUrl
        ? "missing_url"
        : this.invalidFields
          ? "unexpected"
          : Object.keys(this.paths).length
            ? "empty_array"
            : "absent";
  }
}

// The same approval object follows one turn across both generation paths.
const dispatchedTurns = new WeakSet<object>();
export function claimDispatch(turn: object) {
  if (dispatchedTurns.has(turn)) throw Error("Duplicate dispatch");
  dispatchedTurns.add(turn);
}

// IDs belong to this response only. Never infer offsets from the order of rows.
function providerIndex(value: unknown) {
  const n =
    typeof value === "string" && /^\d+$/.test(value.trim())
      ? Number(value)
      : value;
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0 ? n : null;
}

// Only allow harmless differences in tracking parameters or fragments.
// The destination always comes from the provider, never the generated text.
function articleKey(href: string) {
  const url = new URL(href);
  url.hash = "";
  for (const name of Array.from(url.searchParams.keys()))
    if (/^(utm_.*|fbclid|gclid)$/i.test(name)) url.searchParams.delete(name);
  return url.href;
}

// Allow a reported loadout, never a new mechanical rule. The entire
// observation (including all quantities and qualifiers) must be present.
function reportedSetup(claim: string, snippet: string) {
  const reported = claim.match(/^(?:有玩家反馈|一名玩家报告|プレイヤーの報告|한 플레이어의 보고|un jugador informó|un joueur rapporte|ein spieler berichtet)\s*[:：]\s*[“「"]?(.+?)[”」"]?$/iu);
  if (reported && !/\d|confirmed|guaranteed|always|官方|保证|必定|已修复/i.test(reported[1])) {
    const normalize=(s:string)=>s.normalize("NFKC").trim().replace(/[.。]$/,"").toLowerCase();
    return reported[1].length>=10 && normalize(reported[1])===normalize(snippet);
  }
  const attribution = /^(?:a|one) (?:player|forum user|redditor) (?:reported|noticed|observed|described|said)(?:: | (?:that )?)/i;
  if (!attribution.test(claim) ||
      !/\b(?:lost|died|survived|failed|saw|noticed|experienced|encountered|couldn't|could not|was unable|stopped|disappeared|crashed|froze|worked|returned|recovered|switched|tried)\b/i.test(claim) ||
      /\b(?:always|confirmed|guaranteed|fixed|everyone|all players|must|should|caused by)\b/i.test(claim)) return false;
  const normalize = (s: string) => s.toLowerCase().trim().replace(/’/g,"'").replace(/couldn't/g,"could not")
    .replace(attribution, "").replace(/^["“]|["”]$/g,"").replace(/^(?:i|they) /, "")
    .replace(/\b(?:swapped|switched|changed) to\b/g,"switched to")
    .replace(/\b(?:was unable to|could not)\b/g,"could not")
    .replace(/\b(?:didn't|did not)\b/g,"did not")
    .replace(/\bafter (?:i|they) (switched|equipped|removed|changed|used)\b/g,(_,verb:string)=>
      "after "+({switched:"switching",equipped:"equipping",removed:"removing",changed:"changing",used:"using"} as Record<string,string>)[verb])
    .replace(/\b(?:my|their)\b/g, "their").replace(/\s+/g, " ").replace(/[.]$/, "");
  const body = normalize(claim);
  return body.split(" ").length >= 5 && body === normalize(snippet);
}

// A missing citation can be supplied from an independently identified sentence.
// No title similarity, result order, fuzzy number matching or model-authored URLs.
function sentenceKey(s: string) {
  return s.normalize("NFKC").toLowerCase().replace(/\*\*/g,"").trim()
    .replace(/[.。]$/,"").replace(/\s+/g," ").replace(/’/g,"'")
    // A single positional condition may lead or follow a damage rule.
    // Keep its subject, polarity, magnitude and qualifiers intact.
    .replace(/^(while (?:stationary|moving|channelling|on low life)), (you take \d+(?:\.\d+)?% (?:less|more) (?:physical |elemental |chaos )?damage(?: from (?:hits|attacks|spells))?)$/,"$2 $1")
    .replace(/\bcan't\b/g,"cannot").replace(/\bdoesn't\b/g,"does not")
    .replace(/^(.+?)(?:'s|’s) base duration is (\d+(?:\.\d+)?) seconds?$/,"$1 lasts $2 seconds by default")
    .replace(/^the base duration of (.+?) is (\d+(?:\.\d+)?) seconds?$/,"$1 lasts $2 seconds by default")
    .replace(/^(.+?) has a base duration of (\d+(?:\.\d+)?) seconds?$/,"$1 lasts $2 seconds by default")
    .replace(/^(.+ changed from [\d.]+(?:%| seconds?) to [\d.]+(?:%| seconds?)) in patch (\d+\.\d+\.\d+[a-z]?)$/,"in patch $2, $1")
    .replace(/^(in patch [\d.]+[a-z]?, )the base duration of ([a-z '’-]+) changed from /,"$1$2's base duration changed from ")
    .replace(/, and /g," and ")
    .replace(/\b(?:lasts for|has a duration of) (\d+(?:\.\d+)?) seconds?\b/g,"lasts $1 seconds")
    .replace(/\b(?:increased|raised) from (\d+(?:\.\d+)?)(%| seconds?) to (\d+(?:\.\d+)?)\2$/g,
      (s,a,unit,b)=> Number(a)<Number(b)?"changed from "+a+unit+" to "+b+unit:s)
    .replace(/\bup to\b/g,"at most").replace(/\barmor\b/g,"armour")
    .replace(/\bmeters?\b/g,"metres").replace(/\s+%/g,"%")
    .replace(/\b(?:damage over time|dot)\b/g,"damage over time")
    .replace(/\b(?:inflicts|deals) ((?:cold|physical|fire|lightning|chaos) damage)\b/g,"deals $1")
    .replace(/\b(?:grants|provides|gives) (?=[+-]?\d)/g,"grants ")
    .replace(/\b(?:per second|each second)\b/g,"per second")
    .replace(/\b(?:when|while) (?:you are|you're) /g,(part)=>part.replace("you're","you are"))
    .replace(/^the default maximum for elemental or chaos resistances is (\d+%)$/,"elemental or chaos resistance cap is $1 by default")
    .replace(/^(?:the )?default maximum (fire|cold|lightning|chaos|elemental) resistance is (\d+%)$/,"$1 resistance cap is $2 by default")
    .replace(/\blasts for (\d+(?:\.\d+)? seconds? by default)$/,"lasts $1")
    .replace(/^by default,? (.+)$/,"$1 by default")
    .replace(/^([a-z ]+) (?:has a (?:base|default) duration of|lasts for) ([\d.]+) seconds?(?: by default)?$/, (raw,subject,value)=>
      subject+" lasts "+value+" seconds"+(/default|base duration/.test(raw)?" by default":""))
    .replace(/\b(?:sec|secs|seconds)\b/g,"seconds")
    .replace(/\b(?:applies|inflicts) (ignite|shock|freeze|poison|bleeding) on hit\b/g,"inflicts $1 on hit")
    .replace(/^(fire|cold|lightning|chaos|physical) damage taken is reduced by (\d+(?:\.\d+)?)%$/,"$2% reduced $1 damage taken")
    .replace(/^you (?:take|receive) (\d+(?:\.\d+)?)% reduced (fire|cold|lightning|chaos|physical) damage$/,"$1% reduced $2 damage taken")
    .replace(/^you (?:gain|have) (\+?\d+(?:\.\d+)?%) (increased|reduced) (attack speed|cast speed|movement speed|maximum life|maximum mana)$/,"$1 $2 $3")
    .replace(/^(attack speed|cast speed|movement speed|maximum life|maximum mana) is (increased|reduced) by (\d+(?:\.\d+)?%)$/,"$3 $2 $1")
    // Only canonicalize a closed subject and predicate, retaining all
    // conditions, signs and qualifiers outside the matched phrase.
    .replace(/^(?:the )?(?:base|default) (fire|cold|lightning|chaos|elemental) resistance (?:cap|maximum) is (\d+%)$/,"$1 resistance cap is $2 by default")
    .replace(/\b(fire|cold|lightning|chaos|elemental) resistance (?:is capped at|has a cap of) ([+-]?\d+(?:\.\d+)?%)/g,"$1 resistance cap is $2")
    .replace(/\b(?:the )?cap (?:on|for) (fire|cold|lightning|chaos|elemental) resistance is /g,"$1 resistance cap is ")
    .replace(/\b(grants|adds|gives|provides) ([+-]?\d+(?:\.\d+)?%) to /g,"grants $2 to ");
}
// Require a named subject and the complete quoted effect. Keep both
// the cap and any condition. Never promote an isolated percentage.
function quotedEffect(line:string){
  const clean=line.replace(/[“”]/g,'"');
  const match=clean.match(/^The "([A-Z][\p{L} '’-]{2,60})" (?:notable passive skill|notable|passive skill|keystone) now grants "([^"]{4,190})"(?: \(previously [+-]?\d+(?:\.\d+)?%\))?\.$/u)
    ?? clean.match(/^Added a passive cluster [^".]{1,160} with the notable "([A-Z][\p{L} '’-]{2,60})" granting: "([^"]{4,190})"\.$/u);
  if(!match || !/^[+-]?\d+(?:\.\d+)?% /.test(match[2]) ||
    /[\[\]{}<>]|https?:|[.!?](?:\s|$)/i.test(match[2]))return [];
  return [match[1]+" grants "+match[2]+"."];
}
export function patchRules(body:string,title=""){
  const version=title.match(/^Patch (\d+\.\d+\.\d+[a-z]?)\b/i)?.[1];
  return passages(body).flatMap(line=>{
    if(version){
      const effects=quotedEffect(line);
      if(effects.length)return effects;
    }
    const m=line.match(/^(?:The base duration of ([a-z '’-]{3,55}) is now|([a-z '’-]{3,55}) now has a base duration of) (\d+(?:\.\d+)?) seconds? \(previously (\d+(?:\.\d+)?)(?: seconds?)?\)\.$/i);
    if(!m){
      const stat=line.match(/^([A-Z][a-zA-Z '’-]{2,60}) now has a base ([a-z ]{3,38}) of (\d+(?:\.\d+)?%) \(previously (\d+(?:\.\d+)?%)\)\.$/i);
      if(!stat || !version || /^(it|this|that|they|and)\b/i.test(stat[1]))return [];
      return ["In patch "+version+", "+stat[1]+"'s base "+stat[2]+" changed from "+stat[4]+" to "+stat[3]+"."];
    }
    const subject=m[1]??m[2];
    if(/^(it|this|that|they|and)\b/i.test(subject))return [];
    return [
      ...(version?["In patch "+version+", "+subject+"'s base duration changed from "+m[4]+" seconds to "+m[3]+" seconds."]:[]),
      subject+" lasts "+m[3]+" seconds by default.",
      "The base duration of "+subject+" changed from "+m[4]+" seconds to "+m[3]+" seconds.",
      subject+"'s base duration changed from "+m[4]+" seconds to "+m[3]+" seconds.",
    ];
  });
}
// Project only unconditional clauses from named glossary records. Do not
// infer a character's current stats from a default or an absolute limit.
export function glossaryFacts(name:string,body:string){
  const facts:string[]=[];
  for(const line of passages(body)){
    const rule=line.match(/^([a-z ]+) is an Ailment that deals (Fire|Cold|Lightning|Chaos|Physical) damage over time, and lasts (?:for )?(\d+(?:\.\d+)?) seconds by default\.$/i);
    if(rule && rule[1].toLowerCase()===name.toLowerCase()){
      facts.push(name+" deals "+rule[2]+" damage over time.",name+" lasts "+rule[3]+" seconds by default.");
    }
    const cap=line.match(/^The default maximum for Elemental or Chaos resistances is (\d+)%\.$/i);
    if(name==="Maximum Resistances" && cap){
      for(const type of ["Fire","Cold","Lightning","Elemental","Chaos","Elemental or Chaos"])
        facts.push(type+" resistance cap is "+cap[1]+"% by default.");
    }
  }
  return facts;
}
// Two adjacent, independent database statements can be joined in prose.
// Preserve both clauses verbatim, including qualifiers and numeric order.
function boundRules(body:string){
  const lines=passages(body);
  const rules:string[]=[];
  for(const [i,line] of lines.entries()){
    if(!/\d+(?:%| seconds?\b)/i.test(line) || line.length>240)continue;
    rules.push(line);
    const next=lines[i+1];
    if(next && next.length<=200 && /\d+(?:%| seconds?\b)/i.test(next) &&
        /\.$/.test(line) && /^[A-Z]/.test(next) &&
        !/^(?:it|this|these|that|those|they|however|unless|except|if|when)\b/i.test(next)){
      rules.push(line.slice(0,-1)+", and "+next);
    }
  }
  return rules;
}

// Only complete, self-contained primary rules are eligible for rebinding.
// Never use a title, a nearby number or a similar topic as proof.
export function bindRules(body:string, pages:GamePage[], plan:VersionPlan, audit:{checked:number;rejected:number}, stats:Record<string,number>={}){
  if(!plan.currentRules || plan.comparison)return body;
  const rules=new Map<string,Map<string,{text:string;id:string;delta?:string}>>();
  const shape=(s:string)=>sentenceKey(s).replace(/\b\d+(?:\.\d+)?(?=%| seconds\b)/g,"#");
  pages.forEach((page,i)=>{
    if(!usableSource(page.name,plan.targets)||!usableSource(page.body,plan.targets))return;
    const patch=page.origin==="patch" && referenceLink(page.url)?.tier==="official" && /^https:\/\/pathofexile2\.com\/en\/community\/post\/\d+\/?(?:#[a-z0-9-]+)?$/.test(page.url);
    const db=page.origin==="skill" && page.url==="https://poe2db.tw/us/"+page.name.replaceAll(" ","_");
    const guide=["guide","web","field","wiki"].includes(page.origin) && referenceLink(page.url)?.tier==="guide";
    if(!db&&!patch&&!guide)return;
    const facts=guide?passages(page.body).filter(s=>s.length>=40 && s.length<=220 &&
      !/\d|https?:|@|\b(?:patch|nerf|buff|bug|hotfix|guaranteed|always|never|they|it|this|these|those)\b/i.test(s)):
      patch?patchRules(page.body,page.name):[...glossaryFacts(page.name,page.body),...boundRules(page.body)];
    for(const text of facts){
      if(!/^[A-Z].*\.$/.test(text)||/^(?:It|These|They|This|That|You|Your|We|I)\b|[\[\]{}<>]/i.test(text))continue;
      const key=shape(text);
      const group=rules.get(key)??new Map();
      const value=sentenceKey(text);
      const subject=value.match(/^(.+) lasts [\d.]+ seconds by default$/)?.[1];
      const delta=patch && subject ? facts.find(line=>line.startsWith("In patch ") &&
        line.toLowerCase().includes(", "+subject+"'s base duration changed from ") &&
        line.endsWith(" to "+value.split(" lasts ")[1].replace(" by default","."))) : undefined;
      if(!group.has(value)||delta)group.set(value,{text,id:"D"+(i+1),delta});
      rules.set(key,group);
    }
  });
  const lookup=(s:string)=>{
    const options=rules.get(shape(s));
    return options?.size===1?[...options.values()][0]:undefined;
  };
  // For an incomplete "from X" followed by the full update, keep exactly
  // one verified transition. Require the same subject, patch and unit.
  const seenChanges=new Set<string>();
  let expanded=false;
  return body.replace(/(^|(?<=\.\s)|(?<=\n))([ \t]*(?:(?:[-•]|\d+[.)])\s+)?)([^\n]+?)\.(?=\s|$)/gm,(raw,start,prefix,content)=>{
    if(/https?:|[\[\]]/i.test(content.replace(/\[D\d+\]/gi,"")))return raw;
    const clean=content.replace(/\s*\[D\d+\]$/i,"").replace(/\*\*/g,"").trim();
    if(!clean || clean.length>450)return raw;
    if(/^(?:your|my|our|you|i|we)\b/i.test(clean))return raw;
    const partial=sentenceKey(clean).match(/^(in patch [\d.]+[a-z]?, .+ changed from )[\d.]+(%| seconds)$/);
    if(partial){
      const expected=partial[1]+"#"+partial[2]+" to #"+partial[2];
      const group=rules.get(expected);
      if(group?.size===1){
        const entry=[...group.values()][0];
        const key=sentenceKey(entry.text);
        stats.incomplete=(stats.incomplete??0)+1;
        audit.rejected++;
        if(seenChanges.has(key))return "";
        seenChanges.add(key);
        return start+prefix+entry.text.slice(0,-1)+" ["+entry.id+"].";
      }
    }
    const simple=lookup(clean);
    if(simple && /^in patch .* changed from /.test(sentenceKey(simple.text))){
      const key=sentenceKey(simple.text);
      if(seenChanges.has(key))return "";
      seenChanges.add(key);
    }
    const parts=simple?[clean]:clean.split(/,? and (?=[A-Z])/);
    if(parts.length>2 || (!simple && parts.length!==2))return raw;
    const matches=parts.map((s:string)=>lookup(s));
    if(matches.some((m:unknown)=>!m))return raw;
    if(parts.length>1)stats.split=(stats.split??0)+1;
    const previous=content.match(/\[(D\d+)\]$/i)?.[1];
    const result=parts.map((part:string,i:number)=>{
      const rule=matches[i]!;
      if(previous && previous!==rule.id)stats.rebound=(stats.rebound??0)+1;
      if(!previous)stats.added=(stats.added??0)+1;
      const exact=sentenceKey(part)===sentenceKey(rule.text);
      const count=part.match(/\b\d+(?:\.\d+)?(?:%| seconds\b)/gi)?.length??0;
      // Correct only a unique, fully scoped numeric template. Keep the
      // player's values, examples, signs, qualifiers and version IDs intact.
      if(!exact && count){
        audit.rejected++;
        // The final corrected values are counted once by reviewDefaults.
      }
      let line=exact?part+".":rule.text;
      if(rule.delta && !expanded && !/\b(?:previously|changed from|increased from|reduced from)\b/i.test(body)){
        line=rule.delta;
        stats.patchContext=(stats.patchContext??0)+1;
        expanded=true;
      }
      return line.slice(0,-1)+" ["+rule.id+"].";
    });
    return start+prefix+result.join(" ");
  });
}

// Bind defaults to their own subject, unit and verified database path.
export function reviewDefaults(body:string,articles:GamePage[],audit:{checked:number;rejected:number}){
  const values=new Map<string,Set<string>>();
  const rules=new Set<string>();
  for(const page of articles){
    if(page.origin==="patch" && referenceLink(page.url)?.tier==="official"){
      for(const rule of patchRules(page.body,page.name))rules.add(sentenceKey(rule));
      continue;
    }
    if(page.origin!=="skill" || page.url!=="https://poe2db.tw/us/"+page.name.replaceAll(" ","_")) continue;
    for(const rule of boundRules(page.body)) rules.add(sentenceKey(rule));
    for(const fact of glossaryFacts(page.name,page.body)){
      const m=sentenceKey(fact).match(/^(.+?) (\d+(?:%| seconds)) by default$/);
      if(!m)continue;
      const set=values.get(m[1])??new Set<string>();
      set.add(m[2]);
      values.set(m[1],set);
    }
  }
  if(!values.size && !rules.size)return body;
  return body.replace(/[^\n]+?(?=[.!?](?:\s|$)|\n|$)[.!?]?/g, sentence=>{
    const plain=sentence.replace(/\[(?:[CD]?\d+)\]/gi,"").trim().replace(/^(?:[-•]|\d+[.)])\s+/,"").replace(/\s+\.$/,".");
    if(rules.has(sentenceKey(plain))){
      audit.checked+=plain.match(/\d+(?:%| seconds?\b)/gi)?.length??0;
      return sentence;
    }
    const m=sentenceKey(plain).match(/^(.+?) (\d+(?:\.\d+)?(?:%| seconds)) by default$/);
    if(!m)return sentence;
    const options=values.get(m[1]);
    if(options?.size!==1)return sentence;
    const correct=[...options][0];
    audit.checked++;
    if(options.has(m[2]))return sentence;
    audit.rejected++;
    return sentence.replace(/\d+(?:\.\d+)?(?:\s*%|\s+(?:seconds?|secs?))(?!\])/i,correct);
  });
}
function passages(s: string) {
  return s.split(/(?<=[.!?])\s+|[。！？\n]/).map(v=>v.trim()).filter(Boolean);
}
function percentages(s: string) {
  return [...s.normalize("NFKC").replace(/[−–]/g,"-")
    .matchAll(/([+-]?)\s*(\d+(?:\.\d+)?)\s*%/g)]
    .map(m => Number(m[1]+m[2]));
}

// Split dense prose only after citation numbering. Preserve Markdown lists,
// headings, decimals and the connection between each sentence and its links.
function readableParagraphs(answer: string) {
  return answer.split("\n").map(line => {
    if (line.length < 290 || /^\s*(?:[-*•#>|`]|\d+[.)]\s)/.test(line)) return line;
    const blocks: string[] = [];
    for (const sentence of line.split(/(?<=[.!?])\s+(?=(?:\*\*)?[A-Z])|(?<=[。！？])(?=[^\s\[])/)) {
      const last = blocks.at(-1);
      if (last && (last.length < 105 || last.length + sentence.length < 255))
        blocks[blocks.length - 1] += (/[。！？]$/.test(last) ? "" : " ") + sentence;
      else blocks.push(sentence);
    }
    return blocks.join("\n\n");
  }).join("\n");
}

export function linkAnswer(
  text: string,
  rows: unknown[],
  reports: PlayerReport[] = [],
  upgrades: ReadonlyMap<string, string> = new Map(),
  articles: GamePage[] = [],
  subjects: {name:string;aliases?:string[];kind?:string;body?:string}[] = [],
  plan?: VersionPlan,
  { reportMatches, searchWithoutRows }: {
    reportMatches?: (body:string) => boolean;
    searchWithoutRows?: boolean;
  } = {},
) {
  const pages = new Map<string, { url: string; title: string }>();
  const snippets = new Map<string, string[]>();
  const ids = new Map<number, string | null>();
  const returnedUrls = new Map<string, string>();
  const rejected: Record<string, number> = {};
  const indexedExcerpts=new Map<number,string[]>();
  const staleWiki=new Map<number,string>();
  const audit: {
    index: number | null;
    domain?: string;
    reason?: string;
    versionField?:string;
    leadTrimmed?:boolean;
    url?: string;
  }[] = [];
  const conflicts = new Set<number>();
  function count(reason: string) {
    rejected[reason] = (rejected[reason] ?? 0) + 1;
  }
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const { url, name, title, index } = row as Record<string, unknown>;
    const inspected = inspectReference(url);
    const rawSnippet=(row as {snippet?:unknown}).snippet;
    // Reference pages often append a changelog after a current definition.
    // Discard that suffix before both screening and claim matching; never
    // reinterpret a dated heading or promote text found only in history.
    const snippet=typeof rawSnippet==="string" && typeof inspected!=="string" &&
      ["poe2wiki.net","poe2db.tw"].includes(inspected.host) && plan?.currentRules && !plan.comparison
      ? currentDefinition(rawSnippet) : rawSnippet;
    const versionField=plan && (Object.entries({name,title}).find(([,v])=>typeof v==="string" && !usableSource(v,plan.targets))?.[0]??
      (snippet==="" && !!rawSnippet?"history_only":typeof snippet==="string" && !usableSource(snippet,plan.targets)?"snippet":undefined));
    const wrongPatch=!!versionField;
    const evidence=[name,title,snippet].filter(v=>typeof v==="string").join(" ");
    const offTopic = plan?.incoming && typeof inspected !== "string" &&
      ((inspected.host==="poebuilds.cc" && !/\b(?:damage taken|survival|defences|mitigation)\b/i.test(evidence)) || offensiveOnly(evidence));
    const body = (row as {snippet?:unknown}).snippet;
    const mismatch = reportMatches && typeof inspected !== "string" &&
      inspected.tier === "community" && typeof body === "string" && !reportMatches(body);
    const result = wrongPatch ? "wrong_patch" : offTopic ? "off_topic" : mismatch ? "community_topic" : typeof inspected !== "string" && inspected.host.endsWith("nga.cn") &&
      !/(?:\bpoe\s*2\b|path of exile\s*2|流放之路\s*2|流亡黯道\s*2)/i.test(
        [name, title, (row as {snippet?:unknown}).snippet].filter(v=>typeof v === "string").join(" "))
      ? "community_topic" : inspected;
    const link = typeof result === "string" ? undefined : result;
    const n = providerIndex(index);
    const reason = typeof result === "string" ? result : undefined;
    if(n!==null && (versionField==="snippet" || versionField==="history_only") && plan?.currentRules && !plan.comparison &&
      typeof inspected!=="string" && inspected.host==="poe2wiki.net"){
      const key=wikiSubject(inspected.url);
      if(key)staleWiki.set(n,key);
    }
    audit.push({
      versionField,
      leadTrimmed:snippet!==rawSnippet || undefined,
      index: n,
      domain: sourceDiagnostics([row])[0],
      reason,
      url: link?.url,
    });
    if (n === null) count("invalid_index");
    else {
      const target = link?.url ?? null;
      if (ids.has(n) && ids.get(n) !== target) conflicts.add(n);
      ids.set(n, target);
    }
    if (!link || typeof url !== "string") {
      count(reason ?? "invalid_url");
      continue;
    }
    if (typeof snippet === "string" && snippet.trim()) {
      const excerpts = snippets.get(link.url) ?? [];
      const excerpt = snippet.trim().slice(0, 1800);
      if (!excerpts.includes(excerpt) && excerpts.length < 8)
        excerpts.push(excerpt);
      snippets.set(link.url, excerpts);
      if(n!==null){
        const own=indexedExcerpts.get(n)??[];
        if(own.length<8 && !own.includes(excerpt))own.push(excerpt);
        indexedExcerpts.set(n,own);
      }
    }
    returnedUrls.set(articleKey(url), link.url);
    const label = [name, title].find(
      (v): v is string =>
        typeof v === "string" &&
        !!v.trim() &&
        !hasNonLatinText(v) &&
        !/[<>\r\n]|https?:/i.test(v),
    );
    if (!pages.has(link.url) || pages.get(link.url)?.title === link.host)
      pages.set(link.url, {
        title: label?.trim().slice(0, 160) || link.host,
        url: link.url,
      });
  }
  if (conflicts.size) rejected.conflicting_index = conflicts.size;
  const providerAvailable = pages.size;
  const providerCited = new Set<string>();
  const reportCited = new Set<string>();
  // Community IDs cannot collide with Tencent's own result IDs.
  const community = reports.map((report) => {
    if (plan && (!usableSource(report.name,plan.targets) || !usableSource(report.body,plan.targets))) return;
    const ref = referenceLink(report.url);
    if (
      !ref ||
      (ref.tier !== "community" &&
        !(
          report.origin === "feedback" &&
          /^https:\/\/pathofexile2\.com\/en\/community\/post\/\d+$/.test(
            ref.url,
          )
        ))
    )
      return;
    if (!pages.has(ref.url))
      pages.set(ref.url, { url: ref.url, title: report.name });
    return ref.url;
  });
  const independentCited = new Set<string>();
  const independent = articles.map((p) => {
    if (plan && (!usableSource(p.name,plan.targets) || !usableSource(p.body,plan.targets))) return;
    const ref = referenceLink(p.url);
    if (
      !ref ||
      ref.host !==
        {
          patch:"pathofexile2.com", way:"poe2way.com", web:ref.tier==="guide"?ref.host:"",
          wiki: "poe2wiki.net",
          guide: "poe2startertools.com",
          field: "pathofexile2wiki.wiki",
          skill: "poe2db.tw",
        }[p.origin]
    )
      return;
    if (!pages.has(ref.url))
      pages.set(ref.url, { url: ref.url, title: p.name });
    return ref.url;
  });
  const cited = new Map<string, number>();
  // A provider row, an independent article and a player report can share a
  // URL. Keep their evidence separate until each marker has passed review.
  const verifiedProviderIds=new Set<number>();
  const candidates: {
    providerId?:number;
    url: string;
    excerpts: string[];
    channel: Set<string>;
  }[] = [];
  const slots = new Map<string, number>();
  let samePageChecks=0;
  const misses = new Map<number, number>();
  let missing = 0;
  function mark(
    url: string | undefined,
    reason: string,
    origin?: { id: string; body: string; channel: Set<string> },
    providerId?:number,
  ) {
    if (!url) {
      missing++;
      count(reason);
      return "";
    }
    // A link-only result can use an independently retrieved copy of that
    // exact canonical page. Never borrow a different page or override text.
    const own=providerId===undefined?snippets.get(url):indexedExcerpts.get(providerId);
    if (!origin && !own?.length) {
      const i=independent.indexOf(url);
      const j=community.indexOf(url);
      if (i>=0) origin={id:"D"+(i+1),body:articles[i].body,channel:independentCited};
      else if (j>=0) origin={id:"C"+(j+1),body:reports[j].body,channel:reportCited};
      if (origin) samePageChecks++;
    }
    const key = origin?.id ?? (providerId===undefined?url:"P"+providerId);
    if (!slots.has(key)) {
      candidates.push({
        url,
        providerId:origin?undefined:providerId,
        excerpts: origin ? [origin.body] : (own ?? []),
        channel: origin?.channel ?? providerCited,
      });
      slots.set(key, candidates.length);
    }
    return "[" + slots.get(key) + "]";
  }
  function byIndex(key: string, destination?: string) {
    const n = providerIndex(key);
    const url = n === null ? undefined : ids.get(n);
    const reason =
      n !== null && conflicts.has(n)
        ? "ambiguous_marker"
        : url === null
          ? "filtered_marker"
          : !url
            ? "unknown_marker"
            : destination !== undefined && destination !== url
              ? "mismatched_link"
              : "";
    if (reason && n !== null && (misses.has(n) || misses.size < 64))
      misses.set(n, (misses.get(n) ?? 0) + 1);
    return mark(reason ? undefined : (url ?? undefined), reason,undefined,n??undefined);
  }

  const normalized = normalizeMarkers(
    stripEvidenceTags(text)
      .replace(
        /[\[【][ \t]*((?:[CD]?\d{1,3}[ \t]*[,，][ \t]*)+[CD]?\d{1,3})[ \t]*[\]】]/gi,
        (_, group: string) =>
          group
            .split(/\s*[,，]\s*/)
            .map((id) => "[" + id + "]")
            .join(""),
      )
      .replace(/【\s*([CD][1-9]\d?)\s*】|\[\s*([CD][1-9]\d?)\s*\]/gi,
        (_, wide, narrow) => "[" + (wide || narrow) + "]")
      .replace(/\[\[(\d+)\]\((https?:\/\/[^\s)]+)\)\]/gi, "[$1]($2)")
      .replace(/\[[GF]\d+\]|【[GF]\d+】/gi, "")
      .replace(
        /\[\[?(?:sources?|citations?|ref)\s*:?\s*(\d+(?:\s*[,，]\s*\d+)*)\]\]?|【\s*(\d+)†source】/gi,
        (_, a, b) => "[" + (a || b) + "]",
      ),
  );
  function matchedUrl(href: string) {
    const verified = upgrades.get(href) ?? href;
    return referenceLink(verified)
      ? returnedUrls.get(articleKey(verified))
      : undefined;
  }
  // Only index vetted passages. Preserve rejected markers for diagnostics, and
  // leave conflicting IDs and explicit links untouched for the normal review.
  const exact = new Map<string,string>();
  const observations: {id:string; line:string}[] = [];
  function wikiSubject(url:string){
    const u=new URL(url);
    if(!/^(?:www\.)?poe2wiki\.net$/.test(u.hostname))return;
    const title=u.pathname==="/w/index.php" ? u.searchParams.get("title"):
      u.pathname.match(/^\/wiki\/([^/]+)$/)?.[1];
    if(title && /^[a-z0-9_ '()-]{2,90}$/i.test(title))return title.replaceAll("_"," ").toLowerCase();
  }
  function boundRecord(url:string){
    const u=new URL(url);
    const key=wikiSubject(url)??(/^(?:www\.)?poe2db\.tw$/.test(u.hostname) &&
      u.pathname.startsWith("/us/") ? u.pathname.slice(4).replaceAll("_"," ").toLowerCase() : undefined);
    if(!key || plan?.comparison || plan?.currentRules===false)return;
    return subjects.find(s=>s.kind==="passives" && s.body && s.name.toLowerCase()===key);
  }
  // Bind isolated tooltip lines only on the matching canonical database
  // page and only if the game record and the retrieved text agree exactly.
  function evidenceLines(url:string,body:string){
    const lines=passages(body);
    const ref=referenceLink(url);
    if(!ref || !["poe2wiki.net","poe2db.tw"].includes(ref.host) || plan?.comparison || plan?.currentRules===false)return lines;
    const record=boundRecord(url);
    if(!record?.body)return lines;
    const effects=new Set(passages(record.body).map(sentenceKey));
    // Don't turn a historical statement or a qualified paragraph into a bare rule.
    if(/\b(?:previously|formerly|prior to|used to|before patch|historical|legacy)\b/i.test(body))return lines;
    return lines.concat(lines.filter(l=>effects.has(sentenceKey(l))).map(l=>record.name+": "+l));
  }
  function indexEvidence(id:string, url:string|undefined, body:string, player=false) {
    if (!url) return;
    const tier = referenceLink(url)?.tier;
    for (const line of evidenceLines(url,body)) {
      if (line.length > 400 || line.length < 10) continue;
      if (player || tier==="community") {
        if (observations.length<120) observations.push({id,line});
        continue;
      }
      const key=sentenceKey(line);
      if(tier==="guide" && (percentages(line).length || /\b(?:fixed in patch|confirmed bug|guaranteed fix)\b/i.test(line))) continue;
      if (key.length>=18 && !exact.has(key) && !/^(?:it|this|they|that|these|those)\b/i.test(key))
        exact.set(key,id);
    }
  }
  independent.forEach((url,i)=>{
    const article=articles[i];
    indexEvidence("D"+(i+1),url,article.body);
    if(article.origin==="patch")indexEvidence("D"+(i+1),url,patchRules(article.body,article.name).join("\n"));
  });
  community.forEach((url,i)=>indexEvidence("C"+(i+1),url,reports[i].body,true));
  independent.forEach((url,i)=>{
    const article=articles[i];
    if(url && article.origin==="skill" && new URL(url).pathname==="/us/"+article.name.replaceAll(" ","_"))
      indexEvidence("D"+(i+1),url,[...glossaryFacts(article.name,article.body),...boundRules(article.body)].join("\n"));
  });
  for (const [id,url] of ids) {
    if (!url || conflicts.has(id)) continue;
    for (const snippet of indexedExcerpts.get(id) ?? []) indexEvidence(String(id),url,snippet);
  }
  function statSupported(claim:string,url:string,excerpt:string){
    const record=boundRecord(url);
    if(!record || /\b(?:previously|formerly|prior to|used to|before patch|historical|legacy)\b/i.test(excerpt))return false;
    const parsed=namedStat(claim,[record]);
    if(!parsed || parsed.claim.value!==parsed.rule.value)return false;
    const lines=passages(excerpt);
    if(lines.some(l=>{
      const whole=namedStat(l,[record]);
      return whole && whole.claim.prefix===parsed.claim.prefix && statKey(whole.claim)===statKey(parsed.rule) &&
        whole.claim.value===parsed.rule.value;
    }))return true;
    if(parsed.claim.prefix && !lines.some(l=>sentenceKey(l)===parsed.claim.prefix))return false;
    return lines.some(l=>{
      const bound=namedStat(record.name+": "+l,[record])??namedStat(l,[record]);
      return bound && statKey(bound.claim)===statKey(parsed.rule) &&
        bound.claim.value===parsed.rule.value && !bound.claim.prefix;
    });
  }
  let supplementalCandidates=0,revisionMatches=0;
  const blocked = new Set(audit.filter(row=>row.reason && !["unknown_domain","vault_path","editorial_path","guide_path"].includes(row.reason)).map(row=>row.index));
  const enriched = normalized.replace(/[^\n。！？]+?(?:[.!?](?=\s|$)|[。！？]|(?=\n|$))/g,
    (sentence) => {
      // A stale result cannot prove a claim. Only replace its marker
      // with independently verified text on the same current wiki topic.
      const single=sentence.match(/^([^\[\]【】\n]{12,420}?)\s*\[(\d{1,3})\]([.。]?)$/);
      const original=single && ids.get(+single[2]);
      const topic=single && (staleWiki.get(+single[2]) || (original && wikiSubject(original)));
      if(single && topic && !plan?.comparison && plan?.currentRules!==false && !conflicts.has(+single[2]) &&
         audit.filter(a=>a.index===+single[2]).length===1){
        const claim=single[1].trim().replace(/^[-•]\s+/,"");
        if(original && indexedExcerpts.get(+single[2])?.some(body=>statSupported(claim,original,body) || evidenceLines(original,body).some(line=>sentenceKey(line)===sentenceKey(claim))))return sentence;
        const i=independent.findIndex((url,j)=>url && articles[j].origin==="wiki" &&
          wikiSubject(url)===topic &&
          (evidenceLines(url,articles[j].body).some(line=>sentenceKey(line)===sentenceKey(claim)) ||
           statSupported(claim,url,articles[j].body)));
        if(i>=0){
          revisionMatches++;
          return single[1]+" [D"+(i+1)+"]"+single[3];
        }
      }
      // A confirmed search with no metadata can still have numeric markers.
      // Keep the orphan in diagnostics. Only credit an exact independent match.
      if (/https?:|[\[\]【】]/i.test(sentence.replace(/\[(\d+)\]/g,(raw,n)=>
        !blocked.has(+n) && !conflicts.has(+n) &&
        (ids.get(+n)===null || (searchWithoutRows && !rows.length)) ? "" : raw))) return sentence;
      const clean = sentence.replace(/\[\d+\]/g,"").trim().replace(/^(?:[-•]|\d+[.)])\s+/,"").replace(/\s+([.。])$/,"$1");
      if (!clean || clean.length>420 || /[?!！？]$/.test(clean)) return sentence;
      const key=sentenceKey(clean);
      const statIndex=clean.includes("%") && !sentence.includes("[") ?
        independent.findIndex((url,i)=>url && statSupported(clean,url,articles[i].body)) : -1;
      const id=exact.get(key) ?? (statIndex>=0?"D"+(statIndex+1):undefined) ?? (/^(?:(?:a|one) |有玩家|一名玩家|プレイヤー|한 플레이어|un |ein )/i.test(clean)
        ? observations.find(o=>reportedSetup(clean.replace(/[.。]$/,""),o.line))?.id : undefined);
      if (!id || (sentence.includes("[") && !/^[DC]/.test(id))) return sentence;
      supplementalCandidates++;
      return sentence.replace(/([.。]?)$/, " ["+id+"]$1");
    });
  // One pass: a new display number must never be interpreted as a provider ID.
  const mapped = enriched
    .replace(
      /\[([^\]\n]{1,180})\]\((https?:\/\/[^\s)]+)\)|https?:\/\/[^\s<>]+|\[([CD]?\d+)\]/gi,
      (raw: string, label?: string, href?: string, key?: string) => {
        if (key && /^D/i.test(key))
          return mark(
            independent[Number(key.slice(1)) - 1],
            "unknown_article",
            {
              id: key.toUpperCase(),
              body: articles[Number(key.slice(1)) - 1]?.body ?? "",
              channel: independentCited,
            },
          );
        if (key && /^C/i.test(key))
          return mark(community[Number(key.slice(1)) - 1], "unknown_report", {
            id: key.toUpperCase(),
            body: reports[Number(key.slice(1)) - 1]?.body ?? "",
            channel: reportCited,
          });
        if (key) return byIndex(key);
        if (!href || !label) {
          // A bare permalink is usable only if it matches an approved search row.
          const bare = raw.replace(/[.,;!?)\]]+$/, "");
          return (
            mark(matchedUrl(bare), "unmatched_link") + raw.slice(bare.length)
          );
        }
        const url = matchedUrl(href);
        if (/^\d+$/.test(label.trim())) return byIndex(label.trim(), url ?? "");
        const visible = label.replace(/https?:\/\/\S+/gi, "").trim();
        return [visible, mark(url, "unmatched_link")].filter(Boolean).join(" ");
      },
    )
    .replace(/(\[\d+\])(?:[ \t]*\1)+/g, "$1")
    .replace(/[ \t]+([,.;!?])/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
  const ordered = [
    ...candidates.map((c) => pages.get(c.url)!),
    ...pages.values(),
  ];
  const labels = [
    ...new Set(
      articles
        .filter((a) => a.origin==="skill" || a.origin==="wiki")
        .map((a) => a.name.toLowerCase()),
    ),
  ].sort((a, b) => b.length - a.length);
  const claimChecks = { ...(revisionMatches?{revisionMatches}:{}), matched: 0, unknown: 0, removed: 0, supplementalCandidates, samePageChecks, percentChecked: 0, percentMismatch: 0 };
  const reportUrls = new Set(community);
  // Check the excerpt on the cited page only. Never substitute an adjacent ID.
  const reviewed = mapped.replace(/\[(\d{1,3})\]/g, (marker, num, offset) => {
    const candidate = candidates[Number(num) - 1];
    if (!candidate) return "";
    const source = pages.get(candidate.url)!;
    const original = claimAt(mapped, offset)
      .replace(/^(?:check|tip|example|first|next|then|step \d+):[ \t]+/i, "");
    // Only bind a localised name when the catalogue identifies one subject.
    const aliases=subjects.flatMap(({name,aliases})=>(aliases??[])
      .filter(alias=>alias.length>=2 && original.startsWith(alias))
      .map(alias=>({name,alias}))).sort((a,b)=>b.alias.length-a.alias.length);
    const first=aliases[0];
    const claim=first && !aliases.some(x=>x.alias===first.alias && x.name!==first.name)
      ? first.name + " " + original.slice(first.alias.length).trimStart() : original;
    const tier = reportUrls.has(source.url)
      ? "community"
      : referenceLink(source.url)?.tier;
    if (plan?.incoming && offensiveOnly(claim)) {
      claimChecks.removed++;
      count("off_topic_claim");
      return "";
    }
    const hardFact =
      /官方确认|官方確認|已证实|保证修复|公式確認|공식 확인|\b(?:confirmed bug|officially confirmed|guaranteed fix|fixed in patch)\b/i.test(
        claim,
      );
    const exactStat =
      /\b\d+(?:\.\d+)?[ -]*(?:%|(?:metres?|meters?|seconds?|mana|damage|radius|missiles?|arrows?|seals?|chains?|charges?|projectiles?|stacks?|spirit|cooldown|life|armour|resistance)\b)/i.test(
        claim,
      );
    const clean = claim.toLowerCase().replace(/^(?:the |for |using )/, "");
    const subject = labels.find(
      (l) =>
        clean === l ||
        clean.startsWith(l + " ") ||
        clean.startsWith(l + "'s") ||
        clean.startsWith(l + "’s"),
    );
    const named = claim.match(
      /^(?:The )?([A-Z][a-z'’-]+(?: [A-Z][a-z'’-]+){0,4})(?= (?:is|has|fires|creates|deals|chains|triggers|grants|repeats|can|cannot|requires|adds|gives)\b)/,
    )?.[1];
    const topic =
      subject ??
      (named && !/^(It|This|That|You|They|He|She)$/.test(named)
        ? named.toLowerCase()
        : undefined);
    // Shared skill names or generic verbs alone do not establish an effect.
    // Require the damage type and the supporting words in the same sentence.
    const damageTypes = [
      ...claim.matchAll(
        /\b(cold|fire|lightning|physical|chaos|elemental) damage\b/gi,
      ),
    ].map((m) => m[1].toLowerCase());
    // A rule describing an effect cannot by itself justify an economic
    // recommendation, an alternative reward or a destructive outcome.
    const alternative = /\b(?:instead(?: of)?|rather than|in place of|alternative reward|can (?:choose|take|opt for)|can be taken|choose between|either .{1,90} or)\b/i;
    const conditions = [
      /\b(?:sell(?:ing)?|resale|profitable|profit|market value|opportunity (?:value|cost)|prices?|cheaper|worth more|trade value)\b/i,
      /\b(?:destroy(?:s|ed)?|consum(?:e|es|ed)|irreversible|permanently lost)\b/i,
      alternative,
      /\b(?:trad[e]?able|trade it|can be (?:traded|sold)|can sell)\b/i,
      /\b(?:once per|single[- ]use|one use|only once|one time)\b/i,
    ];
    const required = conditions.filter(pattern => pattern.test(claim));
    const stated = plan ? versionScopes(claim) : [];
    const scope = stated.length ? stated : plan?.targets;
    const values = percentages(claim);
    if (values.length) claimChecks.percentChecked++;
    let compatibleValues=false;
    const matched = (tier==="database" && values.length===1 && candidate.excerpts.some(excerpt=>statSupported(claim,candidate.url,excerpt))) || candidate.excerpts.some((excerpt) =>
      [...evidenceLines(candidate.url,excerpt), ...(tier==="official"?patchRules(excerpt,source.title):[]), ...(tier==="database" && referenceLink(source.url)?.host==="poe2db.tw" &&
        new URL(source.url).pathname==="/us/"+source.title.replaceAll(" ","_") ? [...glossaryFacts(source.title,excerpt),...boundRules(excerpt)] : [])].some((line) => {
        const snippet = line.trim();
        if (scope && (!usableSource(snippet,scope) || !usableSource(source.title,scope))) return false;
        if (plan?.comparison && stated.length && !versionScopes(source.title+" "+snippet).length)
          return false;
        if (tier === "community" && reportedSetup(claim, snippet)) {
          compatibleValues=true;
          return true;
        }
        const primary = tier==="database" || tier==="official";
        const sameMeaning = sentenceKey(claim)===sentenceKey(snippet);
        // A marker for a compound assertion must establish both halves.
        if(!sameMeaning && /[;；]|\b(?:and|but|so)\s+(?:you|it|they|this|those|these|your|their)\b/i.test(claim)){
          const parts=claim.split(/[;；]|\b(?:and|but|so)\s+(?=you\b|it\b|they\b|this\b|those\b|these\b|your\b|their\b)/i);
          if(parts.some(p=>!sentenceKey(snippet).includes(sentenceKey(p))))return false;
        }
        if (values.length) {
          const actual = percentages(snippet);
          if (values.length!==actual.length || values.some((n,i)=>n!==actual[i])) return false;
          // Matching digits alone cannot tie a stat to its damage type, cap,
          // target or exception. Allow typography differences, not omitted qualifiers.
          const statKey=(s:string)=>sentenceKey(s).replace(/[−–]/g,"-").replace(/\s+%/g,"%").replace(/^the /,"");
          if (statKey(claim)!==statKey(snippet) && !translatedMatch(claim,snippet,tier)) return false;
          compatibleValues=true;
          if (tier==="official" || tier==="database") return true;
        }
        if (translatedMatch(claim,snippet,tier)) return true;
        if (primary && sameMeaning && sentenceKey(claim).length>=12 && /\p{L}/u.test(claim)) return true;
        if (!sameMeaning && /\bfrom\s+\d+(?:\.\d+)?(?:\s+[a-z]+)?\s+to\s+\d/i.test(claim)) return false;
        if (tier==="guide" && sameMeaning && !exactStat && !hardFact &&
            !/\d|\b(?:patch|nerf|buff|bug|hotfix|guaranteed|always|never)\b/i.test(claim) &&
            sentenceKey(claim).split(/\s+/).length>=5) return true;
        if (tier === "community" && (exactStat || /\d/.test(claim))) return false;
        if (tier === "community" && !/^(?:(?:some|other|a|one) )?(?:players?|redditors?|community members?) (?:have )?(?:report(?:s|ed)?|observed|noticed|suggest(?:s|ed)?|suspect(?:s|ed)?)\b/i.test(claim)) return false;
        if (required.some(pattern => !pattern.test(snippet))) return false;
        // Preserve numerical ceilings and eligibility. "Up to N" is not
        // "always N", and a rule for an unmodified item may differ.
        const cap = snippet.match(/\b(?:up to|at most|maximum of)\s+(\d+)\s+([a-z]+)\b/i);
        if (cap && new RegExp("\\b" + cap[1] + "\\s+" + cap[2] + "\\b", "i").test(claim) &&
            !/\b(?:up to|at most|maximum of|as many as)\b/i.test(claim)) return false;
        for (const [positive, negative] of [
          [/\bcorrupted\b/i, /\buncorrupted\b/i],
          [/\b(?:tradable|tradeable)\b/i, /\b(?:untradable|untradeable|account.bound)\b/i],
        ]) {
          if ((positive.test(claim) && negative.test(snippet) && !positive.test(snippet)) ||
              (negative.test(claim) && positive.test(snippet) && !negative.test(snippet))) return false;
        }
        const evidence = (source.title + " " + snippet).toLowerCase();
        if (
          topic &&
          !(" " + evidence.replace(/[^a-z0-9'’-]+/g, " ") + " ").includes(
            " " + topic + " ",
          )
        )
          return false;
        if (
          damageTypes.some(
            (type) => !snippet.toLowerCase().includes(type + " damage"),
          )
        )
          return false;
        if (
          tier === "database" &&
          /\b(?:support gem|the [a-z '-]{2,35} support (?:is|adds|has|grants|gives|fires|can)|supported (?:attacks?|skills?))\b/i.test(
            claim,
          ) &&
          !/\bsupport(?:s|ed|ing)?\b/i.test(evidence)
        )
          return false;
        // Shared terms alone cannot swap the affected side or turn a restriction
        // into a general rule. Preserve the target and conditional clause.
        if (!sameMeaning) {
          for (const [a,b] of [
            [/\b(?:enemies|enemy|monsters?|foes?)\b/i,/\b(?:player|you|yourself|allies)\b/i],
            [/\b(?:taken|received|incoming)\b/i,/\b(?:dealt|outgoing)\b/i],
          ]) {
            if ((a.test(claim)&&b.test(snippet)&&!a.test(snippet)) ||
                (b.test(claim)&&a.test(snippet)&&!b.test(snippet))) return false;
          }
          const condition = sentenceKey(snippet).match(/\b(?:only if|unless|only while|only when|except when)\b[^,;]*/);
          if (condition && !sentenceKey(claim).includes(condition[0])) return false;
        }
        return validateCitations(claim + " [1]", [
          {
            title: source.title,
            snippet,
            tier,
            kind: tier === "community" ? "unverified player report" : "excerpt",
          },
        ]).endsWith("[1]");
      }),
    );
    // A guide or a player anecdote is not a stat table. Reject precise
    // claims if we cannot tie the quantity to this passage and its units.
    if (
      !matched ||
      (hardFact && tier !== "official") ||
      (exactStat && tier === "guide")
    ) {
      claimChecks.removed++;
      if (values.length && !compatibleValues && candidate.excerpts.length) claimChecks.percentMismatch++;
      if (!candidate.excerpts.length) claimChecks.unknown++;
      count(
        candidate.excerpts.length ? "unsupported_claim" : "missing_excerpt",
      );
      return "";
    }
    claimChecks.matched++;
    candidate.channel.add(candidate.url);
    if(candidate.providerId!==undefined)verifiedProviderIds.add(candidate.providerId);
    return marker;
  });
  // Never present a failed community attribution as an established report.
  // Keep unrelated advice and claims with validated community markers intact.
  let disclosed = reportCited.size > 0;
  const guarded = reviewed.replace(/[^\n。！？]+?(?:[.!?](?=\s|$)|[。！？]|(?=\n|$))/g, sentence => {
    if (!/^\s*(?:[-•]\s*)?(?:(?:yes[,!]\s*)?you(?:'re|’re| are) not alone\b|(?:one|a|other|many|several|some) (?:players?|forum users?|redditors?) (?:have |also )?(?:reported|noticed|observed|described|said|experienced)\b)/i.test(sentence)) return sentence;
    if ([...sentence.matchAll(/\[(\d+)\]/g)].some(m => {
      const url = candidates[Number(m[1])-1]?.url;
      return url && (reportUrls.has(url) || referenceLink(url)?.tier === "community");
    })) return sentence;
    count("unverified_report");
    if (disclosed) return " ";
    disclosed = true;
    return " I couldn't confirm a matching player report.";
  });
  const view = citationView(guarded, ordered);
  // A removed citation must not leave prose pointing to a nonexistent link.
  const prose = view.cited ? view.body : view.body.replace(
    /[ \t]+(?:in|from|according to) (?:the )?(?:linked|supplied|provided) (?:community |game )?(?:reference|guide|source|excerpt)(?=[.,;: ]|$)/gi,"");
  const answer = readableParagraphs(prose.trim());
  if (!answer) throw Error("Empty answer after removing unsupported links.");
  const sources = view.entries.map((e) => e.source);
  for (const [i, source] of sources.slice(0, view.cited).entries())
    cited.set(source.url, i + 1);
  for (const channel of [providerCited, independentCited, reportCited])
    for (const url of channel) if (!cited.has(url)) channel.delete(url);
  // No raw URL, user query, page title or snippet goes into logs.
  const indexTrace = audit.map(({ index, domain, reason, url, versionField, leadTrimmed }) => ({
    versionField,leadTrimmed,
    index,
    domain,
    state:
      reason ??
      (index === null
        ? "invalid_index"
        : conflicts.has(index)
          ? "conflict"
          : url && verifiedProviderIds.has(index)
            ? "cited_page"
            : "background"),
    display:
      !reason &&
      index !== null &&
      !conflicts.has(index) &&
      url &&
      verifiedProviderIds.has(index)
        ? cited.get(url)
        : undefined,
  }));
  return {
    answer,
    sources,
    missing,
    cited: cited.size,
    rejected,
    indexTrace,
    unmatchedIds: Object.fromEntries(misses),
    providerAvailable,
    providerCited: providerCited.size,
    independentCited: independentCited.size,
    citedByChannel: Object.fromEntries([...new Set(articles.map(p=>p.origin))].map(origin=>[origin,
      new Set(articles.filter(p=>p.origin===origin && independentCited.has(p.url)).map(p=>p.url)).size])),
    claimChecks,
    feedbackCited: reports.filter(
      (r) => r.origin === "feedback" && reportCited.has(r.url),
    ).length,
    forumCited: reports.filter(
      (r) => r.origin === "forum" && reportCited.has(r.url),
    ).length,
    archiveCited: reports.filter(
      (r) => r.origin === "archive" && reportCited.has(r.url),
    ).length,
  };
}
