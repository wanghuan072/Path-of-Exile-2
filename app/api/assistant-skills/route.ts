import { modifierSearchText } from "../../modifier-search";
import { treeReference } from "../../tree-reference";
import { db } from "../../db";
import { artworkLookup } from "../../EntityArtwork";
import { campaignEncounters, library } from "../../library-data";
import { campaignArtId, pinnacleArtId } from "../../entity-art-keys";
import { classPortraitKey } from "../../class-portraits";
import type { AnswerCard } from "../../answer-cards";

// Only public catalogue data leaves the server. No conversation is sent here.
export function GET(request: Request) {
  const full = new URL(request.url).searchParams.get("catalog")==="2";
  const cards: AnswerCard[] = [];
  const legacy = [];
  const image = artworkLookup();
  const catalog = db();
  for(const kind of ["skill-gems","support-gems","items","currency","classes"] as const){
    if(!full && kind!=="skill-gems")continue;
    for(const entry of catalog.list(kind)){
      const portrait=kind==="classes" && classPortraitKey(entry);
      const src=portrait ? "/images/"+portrait+".webp" : image(entry.id)?.src;
      if(!src)continue;
      const tags=String(entry.props.Tags || "").split(", ")
        .filter(tag=>/^[a-z]+$/.test(tag) && !["strength","dexterity","intelligence"].includes(tag))
        .slice(0,3).join(" · ");
      const name=entry.name;
      if(!full){
        if(entry.type==="active")legacy.push({name,src,tags});
        continue;
      }
      const aliases=entry.aliases?.filter(a=>/^[\u3400-\u9fff]{3,24}$/.test(a));
      const detail=kind==="classes" || kind==="items" ? entry.type :
        kind==="currency" ? (entry.type==="SoulCore"?"Soul Core":"") : tags;
      cards.push({kind,name,src,detail,entity:entry.id,aliases:aliases?.length?aliases:undefined,
        path:kind==="classes"?entry.href:undefined});
    }
  }
  if(full){
    const tree=treeReference(catalog.commit);
    for(const e of catalog.list("passives")){
      if(e.node==null || !["Keystone","Notable"].includes(e.type) || !e.body)continue;
      const frame=tree?.icons[e.node];
      cards.push({kind:"passives",name:e.name,entity:e.id,path:"/skill-tree?node="+e.node,
        src:frame && tree?.artwork ? tree.artwork : "/images/passives.webp",
        frame,detail:e.type+" · "+e.body.split("\n")[0].slice(0,100),
        aliases:e.aliases?.filter(a=>/^[\u3400-\u9fff]{2,24}$/.test(a))});
    }
    // Match mechanics to modifier searches, not similarly named skills.
    const topics: [string,string,string[]][] = [
      ["Fire Resistance","helmet",["火焰抗性","火抗"]],
      ["Cold Resistance","helmet",["冰霜抗性","冰抗"]],
      ["Lightning Resistance","helmet",["闪电抗性","电抗"]],
      ["Chaos Resistance","helmet",["混沌抗性","混沌抗"]],
      ["Elemental Resistances","helmet",["元素抗性"]],
      ["Energy Shield","passives",["能量护盾","能量護盾"]],
      ["Armour","items",["armor","护甲"]],["Evasion","items",["闪避"]],
      ["Ignite","Ignite I",["ignited","ignites","点燃"]],
      ["Bleeding","Bleed I",["bleed","流血"]],["Poison","Poison I",["中毒"]],
      ["Shock","Shock",["感电"]],["Freeze","Freeze",["冰冻","冻结"]],
      ["Block","Cast on Block",["格挡"]],["Critical Hit Chance","Cast on Critical",["暴击率"]],
      ["Life Leech","Life Leech I",["生命偷取"]],["Damage over Time","skill-gems",["持续伤害"]],
    ];
    const mods=catalog.list("modifiers").map(modifierSearchText);
    for(const [name,art,aliases] of topics){
      if(!mods.some(m=>m.includes(name.toLowerCase())))continue;
      const src=cards.find(c=>c.name===art)?.src ??
        "/images/"+(["helmet","items","passives"].includes(art)?art:"skill-gems")+".webp";
      cards.push({name,aliases,kind:"modifiers",src,detail:name==="Ignite"?"Chance to ignite on gear":"Find matching affixes"});
    }
    for(const {name,act,location} of campaignEncounters()?.items??[]){
      const src=image(campaignArtId(act,name,location))?.src;
      if(src)cards.push({name,kind:"bosses/campaign",src,detail:"Act "+act+" · "+location});
    }
    for(const {name,slug} of library().bosses){
      const src=image(pinnacleArtId(slug))?.src;
      if(src)cards.push({name,kind:"bosses/endgame",src,detail:""});
    }
  }
  return Response.json(full?cards:legacy,{headers:{"Cache-Control":"public, max-age=3600"}});
}
