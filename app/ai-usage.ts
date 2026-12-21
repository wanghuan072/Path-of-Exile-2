let day = "";
let calls = 0;

export function countModelCall() {
  const today = new Date().toISOString().slice(0, 10);
  if (day !== today) {
    day = today;
    calls = 0;
  }
  calls++;
}

export function recordModelRequest(status: number, started: number) {
  if (process.env.AI_USAGE_LOG === "1") {
    console.info(
      JSON.stringify({
        event: "ai_model_request",
        status,
        ms: Date.now() - started,
        modelCallsToday: calls,
      }),
    );
  }
}

export async function recordModelTokens(usage: unknown, model?: string) {
  if (typeof usage !== "object" || usage === null) return;
  const tokens = {} as Record<string, number>;
  for (const key of ["prompt_tokens", "completion_tokens", "total_tokens"]) {
    const value = (usage as Record<string, unknown>)[key];
    if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0)
      tokens[key] = value;
  }
  if (!Object.keys(tokens).length) return;
  if (process.env.AI_USAGE_LOG === "1")
    console.info(JSON.stringify({ event: "ai_model_tokens", ...tokens }));
  const account = usageAccount.getStore();
  if (!account || !model) return;
  const input = tokens.prompt_tokens ?? 0;
  const output = tokens.completion_tokens ?? 0;
  try {
    await saveTokenUsage(
      account.userId,
      model,
      account.kind,
      input,
      output,
      tokens.total_tokens ?? input + output,
    );
  } catch {
    console.error("Could not persist model token usage.");
  }
}
import { AsyncLocalStorage } from "node:async_hooks";
import { saveTokenUsage, type TrialKind } from "./billing/store";

const usageAccount = new AsyncLocalStorage<{
  userId: string;
  kind: TrialKind;
}>();

export function withUsageAccount<T>(
  userId: string,
  kind: TrialKind,
  run: () => T,
) {
  return usageAccount.run({ userId, kind }, run);
}
