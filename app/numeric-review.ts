import { namedStat, remainingDamage, contextualStat } from "./stat-facts";
import type { craftAdvice } from "./player-tools/craft-advice";
import type { compareItems } from "./compare";

type Gate = {
  base: string;
  kind: string;
  stat: string;
  minimumItemLevel: number | string;
  group: string | number;
};
export type Facts = {
  screenshot?:boolean;
  verifiedNames?:string[];
  entries?: {
    name: string;
    aliases?: string[];
    body?: string;
    kind: string;
    props: Record<string, string | number>;
    levels?: Record<string, string | number>[];
  }[];
  crafting?: ReturnType<typeof craftAdvice>;
  modifierLevelRequirements?: Gate[];
  calculation?: ReturnType<typeof compareItems>;
};

// Normalise fields for verification only. Never translate the displayed draft.
export function reviewText(line:string) {
  return line.normalize("NFKC")
    .replace(/(?:辅助|輔助|品質|品质|加成|提高|降低|サポート|品質|補正|보조|증가|감소|퀄리티|qualité|calidad|modifié|modificado|augmenté|réduit)/gi," modified ")
    .replace(/(?:物品等级|物品等級|アイテムレベル|아이템 레벨|niveau de l'objet|nivel de objeto)/gi," item level ")
    .replace(/(?:需要|需求|要求|nécessite|requiere)\s*(?=item level)/gi," requires ")
    .replace(/(\d+)\s*(?:级|級|レベル|레벨)/g," level $1 ")
    .replace(/(?:等级|等級|レベル|레벨|niveau|nivel|stufe|nível|уровень)\s*[:：]?\s*(\d+)/gi," level $1 ")
    .replace(/(?:消耗|消費|耗費|需要|コスト|소모|비용|coûte|cuesta|custa|kostet)\s*:?\s*(\d+)\s*(?:点|點)?\s*(?:魔力|法力|魔法值|魔力值|マナ|마나|(?:de )?mana)/gi," costs $1 mana ")
    .replace(/(?:魔力|法力|マナ|마나|mana)\s*(?:消耗|消費|コスト|소모량?|비용|kosten)\s*(?:为|為|は|은|는|:|=)?\s*(\d+)/gi," mana cost $1 ")
    .replace(/(?:coût en mana|coste de maná|costo de mana|custo de mana|manakosten)\s*:?\s*(\d+)/gi," mana cost $1 ")
    .replace(/(\d+)\s*(?:マナ|마나)\s*(?:を|를)?\s*(?:消費|소모)/g," costs $1 mana ")
    .replace(/(?:如果|假如|假设|仮に|만약)/g," if ")
    .replace(/(?:武器|무기)\s*([12ab])/gi," weapon $1 ")
    .replace(/(?:物理每秒伤害|物理秒伤)/g," physical dps ")
    .replace(/(?:元素每秒伤害|元素秒伤)/g," elemental dps ")
    .replace(/(?:每秒伤害|秒伤)/g," dps ")
    .replace(/基础|基礎|基本|기본/g," base ")
    .replace(/(?:能量护盾|能量護盾|エナジーシールド|에너지 보호막)/g," energy shield ")
    .replace(/护甲|護甲|アーマー|방어도/g," armour ")
    .replace(/闪避值?|閃避值?|回避力|회피/g," evasion ")
    .replace(/(?:最大)?生命值?/g," life ")
    .replace(/前缀|前綴|接頭辞|접두어/g," prefix ").replace(/后缀|後綴|接尾辞|접미어/g," suffix ")
    .replace(/(\d+)\s*个?\s*(?:空余|可用|空闲|空的|空)\s*(prefix|suffix)/gi,"$1 open $2")
    .replace(/物理|物理的|물리/g," physical ").replace(/元素|원소/g," elemental ").replace(/混沌|카오스/g," chaos ")
    .replace(/(armour|evasion|energy shield)\s*[:为為]?\s*(\d+)(?![.\d%]|\s*[–—-])/gi," $2 $1 ")
    .replace(/\s+/g," ").trim();
}

// Check only a bound subject and unit. No global bag of valid numbers.
// Replace conflicting lines before citation numbering and output moderation.
export function checkNumbers(body: string, facts: Facts) {
  const craft = facts.crafting;
  const gates = facts.modifierLevelRequirements ?? [];
  const audit:{checked:number;rejected:number;localPassive?:number;structured?:number;derived?:number;contextual?:number;unverifiedPercentages?:number} = { checked: 0, rejected: 0 };
  const replacements = new Set<string>();
  // Only correct complete named passive rules. The stat, sign, direction,
  // subject and every qualifier must match. Never treat a character roll as a rule.
  const passiveRules=new Map<string,Set<string>>();
  const passiveNames=new Set<string>();
  const key=(s:string)=>s.toLowerCase().replace(/\s+/g," ").replace(/\s+%/g,"%")
    .replace(/: (while [a-z ]{2,42}), (?:you )?take (\d+(?:\.\d+)?% (?:less|more) (?:[a-z ]+ )?damage(?: from (?:hits|attacks|spells))?)$/,": take $2 $1")
    .replace(/: you take /,": take ").replace(/\b\d+(?:\.\d+)?(?=%)/g,"#");
  const effects=new Map<string,Set<string>>();
  for(const e of facts.entries??[]){
    if(!facts.screenshot && !facts.verifiedNames?.includes(e.name))continue;
    if(e.kind!=="passives" || !e.body || !e.name)continue;
    for(const effect of e.body.split("\n")){
      const name=e.name.toLowerCase();
      const lines=effects.get(name)??new Set<string>();
      lines.add(effect.trim().toLowerCase().replace(/\.$/,""));
      effects.set(name,lines);
      if(!/\d%/.test(effect) || effect.length>200 || /[<>{}\[\]]/.test(effect))continue;
      passiveNames.add(e.name);
      const label=effect.trim().replace(/\.$/,"");
      const k=key(e.name+": "+label);
      const group=passiveRules.get(k)??new Set<string>();
      group.add(label);
      passiveRules.set(k,group);
    }
  }
  const verified=(facts.entries??[]).filter(e=>e.kind==="passives" && (facts.screenshot || facts.verifiedNames?.includes(e.name)));
  // An exact restatement can confirm a previously checked conditional rule
  // in a single-entity explanation. Never use it to rewrite an unnamed stat.
  const established=new Set<string>();
  let active="";
  const strip=(s:string)=>s.replace(/\[(?:D|C)?\d+\]/gi,"").replace(/\*\*|[“”"]/g,"")
    .replace(/^\s*(?:[-•]|#{1,4})\s+/,"").trim().replace(/[.;。]$/,"").trim();
  const lines = body.split("\n").map((line) => {
    if(passiveRules.size){
      // Inherit a subject only through contiguous, exact catalogue effects.
      // A different sentence, a personal observation or an empty line resets it.
      const before=audit.checked;
      if(/\b(?:previously|formerly|used to|legacy|old patch|before patch|instead of|prior to)\b/i.test(line))active="";
      line=line.split(/(?<=[.;。])(?=\s)/).map(part=>{
        const clean=strip(part);
        const header=clean.toLowerCase().replace(/:$/,"");
        if(effects.has(header)){active=header;return part;}
        const bound=namedStat(part,verified);
        if(bound){
          active=bound.rule.entity;
          established.add(active);
          audit.structured=(audit.structured??0)+1;
          audit.checked++;
          audit.localPassive=(audit.localPassive??0)+1;
          if(bound.claim.value===bound.rule.value)return part;
          audit.rejected++;
          return part.replace(/[+-]?\d+(?:\.\d+)?\s*%/,bound.rule.value+"%");
        }
        const remaining=remainingDamage(part,verified);
        if(remaining){
          active="";
          audit.derived=(audit.derived??0)+1;
          audit.checked++;
          if(Number(remaining.value)===Number(remaining.expected))return part;
          audit.rejected++;
          return part.replace(/\d+(?:\.\d+)?%/,remaining.expected+"%");
        }
        const named=clean.match(/^(.{2,70}?)(?: grants |: | makes you | lets you | allows you to )(.+)$/i);
        const name=named?named[1].toLowerCase():active;
        const effect=named?named[2]:clean;
        const rule=passiveRules.get(key(name+": "+effect));
        const restated=!active && verified.length===1 && established.size===1 &&
          /^the \d+(?:\.\d+)?% (?:less|more) (?:[a-z]+ )?damage is (?:specifically )?from /i.test(clean);
        if(!rule && (active || restated) && !named && clean.includes("%")){
          const selected=verified.filter(e=>active?e.name.toLowerCase()===active:established.has(e.name.toLowerCase()));
          if(selected.length===1 && contextualStat(part,selected[0])){
            audit.contextual=(audit.contextual??0)+1;
            audit.checked++;
            return part;
          }
        }
        active=effects.get(name)?.has(effect.toLowerCase()) || rule?.size===1 ? name : "";
        if(!active || rule?.size!==1)return part;
        const [correct]=rule;
        const values=correct.match(/\b\d+(?:\.\d+)?%/g)??[];
        if(!values.length || values.length!==part.match(/\b\d+(?:\.\d+)?\s*%/g)?.length)return part;
        let pos=0;
        return part.replace(/\b\d+(?:\.\d+)?\s*%/g,v=>{
          const expected=values[pos++];
          audit.checked++;
          audit.localPassive=(audit.localPassive??0)+1;
          if(v.replace(/\s/g,"")!==expected)audit.rejected++;
          return expected;
        });
      }).join("");
      const plain=strip(line);
      // A literal tooltip quote may sit inside prose with other player
      // values. Verify only the quoted segment for one explicit subject.
      if(before===audit.checked && line.includes("%")){
        const subjects=[...passiveNames].filter(name=>
          new RegExp("(^|[^a-z0-9])"+name.replace(/[.*+?^\x24{}()|[\]\\]/g,"\\$&")+"(?=[^a-z0-9]|$)","i").test(plain));
        if(subjects.length===1 && !/\b(?:previously|used to|old patch|before patch|formerly|instead of)\b/i.test(plain)){
          for(const quote of line.matchAll(/[“"]([^"”\n]{5,210}%[^"”\n]{0,175})[”"]/g)){
            const prefix=line.slice(0,quote.index).replace(/\*\*/g,"").trim().toLowerCase();
            if(!["",":"," says"," reads"," grants"," states"," says:"," reads:"].some(end=>
              prefix.endsWith(subjects[0].toLowerCase()+end)))continue;
            const effect=quote[1].replace(/\*\*/g,"").trim().replace(/\.$/,"");
            const verified=passiveRules.get(key(subjects[0]+": "+effect));
            if(verified?.size!==1)continue;
            const [canonical]=verified;
            const count=effect.match(/\d+(?:\.\d+)?%/g)?.length??0;
            audit.checked+=count;
            if(canonical.toLowerCase()!==effect.toLowerCase()){
              audit.rejected++;
              line=line.replace(quote[0],"“"+canonical+"”");
            }else audit.localPassive=(audit.localPassive??0)+count;
          }
        }
      }
    }
    // Only closed, explicitly labelled arithmetic. Do not infer a game rule
    // from a player's stats or equate relative changes with percentage points.
    const equation = line.normalize("NFKC").replace(/[−–]/g,"-").trim()
      .match(/^([+-]?\d{1,6}(?:\.\d{1,3})?)\s*%\s*([+-])\s*(\d{1,6}(?:\.\d{1,3})?)\s*(pp|percentage points?|个百分点|個百分點)\s*=\s*([+-]?\d{1,6}(?:\.\d{1,3})?)\s*%[.。]?$/i);
    if (equation) {
      const [,base,op,delta,unit,result]=equation;
      const expected=Number((Number(base)+(op==="+" ? 1 : -1)*Number(delta)).toFixed(3));
      audit.checked++;
      if (expected!==Number(result)) {
        audit.rejected++;
        line=base+"% "+op+" "+delta+" "+unit+" = "+expected+"%";
      }
    }
    const text = reviewText(line)
      .replace(/[*_~\x60]/g, "")
      .replace(/\[(?:D|C)?\d+\]/gi, "")
      .replace(/(\d),(?=\d{3}\b)/g, "$1");
    let correction = "";
    function check(valid: boolean, trusted: string) {
      audit.checked++;
      if (!valid) {
        audit.rejected++;
        correction ||= trusted;
      }
    }
    if (
      craft?.stop &&
      /使用|消耗|製作|制作|添加|重铸|사용|使う|\b(?:use|apply|spend|add|roll|prefixes?|suffixes?|orb|essence|omen)\b/i.test(
        text,
      )
    )
      check(false, craft.stop);
    if (craft?.free) {
      const { prefix, suffix } = craft.free;
      const summary =
        "Open slots on the pasted item: " +
        prefix +
        " " +
        (prefix === 1 ? "prefix" : "prefixes") +
        " and " +
        suffix +
        " " +
        (suffix === 1 ? "suffix" : "suffixes") +
        ".";
      if (!/\b(?:if|after|would|will|could|once)\b|如果|之后|之後|場合|이후/i.test(text)) {
        for (const m of text.matchAll(
          /\b(\d+)\s+(?:open|free|available|empty)\s+(prefix|suffix)(?:es)?\b|\b(?:open|free|available|empty)\s+(prefix|suffix)(?:es)?\s*(?:[:=]|are|is)?\s*(\d+)\b/gi,
        ))
          check(
            +(m[1] ?? m[4]) ===
              ((m[2] ?? m[3]).toLowerCase() === "prefix" ? prefix : suffix),
            summary,
          );
      }
    }
    if (
      (craft || gates.length) &&
      /(?:\d+(?:\.\d+)?\s*%|\b1\s+in\s+\d+)\s*(?:base |success )?(?:chance|odds|probability)\s+(?:of|to)\s+(?:hit|roll|get|land|add)|(?:roll chance|success rate|odds of (?:rolling|hitting)|crafting probability)\D{0,20}\d+(?:\.\d+)?\s*%/i.test(
        text,
      )
    )
      check(
        false,
        "The exact roll chance is unknown. Check item level, open slots and modifier groups before spending currency.",
      );
    const weapons = craft?.weapons;
    if (weapons?.length) {
      const parts = text.split(/(?=\b(?:weapon|bow|item)\s+[12ab]\b)/i);
      for (const part of parts) {
        const index = part.match(/^(?:weapon|bow|item)\s+([12ab])\b/i)?.[1];
        const w =
          weapons[
            index
              ? /[1a]/i.test(index)
                ? 0
                : 1
              : weapons.length === 1
                ? 0
                : -1
          ];
        if (
          !w ||
          /\b(?:gain|difference|more|less|increase|skill|character)\b/i.test(
            part,
          )
        )
          continue;
        for (const m of part.matchAll(
          /\b(?:(physical|elemental|chaos|total|p|e)\s*)?dps\s*(?:[:=]|is|of)?\s*(\d+(?:\.\d+)?)\b|\b(\d+(?:\.\d+)?)\s*(physical|elemental|chaos|total|p|e)?\s*dps\b/gi,
        )) {
          const key = (m[1] ?? m[4] ?? "total").toLowerCase();
          const actual =
            w[
              key === "p"
                ? "physical"
                : key === "e"
                  ? "elemental"
                  : (key as keyof typeof w)
            ];
          const number = m[2] ?? m[3];
          check(
            +actual.toFixed(Math.min(6, number.split(".")[1]?.length ?? 0)) ===
              +number,
            weapons
              .map(
                (v, i) =>
                  "Weapon " +
                  (i + 1) +
                  " has " +
                  v.total.toFixed(2) +
                  " displayed DPS (" +
                  v.physical.toFixed(2) +
                  " physical, " +
                  v.elemental.toFixed(2) +
                  " elemental, " +
                  v.chaos.toFixed(2) +
                  " chaos).",
              )
              .join(" "),
          );
        }
      }
    }
    for (const row of facts.calculation ?? []) {
      if (row.delta === null || !/^[a-z][a-z %'-]{2,50}$/i.test(row.stat))
        continue;
      const label = row.stat.toLowerCase();
      const pos = text.toLowerCase().indexOf(label);
      if (pos < 0) continue;
      const delta = text
        .slice(pos + label.length)
        .match(
          /^\s*(?:delta|change|changes by|difference)\s*[:=]?\s*([+-]?\d+(?:\.\d+)?)/i,
        );
      if (delta)
        check(
          +delta[1] === row.delta,
          "The change for this stat is " +
            row.delta +
            " " +
            row.unit +
            " (second item minus first).",
        );
    }
    const named =
      facts.entries?.filter(
        (e) =>
          (e.props.Rarity === "Base" || e.kind === "skill-gems") &&
          (text.toLowerCase().includes(e.name.toLowerCase()) ||
           e.aliases?.some(alias=>alias.length>=2 && line.includes(alias))),
      ) ?? [];
    if (
      named.length === 1 &&
      // A displayed value can include gear, quality and active buffs.
      // Require a base claim before comparing screenshot stats to raw data.
      (!facts.screenshot || (/\b(?:base|unmodified|before modifiers)\b|基础|基礎|基本|기본/i.test(line) &&
        !/\b(?:your|my|shown|displayed|tooltip|screenshot|shows)\b|截图|截圖|面板|显示|顯示|表示|표시/i.test(line))) &&
      !/\b(?:if|modified|equipped|increased|reduced|supported|with supports|quality|after|added|bonus)\b/i.test(
        text,
      )
    ) {
      const { name, props, levels } = named[0];
      const lvl = [...text.matchAll(/\b(?:level|lvl)\s+\d+/gi)].length>1 ? null : text.match(/\b(?:gem )?(?:level|lvl)\s+(\d+)\b/i);
      const cost = text.match(
        /\b(?:costs?|uses?)\s*:?\s*(\d+)\s+mana\b|\bmana cost\s*(?:is|:)?\s*(\d+)/i,
      );
      const row = levels?.find((r) => String(r.level) === lvl?.[1]);
      if (cost && row && Number.isFinite(row.Mana))
        check(
          +(cost[1] ?? cost[2]) === row.Mana,
          /[ぁ-ヿ]/.test(line) ? name+"（レベル"+row.level+"）の基本マナコストは"+row.Mana+"です。" :
          /[가-힣]/.test(line) ? name+" "+row.level+"레벨 기본 마나 소모량은 "+row.Mana+"입니다." :
          /\p{Script=Han}/u.test(line) ? name+"（"+row.level+"级）的基础魔力消耗为 "+row.Mana+"。" :
          /niveau|coûte/i.test(line) ? name+" (niveau "+row.level+") coûte "+row.Mana+" de mana." :
          /nivel|cuesta/i.test(line) ? name+" (nivel "+row.level+") cuesta "+row.Mana+" de mana." :
          name +
            " costs " +
            row.Mana +
            " mana at gem level " +
            row.level +
            " before modifiers.",
        );
      if (props.Rarity === "Base" && /\bbase\b/i.test(text)) {
        const crit = text.match(/\bbase (?:critical (?:hit |strike )?|crit )chance\s*(?:is|:|=|of)?\s*(\d+(?:\.\d+)?)\s*%|\b(\d+(?:\.\d+)?)\s*%\s*base (?:critical (?:hit |strike )?|crit )chance\b/i);
        const value = Number(props.critical_strike_chance)/100;
        if (crit && value>0 && Number.isFinite(value) &&
            !/[-+]\s*\d|[–—]|\b(?:to|at least|at most|up to|more|less|additional|extra|maximum|minimum|not|over|under)\b/i.test(text))
          check(Number(crit[1]??crit[2])===value,name+" · Base critical hit chance: "+value+"%.");
        const stats = [
          [
            /\b(\d+)\s+(?:base )?(?:es|energy shield)\b/i,
            "energy_shield",
            "Energy Shield",
          ],
          [/\b(\d+)\s+(?:base )?armou?r\b/i, "armour", "Armour"],
          [/\b(\d+)\s+(?:base )?evasion\b/i, "evasion", "Evasion"],
          [/\brequires?\s+level\s+(\d+)\b/i, "level", "required level"],
        ] as const;
        for (const [pattern, key, label] of stats) {
          const m = text.match(pattern);
          if (m && Number.isFinite(+props[key]))
            check(
              +m[1] === +props[key],
              name + " · " + label + " (base): " + props[key] + ".",
            );
        }
      }
    }
    if (
      gates.length &&
      new Set(gates.map((g) => g.base)).size === 1 &&
      !gates[0].base.includes(", ")
    ) {
      const upper =
        /\b(?:t1|tier 1|top tier|highest tier|highest roll)\b/i.test(text);
      const range = text.match(/\+?\(?(\d+)\s*[–—-]\s*(\d+)\)?/);
      const candidates = gates.filter((g) => {
        const stat = g.stat.toLowerCase();
        const attrs = [
          "energy shield",
          "life",
          "mana",
          "movement speed",
          "attack speed",
          "armour",
          "evasion",
          "physical damage",
          "fire resistance",
          "cold resistance",
          "lightning resistance",
          "chaos resistance",
        ];
        const subject = text.toLowerCase().replace(/\bes\b/g, "energy shield");
        return (
          attrs.some((a) => subject.includes(a) && stat.includes(a)) &&
          (!/\bflat\b/i.test(text) || !stat.includes("%")) &&
          (!/\bprefix\b/i.test(text) || g.kind === "prefix") &&
          (!/\bsuffix\b/i.test(text) || g.kind === "suffix")
        );
      });
      const match =
        range &&
        candidates.find((g) => g.stat.includes(range[1] + "-" + range[2]));
      const top =
        upper && new Set(candidates.map((g) => g.group)).size === 1
          ? candidates.reduce((a, b) =>
              +a.minimumItemLevel >= +b.minimumItemLevel ? a : b,
            )
          : undefined;
      const target = top || match;
      if (target) {
        const level = Number(target.minimumItemLevel);
        const fact =
          target.base +
          " · " +
          target.stat +
          " requires item level " +
          level +
          " or higher. The roll is not guaranteed.";
        const expected = target.stat.match(/(\d+)-(\d+)/);
        if (
          top &&
          range &&
          expected &&
          !/\b(?:ilvl|item level)\s*\d+\s*[-–]/i.test(text)
        )
          check(+range[1] === +expected[1] && +range[2] === +expected[2], fact);
        for (const m of text.matchAll(
          /\b(?:requires?|needs?|minimum|min\.?|unlocks? at|starts? at)\s+(?:an?\s+)?(?:ilvl|item level)(?:\s+of)?\s*[:=]?\s*(\d+)|\b(?:minimum )?(?:ilvl|item level) (?:requirement|threshold|minimum)\s*(?:is|[:=])?\s*(\d+)/gi,
        ))
          check(+(m[1] ?? m[2]) === level, fact);
        if (
          upper &&
          /\bcan roll\b/i.test(text) &&
          !/\b(?:not|cannot|unless|if)\b/i.test(text)
        ) {
          const at = text.match(/\b(?:ilvl|item level)\s*(\d+)\b/i);
          if (at) check(+at[1] >= level, fact);
        }
      }
    }
    if (!correction) return line;
    if (replacements.has(correction)) return "";
    replacements.add(correction);
    return correction;
  });
  if(verified.length){
    const mentions=lines.join("\n").match(/\d+(?:\.\d+)?\s*%/g)?.length??0;
    if(mentions>audit.checked)audit.unverifiedPercentages=mentions-audit.checked;
  }
  return { body: lines.join("\n"), audit };
}
