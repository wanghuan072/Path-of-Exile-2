import { withUsageAccount } from "../ai-usage";
import { authAvailability } from "../auth/server";
import { getAIConfig } from "../ai-config";
import { coolingDown, tokenBudget, reserveTrial, type TrialKind } from "./store";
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
  const config=getAIConfig(process.env,req.headers);
  const model=kind==="vision"?config.visionModel:config.chatModel;
  if (kind !== "related" && model) {
    const paused = await coolingDown(model);
    if (paused || (await tokenBudget()).blocked) {
      console.warn("ai_access_paused", JSON.stringify({
        trace, kind, reason: paused ? "provider_cooldown" : "budget", modelCalls: 0,
      }));
      return Response.json({error:"The assistant is temporarily offline. Please try again later."},
        {status:503,headers:{"Cache-Control":"private, no-store"}});
    }
  }
  const execute = (release?: () => Promise<void>) =>
    withUsageAccount(user.id, kind, () => run(release));
  if ((await hasReviewAccess(user)) || (await subscriptionFor(user.id))) return execute();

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
    const response = await execute(reservation.release);
    if (!response.ok) await reservation.release();
    return response;
  } catch (error) {
    await reservation.release();
    throw error;
  }
}
