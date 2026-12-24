import assert from "node:assert/strict";
import { registerHooks } from "node:module";
registerHooks({resolve(id,context,next){return next(id==="./screenshot-context"?id+".ts":id,context)}});
const {cardHref,cardIndex,matchCards}=await import("../app/answer-cards.ts");
const card=(name,kind="skill-gems",aliases=[])=>({name,kind,aliases,src:"/"+name,detail:""});
const index=cardIndex([
  card("Lightning Arrow"),card("Arrow"),card("Arc"),card("Ignite"),
  card("Chaos Orb","currency",["混沌石"]),card("Death's Harp","items"),
  card("Goldrim","items"),card("Abiding Hex","support-gems"),
  {...card("Ranger","classes"),path:"/classes/ranger"},
  card("The Arbiter of Ash","bosses/endgame"),
  card("Ambiguous","items"),card("Ambiguous","support-gems"),
]);
const names=(...lines)=>[...matchCards(index,lines).values()].flat().map(c=>c.name);
assert.deepEqual(names("**Lightning Arrow** and lightning arrow.","Arcane, arc, Ignite, Ambiguous"),["Lightning Arrow"]);
assert.deepEqual(names("用混沌石，或 Chaos Orb。","Death’s Harp and Arc."),["Chaos Orb","Death's Harp","Arc"]);
assert.deepEqual(names("https://example.com/Goldrim","Ranger, Abiding Hex, The Arbiter of Ash, Goldrim, Arc"),["Ranger","Abiding Hex","The Arbiter of Ash","Goldrim"]);
assert.deepEqual([...matchCards(index,["Intro","Ranger","Goldrim"]).keys()],[1,2]);
assert.equal(cardHref(matchCards(index,["Ranger"]).get(0)[0]),"/classes/ranger");
assert.equal(cardHref(card("A & B","items")),"/database/items?q=A%20%26%20B");
const mods=cardIndex([card("Ignite"),card("Ignite","modifiers",["点燃"]),card("Cold Resistance","modifiers")]);
const hits=[...matchCards(mods,["Check cold resistance and ignite.","点燃"]).values()].flat();
assert.deepEqual(hits.map(cardHref),["/database/modifiers?q=Cold%20Resistance","/database/modifiers?q=Ignite"]);
console.log("Answer card matching and navigation passed.");

const screenCards=(question,line)=>[...matchCards(index,[line],question).values()].flat().map(cardHref);
assert.deepEqual(screenCards("Help with my passive tree","Arc Magnitude near Ranger starting area"),["/skill-tree"]);
assert.deepEqual(screenCards("看一下装备","Goldrim"),["/database/items","/database/items?q=Goldrim"]);
assert.deepEqual(screenCards("Analyze this screenshot","Check your support gems."),["/database/support-gems"]);
assert.deepEqual(screenCards("What boss is this?","Watch for the second slam."),["/database/bosses"]);
assert.deepEqual(screenCards("My passive tree","My main skill is Lightning Arrow."),["/skill-tree","/database/skill-gems?q=Lightning%20Arrow"]);
assert.equal(cardHref({...card("External","screen"),path:"https://example.org"}),"/database");

const passives=cardIndex([{...card("Crystal Wall","passives"),path:"/skill-tree?node=321"},card("Armour","modifiers"),card("Evasion","modifiers")]);
assert.deepEqual([...matchCards(passives,["Crystal Wall is a keystone.","This does not add Armour or Evasion."],"What is this passive?").values()].flat().map(cardHref),["/skill-tree?node=321"]);
assert.equal(cardHref({...card("x","passives"),path:"//invalid.example"}),"/skill-tree");
