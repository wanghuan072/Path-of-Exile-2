// Only public, fixed destinations. Never turn player text or OCR into a URL.
const screens = [
  { match:/\b(?:passive(?: skill)? tree|skill tree|passive points?|passive nodes?|passives?|keystone|notable|ascendancy nodes?)\b|天赋树|技能树|被动树|天赋点|被动天赋/i,
    name:"Passive skill tree", path:"/skill-tree", src:"/images/passives.webp", detail:"Plan your route and compare point costs",
    focus:"Trace a visible connection from an identifiable landmark. Distinguish allocated paths from previews. Never infer class, sockets, allocation or effects from colour alone. Compare a reversible route before spending points. If labels are too small, ask for a hovered node and the main skill." },
  { match:/\b(?:boss(?:es)?|encounter|boss fight)\b|首领|头目/i,
    name:"Bosses",path:"/database/bosses",src:"/images/bosses.webp",detail:"Check the encounter and its mechanics",
    focus:"Use a visible name or attack cue. Separate telegraphs from confirmed damage types and suggest one movement check." },
  { match:/\b(?:gear|equipment|weapon|equipped|item|armour|armor|upgrade|affix|helmet|gloves|boots|amulet|ring|bow)\b|装备|武器|词缀|护甲|戒指|项链/i,
    name:"Equipment",path:"/database/items",src:"/images/items.webp",detail:"Check bases and requirements",
    focus:"Read the base and visible rolls with signs and units. Separate requirements, item level, implicit and explicit mods. Compare only shown alternatives. Check what the player loses before suggesting a swap." },
  { match:/\bsupport gems?\b|辅助宝石/i,name:"Support gems",path:"/database/support-gems",src:"/images/support-gems.webp",detail:"Check support restrictions",
    focus:"Identify the supported skill and support separately. Check tags, restrictions and active state before suggesting a swap." },
  { match:/\b(?:skill gems?|skills panel|skill tooltip|gem sockets?)\b|技能宝石|技能面板/i,name:"Skill gems",path:"/database/skill-gems",src:"/images/skill-gems.webp",detail:"Inspect skill tags and requirements",
    focus:"Read the selected skill, level and tags. Separate tooltip values from conditional combat effects." },
  { match:/\b(?:builds?|character sheet|character panel|defences panel)\b|流派|角色面板|防御面板/i,name:"Builds",path:"/builds",src:"/images/builds.webp",detail:"Compare progression and equipment",
    focus:"Check the selected weapon set and displayed character stats. Distinguish active values, caps and conditional bonuses." },
];
export function screenshotContext(question:string){
  return screens.find(screen=>screen.match.test(question));
}
export function screenPath(path?:string){
  return screens.find(screen=>screen.path===path)?.path??"/database";
}

// Match whole labels only. Discard free text, ambiguous names, chat and account labels.
export type PublicLabel={kind?:string;detail?:string;name:string;entity?:string;aliases?:string[]};
export function matchLabels(text:string,rows:PublicLabel[]){
  const clean=(s:string)=>s.normalize("NFKC").replace(/(?<=[\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g,"").toLowerCase().replace(/’/g,"'").replace(/\s+/g," ").trim();
  const ids=new Map<string,string|null>();
  for(const row of rows)if(row.entity){
    for(const label of [row.name,...row.aliases??[]]){
      const key=clean(label);
      if(!/^(?:[a-z][a-z0-9' –-]{3,60}|[\u3400-\u9fff]{2,24})$/.test(key))continue;
      if(/^(?:attack|spell|speed|damage|life|mana|fire|cold|armour|strength|intelligence|dexterity|evasion|level|support|warrior|ranger|witch|shadow|monk)$/i.test(key))continue;
      ids.set(key,ids.has(key)&&ids.get(key)!==row.entity ? null : row.entity);
    }
  }
  // An exact, unique multi-word rule can identify a cropped passive even
  // when the decorative title is lost. Never infer from a number alone.
  const effects=new Map<string,string|null>();
  for(const row of rows){
    if(row.kind!=="passives" || !row.entity || !row.detail)continue;
    const rule=clean(row.detail.split(" · ")[1]??"");
    if(rule.length<25 || rule.length>=100 || rule.split(" ").length<5)continue;
    effects.set(rule,effects.has(rule)?null:row.entity);
  }
  const matches=new Set<string>();
  for(const line of text.split(/\r?\n/)){
    const id=ids.get(clean(line).replace(/^[^a-z0-9\u3400-\u9fff@:]+|[^a-z0-9\u3400-\u9fff@:]+$/g,""));
    const label=clean(line).replace(/^(?:keystone|notable|passive skill|skill gem|support gem)\s*[:·-]\s*/,"");
    const matched=id??ids.get(label)??effects.get(label);
    if(matched)matches.add(matched);
    if(matches.size===3)break;
  }
  return [...matches];
}
