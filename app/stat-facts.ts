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
    let phrase=cleanText.startsWith("with "+name+", ") ? name+": "+cleanText.slice(name.length+7) : cleanText;
    if(!phrase.startsWith(name))continue;
    // A preceding clause must itself be an exact rule of the same entity.
    // Keep this obligation when checking the evidence, not just the value.
    const reported=phrase.slice(name.length).match(/^ (?:states|says|reads|specifies) (?:that )?([^%,]+?) (?:and|but) (?:that )?(.+)$/);
    if(reported)phrase=name+": "+reported[1]+", and gives "+reported[2];
    const tail=phrase.slice(name.length);
    const rules=e.body.split("\n").map(clean).filter(Boolean);
    let prefix="";
    let effect=tail.replace(/^(?::\s*| (?:gives|grants|makes you|lets you|allows you to|states|says|reads|specifies) )/,"");
    if(tail.startsWith("'s ") || /, (?:while |and |but )/.test(effect)){
      const compound=tail.replace(/^(?:'s |: *)/,"").match(/^([^%,]+), (?:while |but |and )?(?:it |also )?(?:gives|grants|you take|you gain) (.+)$/);
      if(!compound || !rules.includes(compound[1]))continue;
      prefix=compound[1];
      effect=compound[2];
      if(compound[0].endsWith("you take "+effect))effect="take "+effect;
      if(compound[0].endsWith("you gain "+effect))effect="gain "+effect;
    }else if(tail===effect)continue;
    effect=effect.replace(/^that /,"")
      .replace(/^([+-]?\d+(?:\.\d+)?% (?:less|more) (?:[a-z]+ )?damage) is (?:specifically )?(from (?:attacks|hits|spells) .+)$/,"$1 $2")
      .replace(/^you take ([+-]?\d+(?:\.\d+)?% (?:less|more) (?:[a-z]+ )?damage) (while [a-z ]+) from (hits|attacks|spells)$/,"take $1 from $3 $2");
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

// Only a single multiplicative incoming-damage rule can be restated as
// a percentage of the original hit. This says nothing about final character damage.
export function remainingDamage(text:string, entries:Subject[]){
  const line=clean(text.replace(/\[(?:C|D)?\d+\]/gi,"").replace(/^\s*[-•]\s+/,""));
  const match=line.match(/^(?:with (.{2,72}?), (?:you take|you receive)|(.{2,72}?) makes you take) (\d+(?:\.\d+)?)% of (?:the )?(?:original|normal|otherwise incoming) ((?:[a-z]+ )?damage from (?:hits|attacks|spells) (?:while|when|if|during|against) [a-z '-]+)$/);
  if(!match)return;
  const name=match[1]??match[2];
  const fact=namedStat(name+": take 0% less "+match[4],entries);
  if(!fact || !/^\d+(?:\.\d+)?$/.test(fact.rule.value) || Number(fact.rule.value)>100)return;
  return {value:match[3],expected:String(Number((100-Number(fact.rule.value)).toFixed(6)))};
}

// A bare effect may be checked, never rewritten, against one verified
// subject or an explicit earlier definition of that single subject. In particular, do not resolve "70% of it".
export function contextualStat(text:string,entry:Subject){
  const line=clean(text.replace(/\[(?:C|D)?\d+\]/gi,"").replace(/^\s*[-•]\s+/,""));
  const clause=line.split(/, (?:so|which means|meaning) /)[0];
  if(!/^(?:the |you take |while |when |during )/.test(clause))return;
  if((line.match(/%/g)??[]).length!==1)return;
  const fact=namedStat(entry.name+": "+clause.replace(/^the /,""),[entry]);
  if(fact && fact.claim.value===fact.rule.value)return fact;
}

// Supply decision boundaries as data, not suggested prose. Only extract
// statements from the named tooltip. No assumed build, timers or player stats.
export function decisionFacts(entries:Subject[],names:string[]){
  return entries.flatMap(e=>{
    if(!e.body || !names.includes(e.name) || e.kind!=="passives")return [];
    const rules=e.body.split("\n").map(s=>s.trim()).filter(s=>s.length>4 && s.length<190);
    const constraints=rules.filter(s=>/\b(?:cannot|can't|no longer|instead of|only if|never)\b/i.test(s)).slice(0,3);
    const modifiers=rules.flatMap(line=>{
      const fact=parseEffect(line,e.name,"");
      if(!fact || (!fact.condition && !constraints.length))return [];
      const {action,stat,condition,direction,value,unit}=fact;
      return [{action,stat,condition,direction,value,unit}];
    }).slice(0,3);
    return modifiers.length?[{name:e.name,constraints,modifiers}]:[];
  }).slice(0,3);
}
