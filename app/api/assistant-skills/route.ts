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
      cards.push({kind,name,src,detail,aliases:aliases?.length?aliases:undefined,
        path:kind==="classes"?entry.href:undefined});
    }
  }
  if(full){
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
