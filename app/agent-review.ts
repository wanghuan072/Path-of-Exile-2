import { renderPlan, type preparePlan, type PlanAudit } from "./answer-plan";
import { singlePassAnswer, type searchEvidence } from "./game-search";
type ReviewInput = {
  draft: string;
  web: ReturnType<typeof searchEvidence>;
  question: string;
  brief: boolean;
  checks: NonNullable<Parameters<typeof singlePassAnswer>[4]>;
  liveMechanics: ReadonlySet<string>;
  origin:
    | { mode: "display" }
    | {
        mode: "provider";
        plan?: ReturnType<typeof preparePlan>;
        included: number;
        conflicts: Set<number>;
        extraUrls: string[];
      };
};
// The ID spaces for vendor documents, independent excerpts, structured
// facts and cached, display-ordered pages must never be interchangeable.
export function reviewDraft({
  draft,
  web,
  question,
  brief,
  checks,
  liveMechanics,
  origin,
}: ReviewInput): {
  answer?: ReturnType<typeof singlePassAnswer>;
  audit?: PlanAudit;
} {
  const provider = origin.mode === "provider" ? origin : undefined;
  if (provider?.plan && /^\s*(?:```(?:json)?\s*)?\{/i.test(draft)) {
    const result = renderPlan(
      draft,
      provider.plan,
      web,
      provider.included,
      provider.conflicts,
    );
    if (!result) {
      checks.reason = "invalid_plan";
      return {};
    }
    const { audit } = result;
    checks.verifiedGroups = audit.verifiedGroups;
    checks.unresolved = audit.unresolved;
    checks.partial =
      audit.unresolved > 0 || audit.verifiedMarkers < audit.nativeMarkers;
    checks.restored = audit.completedFacts;
    checks.format = "evidence_plan";
    return result;
  }
  const answer = singlePassAnswer(
    draft,
    web,
    question,
    brief,
    checks,
    provider?.conflicts ?? new Set(),
    provider?.extraUrls ?? [],
    origin.mode,
    liveMechanics,
  );
  return { answer };
}
