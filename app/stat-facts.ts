// Project both local rules and visible claims into the same typed fields.
// No player text is used for retrieval or logged. A match must be unique.
type Subject = {name:string;kind?:string;body?:string};
export type StatFact = {
  entity:string; action:string; stat:string; direction:string;
  condition:string; unit:"%"; value:string; prefix:string;
};
const clean=(s:string)=>s.replace(/\*\*/g,"").replace(/’/g,"'").trim()
  .toLowerCase().replace(/\s+/g," ").replace(/[.;。]$/,"").trim();
function parseEffect(text:string,entity:string,prefix:string):StatFact|undefined {
  let effect=clean(text);
  if(effect.length>210 || /[<>{}\[\];:]|\b(?:previously|legacy|formerly|before patch|rather than|instead of|example|hypothetical|roughly|about|up to)\b/.test(effect))return;
  const front=effect.match(/^((?:while|when|if|during|against) [a-z '’-]+), (.+)$/);
  if(front)effect=front[2]+" "+front[1];
  const match=effect.match(/^(?:(?:you )?(take|gain|deal|have) )?([+-]?\d+(?:\.\d+)?)\s*% (less|more|increased|reduced) ([a-z][a-z '-]*?)( (?:while|when|if|during|against|for|per|with|on|from nearby) .+)?$/);
  if(!match)return;
  const [,verb,value,direction,stat,condition]=match;
  // "grants 20% less damage from hits" represents incoming damage.
  // Do not conflate outgoing damage with a defence or increased with more.
  const action=verb || (/^(?:(?:physical|elemental|fire|cold|lightning|chaos) )?damage from (?:hits|attacks|spells)$/.test(stat)?"take":"");
  return {entity,action,stat,direction,condition:condition?.trim()??"",value,unit:"%",prefix};
}
export function statKey(f:StatFact){
  return JSON.stringify([f.entity,f.action,f.stat,f.direction,f.condition,f.unit,f.value.match(/^[+-]/)?.[0]??""]);
}
export function namedStat(text:string,entries:Subject[]){
  const cleanText=clean(text.replace(/\[(?:C|D)?\d+\]/gi,"").replace(/^\s*[-•]\s+/,""));
  if(cleanText.length>460 || !cleanText.includes("%"))return;
  const candidates=new Map<string,{claim:StatFact;rule:StatFact}>();
  for(const e of entries){
    if(e.kind!=="passives" || !e.body || !e.name)continue;
    const name=clean(e.name);
    const phrase=cleanText.startsWith("with "+name+", ") ? name+": "+cleanText.slice(name.length+7) : cleanText;
    if(!phrase.startsWith(name))continue;
    const tail=phrase.slice(name.length);
    const rules=e.body.split("\n").map(clean).filter(Boolean);
    let prefix="";
    let effect=tail.replace(/^(?::\s*| (?:gives|grants|makes you|lets you|allows you to) )/,"");
    if(tail.startsWith("'s ") || /, (?:while |and |but )/.test(effect)){
      const compound=tail.replace(/^(?:'s |: *)/,"").match(/^([^%,]+), (?:while |but |and )?(?:it |also )?(?:gives|grants|you take|you gain) (.+)$/);
      if(!compound || !rules.includes(compound[1]))continue;
      prefix=compound[1];
      effect=compound[2];
      if(compound[0].endsWith("you take "+effect))effect="take "+effect;
      if(compound[0].endsWith("you gain "+effect))effect="gain "+effect;
    }else if(tail===effect)continue;
    const claim=parseEffect(effect,name,prefix);
    if(!claim)continue;
    for(const label of rules){
      const rule=parseEffect(label,name,"");
      if(rule && statKey(rule)===statKey(claim))
        candidates.set(statKey(rule)+"="+rule.value,{claim,rule});
    }
  }
  if(candidates.size===1)return [...candidates.values()][0];
}
