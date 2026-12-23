import { type ServiceIssue, blocksProvider } from "./billing/store";
import { type PromptInput, checkPrompt, SafetyError } from "./prompt-safety";
import type { getAIConfig } from "./ai-config";
import {
  recordModelRequest,
  recordModelTokens,
  countModelCall,
  admitModel,
  cancelHold,
  timedScan,
} from "./ai-usage";
import { combinedDraft } from "./game-search";
import { SearchSources, claimDispatch } from "./agent-sources";
export type ProviderSettings = ReturnType<typeof getAIConfig> & {
  safety: PromptInput;
};
const responseModels = new WeakMap<Response, string>();
export class ProviderFailure extends Error {
  readonly issue: ServiceIssue;
  readonly status?: number;
  pluginPaused = false;
  readonly scope: string;
  constructor(issue: ServiceIssue, status?: number, scope = 'unknown') {
    super(
      issue === "rate"
        ? "Provider rate limit. Try later."
        : "Provider unavailable.",
    );
    this.issue = issue;
    this.scope = scope;
    this.status = status;
  }
}
const approvals = new WeakMap<PromptInput, Promise<string>>();
export function approve(input: PromptInput, signal: AbortSignal) {
  let pending = approvals.get(input);
  if (!pending) {
    pending = timedScan(() => checkPrompt(input, signal));
    approvals.set(input, pending);
  }
  return pending;
}

export class BudgetBlocked extends Error {}
export function providerError(
  payload: unknown,
  status?: number,
  response?: Response,
) {
  type Detail = {
    code?: unknown;
    message?: unknown;
    message_zh?: unknown;
    request_id?: unknown;
    source?: unknown;
  };
  const body = payload as (Detail & { error?: Detail }) | null;
  const raw = body?.error ?? body;
  const code = String(raw?.code ?? "");
  const message = [raw?.message, raw?.message_zh]
    .filter((v) => typeof v === "string")
    .join(" ");
  const issue: ServiceIssue =
    code === "403004"
      ? "arrears"
      : code === "401007"
        ? "package"
        : code === "401008"
          ? "quota"
          : status === 402
            ? "billing"
            : status === 401 || status === 403
              ? "auth"
              : status === 429
                ? "rate"
                : "generation";
  const scope =
    issue === "arrears"
      ? "account"
      : /web[_ -]?search|yuanbao_search|联网搜索|搜索插件|联网检索/i.test(message)
        ? "search"
        : /model quota|model balance|模型额度|模型免费|模型资源包/i.test(message)
          ? "model"
          : "unknown";
  const requestId =
    raw?.request_id ??
    body?.request_id ??
    response?.headers.get("x-request-id");
  // Only log structured diagnostics, never upstream messages, prompts or credentials.
  console.warn("ai_provider_error", {
    status,
    issue,
    scope,
    code: /^\d{1,10}$/.test(code) ? code : "unknown",
    requestId:
      typeof requestId === "string" && /^[a-zA-Z0-9_-]{6,96}$/.test(requestId)
        ? requestId
        : undefined,
    source: ["gateway", "client", "upstream"].includes(String(raw?.source))
      ? raw?.source
      : undefined,
  });
  return new ProviderFailure(issue, status, scope);
}
export async function model(
  settings: ReturnType<typeof getAIConfig> & { safety: PromptInput },
  input: object,
  signal: AbortSignal,
) {
  if (!settings.endpoint || !settings.key) throw Error("AI is not configured.");
  if (
    "web_search_options" in input &&
    !["lite", "standard"].includes(process.env.AI_WEB_SEARCH ?? "")
  )
    throw Error("Provider search is disabled.");
  signal.throwIfAborted();
  const generation = await approve(settings.safety, signal);
  signal.throwIfAborted();
  console.info("ai_generation", generation, settings.safety.kind);
  claimDispatch(settings.safety);
  if (!(await admitModel(input))) throw new BudgetBlocked();
  if (signal.aborted) {
    await cancelHold();
    signal.throwIfAborted();
  }
  countModelCall(settings.endpoint);
  const started = Date.now();
  const r = await fetch(settings.endpoint, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + settings.key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
    signal,
    cache: "no-store",
    redirect: "error",
  });
  recordModelRequest(r.status, started);
  if (!r.ok) {
    const payload = await r.json().catch(() => null);
    if (payload?.usage && "model" in input && typeof input.model === "string")
      await recordModelTokens(payload.usage, input.model);
    else if (r.status < 500) await cancelHold();
    throw providerError(payload, r.status, r);
  }
  if ("model" in input && typeof input.model === "string")
    responseModels.set(r, input.model);
  return r;
}
export async function modelJSON(response: Response) {
  const data = await response.json();
  await recordModelTokens(data?.usage, responseModels.get(response));
  if (data?.error) {
    const failure = providerError(data, response.status, response);
    if (!data.usage && blocksProvider(failure.issue)) await cancelHold();
    throw failure;
  }
  return data;
}
// A tool invocation is not evidence that any sources were returned. Track the
// wire fields separately from URL validation, without logging source text.
// Keep search deltas private until the whole reply and its references pass moderation.
export async function readSearch(
  response: Response,
  progress: (kind: "sources" | "text" | "reasoning") => void,
  sources: SearchSources,
  streamExpected = false,
) {
  if (
    !streamExpected &&
    !response.headers.get("content-type")?.includes("text/event-stream")
  ) {
    const payload = await modelJSON(response);
    sources.collect(payload);
    return payload;
  }
  if (!response.body) throw new DraftFailure("missing_stream");
  let buffer = "",
    content = "",
    finish = "",
    done = false,
    tool = false,
    bytes = 0;
  let usage: unknown;
  function consume(line: string) {
    if (!line.startsWith("data:")) return;
    const raw = line.slice(5).trim();
    if (!raw) return;
    if (raw === "[DONE]") {
      done = true;
      return;
    }
    const frame = JSON.parse(raw);
    if (frame.usage) usage = frame.usage;
    if (frame.error) throw providerError(frame, response.status, response);
    const choice = frame.choices?.[0];
    const delta = choice?.delta ?? choice?.message;
    if (
      choice?.finish_reason === "content_filter" ||
      delta?.refusal ||
      choice?.message?.refusal
    )
      throw new SafetyError(403, true);
    if (choice?.finish_reason) finish = choice.finish_reason;
    if (delta?.tool_calls?.length || delta?.function_call) tool = true;
    if (sources.collect(frame)) progress("sources");
    if (delta?.reasoning_content) progress("reasoning");
    if (delta?.content) {
      const parts = Array.isArray(delta.content)
        ? delta.content
        : [delta.content];
      for (const part of parts) {
        if (part?.refusal || part?.type === "refusal")
          throw new SafetyError(403, true);
        if (typeof part === "string") content += part;
        else if (
          (part?.type === "text" || part?.type === "output_text") &&
          typeof part.text === "string"
        )
          content += part.text;
        else throw new SyntaxError("Unexpected search part");
        if (content.length > 10000) throw new SafetyError(422, true);
      }
      progress("text");
    }
  }
  try {
    for await (const chunk of response.body.pipeThrough(
      new TextDecoderStream(),
    )) {
      bytes += chunk.length;
      if (bytes > 2_000_000) throw new SyntaxError("Oversized response");
      const lines = (buffer + chunk).split("\n");
      buffer = lines.pop()!;
      for (const line of lines) {
        consume(line);
        if (done) break;
      }
      if (done) break;
    }
    if (!done) consume(buffer);
  } catch (error) {
    if (
      !usage &&
      error instanceof ProviderFailure &&
      blocksProvider(error.issue)
    )
      await cancelHold();
    throw error;
  } finally {
    await recordModelTokens(usage, responseModels.get(response));
  }
  if (!done) throw new DraftFailure("incomplete_stream");
  return {
    usage,
    choices: [
      { finish_reason: tool ? "tool_calls" : finish, message: { content } },
    ],
  };
}
// Log fixed codes only. Never log model text, raw finish reasons or tool arguments.
export class DraftFailure extends Error {
  readonly reasonCode: NonNullable<Parameters<typeof combinedDraft>[1]["reason"]> |
    "truncated" | "missing_choice" | "missing_finish" | "unexpected_finish" | "incomplete_stream" | "missing_stream";
  constructor(reasonCode: DraftFailure["reasonCode"]) {
    super("Incomplete response.");
    this.reasonCode = reasonCode;
  }
}

export function completedText(choice?: {
  finish_reason?: unknown;
  message?: NonNullable<Parameters<typeof combinedDraft>[0]> & { refusal?: unknown };
}, streamDone = false) {
  if (!choice) throw new DraftFailure("missing_choice");
  const {message, finish_reason: finish} = choice;
  if (finish === "content_filter" || message?.refusal ||
      (Array.isArray(message?.content) && message.content.some(
        part => part?.refusal || part?.type === "refusal")))
    throw new SafetyError(403, true);
  if (finish !== "stop" && !(streamDone && !finish))
    throw new DraftFailure(finish === "length" ? "truncated" :
      finish === "tool_calls" || finish === "function_call" ? "pending_tool" :
      !finish ? "missing_finish" : "unexpected_finish");
  const checks: Parameters<typeof combinedDraft>[1] = {};
  const answer = combinedDraft(message, checks);
  if (!answer) throw new DraftFailure(checks.reason ?? "invalid_format");
  return answer;
}

export async function generateText(
  settings: ProviderSettings,
  finalOptions: object,
  signal: AbortSignal,
) {
  const stream = await model(
    settings,
    { ...finalOptions, stream: true, stream_options: { include_usage: true } },
    signal,
  );
  const streaming = !stream.headers
    .get("content-type")
    ?.includes("application/json");
  const payload = await readSearch(
    stream,
    () => {},
    new SearchSources(),
    streaming,
  );
  return completedText(payload?.choices?.[0], streaming);
}
