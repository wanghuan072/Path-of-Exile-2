import assert from "node:assert/strict";
import {cardHref,cardIndex,matchCards} from "../app/answer-cards.ts";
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
console.log("Answer card matching and navigation passed.");
