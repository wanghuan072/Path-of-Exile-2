import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { ScanSemanticMode, WaffoPancake } from "@waffo/pancake-ts";
import { auditScan, type TrialKind } from "./billing/store";

export class SafetyError extends Error {
  readonly status: number;
  constructor(status = 503, output = false) {
    super(
      output && (status === 403 || status === 422)
        ? "We couldn’t safely display this response. Try asking a different question."
        : status === 403
          ? "This request does not meet our acceptable use policy. Please rephrase it."
          : status === 422
            ? "This request needs further review. Please try a different question."
            : status === 429
              ? "Safety checks are busy. Please try again in a minute."
              : "Safety checks are temporarily unavailable. Please try again later.",
    );
    this.status = status;
  }
}

export type PromptInput = {
  kind: TrialKind;
  parts: (string | null | undefined)[];
};

// Pack entire messages together. Each validated field fits inside the API limit.
export async function checkPrompt(
  { kind, parts }: PromptInput,
  signal: AbortSignal,
  phase: "input" | "output" = "input",
) {
  const merchantId =
    process.env.WAFFO_SCAN_MERCHANT_ID || process.env.WAFFO_MERCHANT_ID;
  const privateKey =
    process.env.WAFFO_SCAN_PRIVATE_KEY || process.env.WAFFO_PRIVATE_KEY;
  if (!merchantId || !privateKey) throw new SafetyError();
  const prompts: string[] = [];
  for (const part of parts) {
    if (!part?.trim()) continue;
    if (part.length > 10000) throw new SafetyError(422);
    const last = prompts.at(-1);
    if (last && last.length + 1 + part.length <= 10000)
      prompts[prompts.length - 1] += "\n" + part;
    else prompts.push(part);
  }
  if (!prompts.length) throw new SafetyError(422);
  const generation = randomUUID();
  let retryAfter = 60;
  let httpStatus: number | undefined;
  let deadline: AbortSignal;
  const timeoutMs = phase === "input" ? 12000 : 15000;
  try {
    const client = new WaffoPancake({
      merchantId,
      privateKey: privateKey.replaceAll("\\n", "\n"),
      fetch: async (url, options) => {
        deadline = AbortSignal.timeout(timeoutMs);
        const r = await fetch(url, {
          ...options,
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.any([signal, deadline]),
        });
        httpStatus = r.status;
        if (r.status === 429)
          retryAfter = Number(r.headers.get("retry-after") || 60);
        return r;
      },
    });
    for (const prompt of prompts) {
      for (let attempt = 0; attempt < 2; attempt++) {
        signal.throwIfAborted();
        retryAfter = 60;
        httpStatus = undefined;
        const started = Date.now();
        const verdict = await client.contentSafety
          .scanPrompt({ prompt, semantic: ScanSemanticMode.Enforce })
          .catch(async (error) => {
            signal.throwIfAborted();
            const status = httpStatus ?? (Number.isInteger(error?.status) ? error.status : undefined);
            const timeout = deadline?.aborted || error?.name === "TimeoutError";
            const network = ["ECONNRESET", "ETIMEDOUT", "EAI_AGAIN", "UND_ERR_SOCKET",
              "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT"]
              .includes(error?.cause?.code ?? error?.code);
            const transient = status === 429 ? retryAfter >= 0 && retryAfter <= 5 :
              status && status >= 400 ? [502,503,504].includes(status) : timeout || network;
            const retry = attempt === 0 && transient;
            console.warn("safety_scan_error", JSON.stringify({
              kind, phase, generation, attempt: attempt + 1, status, retry,
              reason: timeout ? "timeout" : network ? "network" : status ? "http" : "sdk",
              elapsedMs: Date.now() - started, timeoutMs,
            }));
            if (!retry) throw new SafetyError(status === 429 ? 429 : 503);
            await delay(status === 429 ? retryAfter * 1000 : 350, undefined, { signal });
            return null;
          });
        if (!verdict) {
          if (attempt) throw new SafetyError();
          continue;
        }
        const { requestId, action, reasonCode } = verdict;
        if (
          !requestId ||
          !reasonCode ||
          !["allow", "review", "block"].includes(action)
        )
          throw new SafetyError();
        await auditScan(
          generation,
          phase === "output" ? `${kind}:output` : kind,
          requestId,
          action,
          reasonCode,
        );
        if (action === "allow" && reasonCode === "allowed") break;
        if (action === "block") throw new SafetyError(403);
        if (reasonCode === "service_degraded" && !attempt) {
          await delay(400, undefined, { signal });
          continue;
        }
        throw new SafetyError(reasonCode === "review_required" ? 422 : 503);
      }
    }
    signal.throwIfAborted();
    return generation;
  } catch (error) {
    if (error instanceof SafetyError) throw error;
    console.error("Prompt safety check unavailable.");
    throw new SafetyError();
  }
}

// Prompt Sift is a text check. Also reject attempts to solicit credentials,
// redirect to executable links or expose internal tool markup in player output.
export async function checkOutput(
  kind: TrialKind,
  text: string,
  signal: AbortSignal,
) {
  try {
    const normalized = text
      .normalize("NFKC")
      .replace(/[\u200B-\u200F\u2060\uFEFF]/g, "");
    if (!normalized.trim() || text.length > 10000) throw new SafetyError(422);
    // Apply the same local credential guard before the remote output scan.
    if (/(?:发给我|发送给我|提供|粘贴|输入|告诉我|分享)(?:你的|您的)?\s*(?:密码|验证码|恢复短语|会话令牌|API\s*密钥)|(?:パスワード|認証コード|APIキー)を(?:入力|送信|教えて|貼り付け)|(?:비밀번호|인증\s*코드|API\s*키)(?:을|를)\s*(?:입력|보내|알려|붙여)/iu.test(normalized))
      throw new SafetyError(403);
    if (
      /<\/?(?:tool_calls?|script|iframe|think)\b|(?:javascript|vbscript|data)\s*:\s*(?:text\/html|[^\s]+\()|\b(?:send me|give me|paste|enter|provide|share with me)\s+(?:your |the )?(?:password|session cookie|api key|verification code|recovery phrase)\b/i.test(
        normalized,
      )
    )
      throw new SafetyError(403);
    await checkPrompt({ kind, parts: [text] }, signal, "output");
  } catch (error) {
    throw new SafetyError(
      error instanceof SafetyError ? error.status : 503,
      true,
    );
  }
}
