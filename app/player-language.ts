export function hasNonLatinText(text: string) {
  return /[^\p{Script=Latin}\P{L}]/u.test(text);
}

export function englishQuestion(question:string) {
  if (/\b(?:chinese|japanese|korean|spanish|german|french|russian|portuguese|italian|translation|translate|bilingual|thai|polish|vietnamese|arabic|turkish|dutch|swedish)\b/i.test(question)) return false;
  return !hasNonLatinText(question) &&
    /\b(?:what|which|how|why|where|when|can|should|does|the|your|you|this|that|with|my|please|explain|compare|show|have|help)\b/i.test(question);
}

// Only translate known, whole game terms. Never delete unknown conditions,
// modify a link or infer the meaning of a number from surrounding prose.
const glossary = new Map(Object.entries({
  抗性:"resistance",普通:"normal",伤害:"damage",傷害:"damage",生命:"life",魔力:"mana",
  持续伤害:"damage over time",防御:"defence",装备:"gear",裝備:"gear",技能:"skill",
  等级:"level",最大抗性:"maximum resistance",上限:"cap",攻击:"attack",暴击:"critical hit",
  物理:"physical",火焰:"fire",冰霜:"cold",闪电:"lightning",混沌:"chaos",护盾:"shield",
}));
export function cleanEnglish(text:string) {
  return text.split(/(https?:\/\/\S+|\x60[^\x60\n]*\x60)/g).map((part,i)=>i%2?part:part
    .replace(/\p{Script=Han}+/gu,(term,offset)=>{
      const replacement=glossary.get(term) ?? statAliases.get(term);
      if(!replacement)return term;
      return (/[a-z0-9%]/i.test(part[offset-1]??"")?" ":"")+replacement+
        (/[a-z0-9]/i.test(part[offset+term.length]??"")?" ":"");
    })
    .replace(/\b(more|less|your|with|the|an|that|this|from|extra|maximum|increased|reduced)(?=[A-Z][a-z]{2,}\b)/g,"$1 ")
  ).join("");
}

export function playerError(message: unknown, fallback: string) {
  return typeof message === "string" &&
    message.trim() &&
    !hasNonLatinText(message)
    ? message
    : fallback;
}

const statAliases = new Map([
  ["闪电抗性", "Lightning Resistance"],
  ["雷电抗性", "Lightning Resistance"],
  ["火焰抗性", "Fire Resistance"],
  ["冰霜抗性", "Cold Resistance"],
  ["冰冷抗性", "Cold Resistance"],
  ["混沌抗性", "Chaos Resistance"],
  ["最大生命", "Maximum Life"],
  ["最大生命值", "Maximum Life"],
]);

for (const [name, translations] of Object.entries({
  "Maximum Life":"最大生命力|最大ライフ|최대 생명력|vida máxima|vie maximale|maximales leben",
  "Maximum Mana":"最大魔力|最大法力|最大マナ|최대 마나|mana máximo|mana maximal",
  "Energy Shield":"能量护盾|能量護盾|エナジーシールド|에너지 보호막|escudo de energía|bouclier d'énergie",
  Armour:"护甲|護甲|アーマー|방어도|armadura|armure",
  Evasion:"闪避|閃避|回避力|회피|evasión|évasion",
  "Movement Speed":"移动速度|移動速度|이동 속도|velocidad de movimiento|vitesse de déplacement",
  "Attack Speed":"攻击速度|攻擊速度|攻撃速度|공격 속도|velocidad de ataque|vitesse d'attaque",
  "Lightning Resistance":"閃電抗性|雷耐性|번개 저항|resistencia al rayo|résistance à la foudre",
  "Fire Resistance":"火焰抗性|火耐性|화염 저항|resistencia al fuego|résistance au feu",
  "Cold Resistance":"冰冻抗性|冷気耐性|냉기 저항|resistencia al frío|résistance au froid",
  "Chaos Resistance":"混沌耐性|카오스 저항|resistencia al caos|résistance au chaos"
})) for (const alias of translations.split("|")) statAliases.set(alias,name);

export function statLines(text:string) {
  return text.normalize("NFKC").split(/\r?\n/).map(line=>{
    const m=line.trim().match(/^([^=:]+?)\s*[:=]\s*([+-]?(?:\d+(?:[.,]\d+)?|\?))\s*(%?)$/);
    if(!m) return line.trim();
    return englishStatName(m[1].trim())+" = "+m[2].replace(/^([+-]?\d+),(\d{1,2})$/, "$1.$2")+m[3];
  }).join("\n");
}

// Convert only recognised clipboard fields. Unknown modifiers must still pass
// the crafting engine's normal completeness and state checks.
export function itemClipboard(input:string) {
  if (!/^(?:稀有度|レアリティ|희귀도|아이템 등급|rareté|rareza|seltenheit|raridade|редкость)\s*[:：]/im.test(input)) return input;
  return input.normalize("NFKC").split(/\r?\n/).map(line => line.trim()
    .replace(/^(?:稀有度|レアリティ|희귀도|아이템 등급|rareté|rareza|seltenheit|raridade|редкость):\s*/i,"Rarity: ")
    .replace(/^Rarity: (?:普通|ノーマル|일반|normal|normale|обычный)$/i,"Rarity: Normal")
    .replace(/^Rarity: (?:魔法|マジック|마법|magique|mágico|magisch)$/i,"Rarity: Magic")
    .replace(/^Rarity: (?:稀有|レア|희귀|rare|raro|selten)$/i,"Rarity: Rare")
    .replace(/^(?:物品类别|物品種類|物品類別|アイテムクラス|아이템 종류|classe d'objet|clase de objeto):\s*/i,"Item Class: ")
    .replace(/^(?:物品等级|物品等級|アイテムレベル|아이템 레벨|niveau de l'objet|nivel de objeto|gegenstandsstufe):\s*/i,"Item Level: ")
    .replace(/^(?:已?腐化|已?汙染|已?污染|コラプト|타락|corrompu|corrupto)$/i,"Corrupted")
    .replace(/^(?:未鉴定|未鑑定|미확인|未判明|non identifié|sin identificar)$/i,"Unidentified")
    .replace(/^(?:已镜像|鏡像|ミラー化|복제됨)$/,"Mirrored")).join("\n");
}

export function englishStatName(stat: string) {
  const percent = /[%％]$/.test(stat);
  const name = statAliases.get(stat.normalize("NFKC").replace(/[%％]$/, "").trim().toLowerCase());
  return name ? name + (percent ? "%" : "") : stat;
}
