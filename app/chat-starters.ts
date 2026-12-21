import type { Entry } from "./db";
import type { Guide } from "./build-rules";

export type Starters = {
  title: string;
  questions: [string, string, string, string];
};
export function classQuestions(entry: Entry, guides: Guide[]): Starters {
  const name = entry.name;
  const branches = entry.asc?.map((x) => x.name) ?? [];
  const routes = guides.filter((g) => g.stages[0]?.stage === "Act 1");
  const skills = [
    ...new Set(routes.map((g) => g.stages[0]?.skills[0]).filter(Boolean)),
  ];
  const lead = skills[0];
  return {
    title: name + " · Choosing a build",
    questions: [
      skills.length > 1
        ? "Should I start my " +
          name +
          " with " +
          lead +
          " or " +
          skills[1] +
          "?"
        : "Which " + name + " skills work well in Act 1 with basic gear?",
      "Which early defensive passives should I take on my " + name + "?",
      lead
        ? "Which supports should I try first with " +
          lead +
          ", and when should I switch?"
        : "Which gear stats matter most for a " + name + " in Act 1?",
      branches.length > 1
        ? "How do " +
          branches.slice(0, -1).join(", ") +
          " and " +
          branches.at(-1) +
          " compare for boss fights?"
        : "How can I improve my " + name + " against bosses?",
    ],
  };
}
export function buildQuestions(
  title: string,
  stage: string,
  skills: string[],
  previous?: Guide["stages"][number],
): Starters {
  const skill = skills[0] || title;
  const added = previous && skills.find((x) => !previous.skills.includes(x));
  return {
    title: title + " · " + stage,
    questions: [
      "What should I upgrade first for " +
        title +
        " in " +
        stage +
        " on a tight budget?",
      "Which supports help " +
        skill +
        " against a single boss in " +
        stage +
        "?",
      added
        ? "What does " +
          added +
          " add to the setup after " +
          previous?.stage +
          "?"
        : "Which stats should I look for on gear for " + skill + "?",
      "How do I improve my defences in " +
        stage +
        " without giving up too much damage?",
    ],
  };
}
export function campaignQuestions(act?: number): Starters {
  const area = act ? "Act " + act : "the campaign";
  return {
    title: act ? area + " · Quest route" : "Campaign rewards",
    questions: [
      "Which permanent bonuses can I miss in " + area + "?",
      "Which optional bosses in " + area + " are worth a detour?",
      "How can I tell if I claimed a reward in " + area + "?",
      act
        ? "What should I check before leaving " + area + "?"
        : "Where can I pick up permanent Spirit bonuses?",
    ],
  };
}
