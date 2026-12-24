let day = "";
let calls = 0;

export function countModelCall(endpoint?: string) {
  const detail = usageAccount.getStore()?.detail;
  if (detail) {
    detail.calls++;
    detail.mainland =
      endpoint === "https://tokenhub.tencentmaas.com/v1/chat/completions";
  }
  const today = new Date().toISOString().slice(0, 10);
  if (day !== today) {
    day = today;
    calls = 0;
  }
  calls++;
  const quality = usageAccount.getStore()?.quality;
  if (quality) quality.calls = (quality.calls ?? 0) + 1;
}

export function recordModelRequest(status: number, started: number) {
  const detail = usageAccount.getStore()?.detail;
  if (detail) detail.provider_status = status;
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
  if (account.detail) {
    const d = account.detail;
    d.model = model;
    d.input_tokens = tokens.prompt_tokens;
    d.output_tokens = tokens.completion_tokens;
    d.total_tokens =
      tokens.total_tokens ??
      (d.input_tokens !== undefined && d.output_tokens !== undefined
        ? d.input_tokens + d.output_tokens
        : undefined);
    const raw = usage as {
      prompt_tokens_details?: { cached_tokens?: unknown };
      cached_tokens?: unknown;
    };
    const cached =
      raw.prompt_tokens_details?.cached_tokens ?? raw.cached_tokens;
    if (
      typeof cached === "number" &&
      Number.isSafeInteger(cached) &&
      cached >= 0
    )
      d.cached_tokens = cached;
  }
  const input = tokens.prompt_tokens ?? 0;
  const output = tokens.completion_tokens ?? 0;
  const total = Math.max(tokens.total_tokens ?? 0, input + output);
  if (!total) return;
  if (account.quality) {
    if (account.searching) account.quality.searchTokens += total;
    else account.quality.answerTokens += total;
  }
  try {
    await saveTokenUsage(
      account.userId,
      model,
      account.kind,
      input,
      output,
      total,
    );
    if (account.hold) await cancelHold();
  } catch {
    console.error("Could not persist model token usage.");
  }
}
import { AsyncLocalStorage } from "node:async_hooks";
import {
  saveRequestUsage,
  type RequestUsage,
  reserveTokens,
  releaseTokens,
  saveTokenUsage,
  type TrialKind,
  type Quality,
} from "./billing/store";
import { randomUUID } from "node:crypto";

const usageAccount = new AsyncLocalStorage<{
  userId: string;
  kind: TrialKind;
  quality?: Quality;
  searching?: boolean;
  dispatched?: boolean;
  hold?: string;
  detail?: RequestUsage;
}>();
export function beginQuality() {
  const account = usageAccount.getStore();
  if (!account || account.kind === "related") return;
  const quality: Quality = {
    id: randomUUID(),
    requestId: account.detail?.id,
    completed: false,
    elapsed: 0,
    searchMs: 0,
    scanMs: 0,
    scanFailed: false,
    outcome: "off",
    returned: 0,
    included: 0,
    wiki: 0,
    cited: 0,
    searchTokens: 0,
    answerTokens: 0,
    domains: [],
  };
  account.quality = quality;
  return quality;
}
export function setSearching(value: boolean) {
  const account = usageAccount.getStore();
  if (account) account.searching = value;
}
export async function timedScan<T>(scan: () => Promise<T>) {
  const quality = usageAccount.getStore()?.quality;
  if (!quality) return scan();
  const start = Date.now();
  try {
    return await scan();
  } catch (error) {
    quality.scanFailed = true;
    throw error;
  } finally {
    quality.scanMs += Date.now() - start;
  }
}

export function withUsageAccount<T>(
  userId: string,
  kind: TrialKind,
  run: () => T,
) {
  return usageAccount.run({ userId, kind }, run);
}

export async function admitModel(input: object) {
  const account = usageAccount.getStore();
  if (!account) return true; // standalone offline fixtures
  if (account.dispatched) throw Error("One model request per turn");
  account.dispatched = true;
  const payload = input as {
    max_tokens?: number;
    web_search_options?: unknown;
  };
  const estimate =
    account.kind === "vision"
      ? 8192 + (payload.web_search_options ? 6000 : 0) +
        Math.ceil(Buffer.byteLength(JSON.stringify(input, (key,value)=>key==="image_url" ? undefined : value)) / 3)
      : Math.ceil(Buffer.byteLength(JSON.stringify(input)) / 3) +
        (payload.max_tokens ?? 2400) +
        (payload.web_search_options ? 6000 : 0);
  account.hold = await reserveTokens(estimate);
  return Boolean(account.hold);
}
export async function cancelHold() {
  const account = usageAccount.getStore();
  if (account?.hold) {
    await releaseTokens(account.hold);
    account.hold = undefined;
  }
}

export function usageBlock(reason: "provider_cooldown" | "budget") {
  const d = usageAccount.getStore()?.detail;
  if (d) d.reason = reason;
}

export async function trackRequestUsage(
  userId: string,
  kind: TrialKind,
  model: string | undefined,
  run: () => Promise<Response>,
) {
  return withUsageAccount(userId, kind, async () => {
    const account = usageAccount.getStore()!;
    if (kind === "related") return run();
    account.detail = {
      id: randomUUID(),
      user_id: userId,
      model: model ?? "",
      kind,
      created_ms: Date.now(),
      calls: 0,
      site_status: 0,
      provider_status: 0,
      elapsed_ms: 0,
      result: "failed",
      reason: "",
    };
    try {
      const response = await run();
      // Streaming chats finish inside ReadableStream.start, after moderation.
      if (!account.quality) await finishRequestUsage(response.status);
      return response;
    } catch (error) {
      await finishRequestUsage(400);
      throw error;
    }
  });
}

export async function finishRequestUsage(status: number) {
  const account = usageAccount.getStore();
  if (!account?.detail) return;
  const d = account.detail;
  account.detail = undefined;
  const q = account.quality;
  d.elapsed_ms = Date.now() - d.created_ms;
  d.site_status = status;
  d.reason =
    q?.fallback ||
    d.reason ||
    (status === 429 && !d.calls ? "trial_limit" : "");
  const ok = status >= 200 && status < 300 && (!q || (q.completed && !q.fallback));
  d.result = ok
    ? "success"
    : !d.calls &&
        (d.reason === "provider_cooldown" ||
          d.reason === "budget" ||
          status === 429 ||
          status === 403 ||
          status === 422)
      ? "blocked"
      : "failed";
  if (!d.calls) d.input_tokens = d.output_tokens = d.total_tokens = 0;
  await saveRequestUsage(d).catch(() =>
    console.error("Could not persist AI request usage."),
  );
}
