import { trackRequestUsage, usageBlock } from "../ai-usage";
import { authAvailability } from "../auth/server";
import { getAIConfig } from "../ai-config";
import {
  chatHealth,
  pauseSeconds,
  tokenBudget,
  reserveTrial,
  type TrialKind,
} from "./store";
import { hasReviewAccess, billingUser, subscriptionFor } from "./waffo";

export async function withAgentAccess(
  req: Request,
  kind: TrialKind,
  run: (release?: () => Promise<void>) => Response | Promise<Response>,
  trace?: string,
) {
  if (!authAvailability().credentials)
    return Response.json(
      { error: "Agent access is unavailable." },
      { status: 503 },
    );
  const user = await billingUser(req.headers);
  if (!user)
    return Response.json(
      { error: "Sign in to use the AI assistant.", code: "LOGIN_REQUIRED" },
      { status: 401, headers: { "Cache-Control": "private, no-store" } },
    );
  const config = getAIConfig(process.env, req.headers);
  const model = kind === "vision" ? config.visionModel : config.chatModel;
  return trackRequestUsage(user.id, kind, model, async () => {
    if (kind !== "related" && model) {
      const health = await chatHealth(model);
      const paused = pauseSeconds(health);
      if (paused || (await tokenBudget()).blocked) {
        usageBlock(paused ? "provider_cooldown" : "budget");
        console.warn(
          "ai_access_paused",
          JSON.stringify({
            trace,
            kind,
            retryAfter: paused || undefined,
            issue: paused ? health?.reason : undefined,
            reason: paused ? "provider_cooldown" : "budget",
            modelCalls: 0,
          }),
        );
        const error = paused
          ? "The assistant is temporarily offline. " +
            (health?.reason === "quota"
              ? "Provider quota exhausted. Service needs additional capacity. "
              : "Try again in " + Math.ceil(paused / 60) + " min. ") +
            "No question was charged."
          : "The assistant has reached its usage limit. No question was charged.";
        return Response.json(
          { error },
          {
            status: 503,
            headers: {
              "Cache-Control": "private, no-store",
              ...(paused ? { "Retry-After": String(paused) } : {}),
            },
          },
        );
      }
    }
    if ((await hasReviewAccess(user)) || (await subscriptionFor(user.id)))
      return run();

    const reservation = await reserveTrial("account:" + user.id, kind);
    if (!reservation.accepted)
      return Response.json(
        {
          error: "Daily free allowance used.",
          code: "TRIAL_LIMIT",
          resetsAt: reservation.resetsAt,
        },
        { status: 429, headers: { "Cache-Control": "private, no-store" } },
      );
    try {
      const response = await run(reservation.release);
      if (!response.ok) await reservation.release();
      return response;
    } catch (error) {
      await reservation.release();
      throw error;
    }
  });
}
