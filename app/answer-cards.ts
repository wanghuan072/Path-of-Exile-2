import { screenPath, screenshotContext } from "./screenshot-context";
export const cardKinds = {
  screen:"Explore",passives:"Passive tree",
  "skill-gems":"Skill gem", "support-gems":"Support gem",
  modifiers:"Related modifiers", items:"Equipment", currency:"Currency", classes:"Class",
  "bosses/campaign":"Campaign boss", "bosses/endgame":"Endgame boss",
};
export type CardKind = keyof typeof cardKinds;
export type AnswerCard = {
  name:string; kind:CardKind; src:string; detail:string;
  entity?:string;
  frame?:{x:number;y:number;w:number;h:number};
  aliases?:string[]; path?:string;
};
export function cardHref(card: AnswerCard) {
  if(card.kind==="passives")return card.path && /^\/skill-tree\?node=\d+$/.test(card.path)?card.path:"/skill-tree";
  if(card.kind==="screen")return screenPath(card.path);
  return card.kind==="classes" ? card.path! :
    "/database/"+card.kind+"?q="+encodeURIComponent(card.name);
}

const normalize = (s:string) => s.replace(/[‘’]/g,"'").replace(/\s+/g," ").trim();
const token = /[a-z0-9]+|[\u3400-\u9fff]/gi;

// Build once per browser session, so opening a chat with many replies
// doesn't compile thousands of regular expressions for each message.
export function cardIndex(cards:AnswerCard[]) {
  const names = new Map<string,{label:string;card:AnswerCard}|null>();
  for(const card of cards){
    for(const raw of [card.name,...(card.aliases??[])]){
      const label=normalize(raw);
      const key=label.toLowerCase();
      if(!key || (card.kind!=="modifiers" && /^(?:support|attack|block|life|mana|damage|armour|evasion|resistance|accuracy|chance|level|fire|cold|lightning|poison|ignite|shock|freeze|bleeding|burning|stun|pierce|chain|blind|rage|speed|strength|dexterity|intelligence|spirit|energy shield|critical hit|exposure|on hit)$/.test(key))) continue;
      const prior=names.get(key);
      if(prior===undefined) names.set(key,{label,card});
      else if(prior && (cardHref(prior.card)!==cardHref(card) || prior.card.src!==card.src))
        names.set(key,null);
    }
  }
  const buckets = new Map<string,{label:string;card:AnswerCard}[]>();
  for(const row of names.values()){
    if(!row)continue;
    const first=row.label.toLowerCase().match(token)?.[0];
    if(!first)continue;
    if(!buckets.has(first))buckets.set(first,[]);
    buckets.get(first)!.push(row);
  }
  for(const group of buckets.values())group.sort((a,b)=>b.label.length-a.label.length);
  return buckets;
}

export function matchCards(index:ReturnType<typeof cardIndex>, lines:string[], imageQuestion?:string){
  const seen=new Set<string>();
  const matches=new Map<number,AnswerCard[]>();
  const passiveIntent=/\b(?:passive|keystone|notable|skill tree|passives)\b|天赋|被动|基石/i.test((imageQuestion??"")+" "+lines.slice(0,4).join(" "));
  const screen=imageQuestion===undefined ? undefined :
    screenshotContext(imageQuestion)??screenshotContext(lines.slice(0,3).join(" "));
  const first=lines.findIndex(line=>line.trim().length>0);
  if(screen && first>=0){
    const {name,path,src,detail}=screen;
    matches.set(first,[{name,path,src,detail,kind:"screen"}]);
    seen.add(path);
  }
  scan: for(const [i,line] of lines.entries()){
    const text=normalize(line.replace(/\*\*/g,"").replace(/https?:\/\/\S+/gi,""));
    const lower=text.toLowerCase();
    let end=0;
    for(const hit of lower.matchAll(token)){
      const start=hit.index;
      if(start<end)continue;
      for(const {label,card} of index.get(hit[0])??[]){
        const next=start+label.length;
        if(!lower.startsWith(label.toLowerCase(),start))continue;
        if(/[a-z0-9]/i.test(label.at(-1)!) && /[a-z0-9]/i.test(lower[next]??""))continue;
        if(card.kind!=="modifiers" && !label.includes(" ") && text.slice(start,next)!==label)continue;
        if(card.kind==="passives" && !passiveIntent && !/\b(?:passive|keystone|notable|allocate)\b|天赋|被动/i.test(line))continue;
        if(card.kind==="modifiers" && /\b(?:chance to|chance of)\b/i.test(card.detail) &&
          /\b(?:deaths?|dying|survive|incoming|suffer|defen[cs]e|mitigation|avoid|taken|killing|immun\w*)\b|受到|防御|免疫|死亡/i.test(line))continue;
        if(card.kind==="modifiers" && /(?:\b(?:not|never|no|without|neither|doesn’t|doesn't|isn't|cannot)\b|不会|不提供|没有)[^.!?。！？]{0,95}$/i.test(lower.slice(0,start)))continue;
        if(card.kind==="skill-gems" || card.kind==="support-gems"){
          const after=lower.slice(next).trimStart();
          if(/^(?:magnitude|effect|duration|resistance|chance|notable|cluster|passive|node)\b/.test(after))continue;
          if(screen?.path==="/skill-tree" && !/\b(?:gem|socketed|cast|main skill|use|using|support)\b|宝石|主技能|施放/i.test(text))continue;
        }
        if(screen && card.kind==="classes" && /\b(?:starting area|start of|cluster|patch)\b/i.test(text))continue;
        end=next;
        const href=cardHref(card);
        if(!seen.has(href)){
          seen.add(href);
          matches.set(i,[...(matches.get(i)??[]),card]);
          if(seen.size===4)break scan;
        }
        break;
      }
    }
  }
  if(screen && [...matches.values()].some(group=>group.some(c=>c.kind==="passives" || screen.path==="/database/"+c.kind))){
    matches.set(first,(matches.get(first)??[]).filter(c=>c.kind!=="screen"));
  }
  return matches;
}
