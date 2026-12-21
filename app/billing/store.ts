import { dailyLimit } from "./plan";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { postgresPool } from "../postgres";

let connection: DatabaseSync | undefined;

const schema = `
  CREATE TABLE IF NOT EXISTS trial_usage (
    device TEXT NOT NULL, day INTEGER NOT NULL, kind TEXT NOT NULL,
    count INTEGER NOT NULL, PRIMARY KEY (device, day, kind)
  );
  CREATE INDEX IF NOT EXISTS trial_day ON trial_usage (day);
  CREATE TABLE IF NOT EXISTS subscriptions (
    scope TEXT NOT NULL, order_id TEXT NOT NULL, user_id TEXT NOT NULL,
    state TEXT NOT NULL, expires_at BIGINT NOT NULL, updated_at BIGINT NOT NULL,
    PRIMARY KEY (scope, order_id)
  );
  CREATE INDEX IF NOT EXISTS subscription_user ON subscriptions (scope, user_id, expires_at);
  CREATE TABLE IF NOT EXISTS billing_payments (
    scope TEXT NOT NULL, payment_id TEXT NOT NULL, order_id TEXT NOT NULL, user_id TEXT NOT NULL,
    status TEXT NOT NULL, created_at TEXT NOT NULL, amount TEXT NOT NULL,
    currency TEXT NOT NULL, refund_status TEXT NOT NULL, refunded_amount TEXT NOT NULL,
    PRIMARY KEY (scope, payment_id)
  );
  CREATE INDEX IF NOT EXISTS billing_payment_user ON billing_payments (scope, user_id, created_at);
  CREATE TABLE IF NOT EXISTS checkout_attempts (
    scope TEXT NOT NULL, user_id TEXT NOT NULL, id TEXT NOT NULL, expires_at BIGINT NOT NULL,
    PRIMARY KEY (scope, user_id)
  );
  CREATE TABLE IF NOT EXISTS ai_token_usage (
    day INTEGER NOT NULL, user_id TEXT NOT NULL, model TEXT NOT NULL, kind TEXT NOT NULL,
    calls BIGINT NOT NULL, input_tokens BIGINT NOT NULL, output_tokens BIGINT NOT NULL, total_tokens BIGINT NOT NULL,
    PRIMARY KEY (day, user_id, model, kind)
  );
`;

function database() {
  if (connection) return connection;
  const path = process.env.BILLING_DB_PATH || ".local/billing.sqlite";
  const filename =
    path === ":memory:" ? path : resolve(/* turbopackIgnore: true */ path);
  if (path !== ":memory:") mkdirSync(dirname(filename), { recursive: true });
  const db = new DatabaseSync(filename);
  db.exec("PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;");
  db.exec(schema);
  return (connection = db);
}

function billingPool() {
  // Keep local test orders and trial counters out of a shared Neon database.
  if (
    process.env.NODE_ENV === "development" &&
    process.env.VERCEL !== "1" &&
    process.env.WAFFO_MODE === "test" &&
    process.env.WAFFO_LOCAL_ISOLATION === "1"
  )
    return undefined;
  return postgresPool();
}

export async function initializeBilling() {
  const pg = billingPool();
  if (pg) await pg.query(schema);
  else database();
}

type Parameter = string | number;

async function query<T>(sql: string, values: Parameter[] = []): Promise<T[]> {
  const pg = billingPool();
  if (pg) {
    let index = 0;
    const prepared = sql.replaceAll("?", () => "$" + ++index);
    const result = await pg.query(prepared, values);
    return result.rows as T[];
  }
  return database()
    .prepare(sql)
    .all(...(values as SQLInputValue[])) as T[];
}

export { dailyLimit };

// One shared row per model, including across serverless instances. Never log
// prompts, provider response bodies, keys or account IDs in health records.
const healthSchema = `CREATE TABLE IF NOT EXISTS ai_service_health (
  model TEXT PRIMARY KEY, last_success BIGINT NOT NULL, last_failure BIGINT NOT NULL,
  reason TEXT NOT NULL, failures INTEGER NOT NULL, blocked INTEGER NOT NULL,
  failure_count BIGINT NOT NULL, last_reason TEXT NOT NULL
)`;
let healthReady: Promise<unknown> | undefined;
function ensureHealth() {
  return (healthReady ??= query(healthSchema).catch((error) => {
    healthReady = undefined;
    throw error;
  }));
}

let scansReady: Promise<unknown> | undefined;
let nextScanCleanup = 0;
export async function auditScan(generation:string, kind:TrialKind | `${TrialKind}:output`, requestId:string, action:string, reason:string) {
  scansReady ??= query(`CREATE TABLE IF NOT EXISTS ai_prompt_checks (
    request_id TEXT PRIMARY KEY, generation_id TEXT NOT NULL, kind TEXT NOT NULL,
    action TEXT NOT NULL, reason TEXT NOT NULL, checked_at BIGINT NOT NULL
  )`).catch(error=>{scansReady=undefined;throw error;});
  await scansReady;
  const now=Date.now();
  await query("INSERT INTO ai_prompt_checks(request_id,generation_id,kind,action,reason,checked_at) VALUES (?,?,?,?,?,?)",
    [requestId,generation,kind,action,reason,now]);
  if(now>=nextScanCleanup){
    nextScanCleanup=now+86400000;
    await query("DELETE FROM ai_prompt_checks WHERE checked_at < ?",[now-30*86400000]).catch(()=>console.error("Prompt check cleanup failed."));
  }
}

export type ServiceIssue = "quota" | "auth" | "rate" | "timeout" | "generation";
const streakMs = 5 * 60_000;
export async function recordChatOutcome(
  model: string,
  issue?: ServiceIssue,
  now = Date.now(),
  startedAt = now,
) {
  try {
    await ensureHealth();
    const hard = issue === "quota" || issue === "auth";
    const [state] = await query<{ blocked: number; failures: number }>(
      `
      INSERT INTO ai_service_health
        (model,last_success,last_failure,reason,failures,blocked,failure_count,last_reason)
      VALUES (?,?,?,?,?,?,?,?)
      ON CONFLICT (model) DO UPDATE SET
        last_success = CASE WHEN excluded.failures=0 THEN excluded.last_success ELSE ai_service_health.last_success END,
        last_failure = CASE WHEN excluded.failures=1 THEN excluded.last_failure ELSE ai_service_health.last_failure END,
        last_reason = CASE WHEN excluded.failures=1 THEN excluded.reason ELSE ai_service_health.last_reason END,
        reason = CASE WHEN excluded.failures=0 THEN ''
          WHEN excluded.blocked=1 OR ai_service_health.blocked=0 THEN excluded.reason ELSE ai_service_health.reason END,
        failures = CASE WHEN excluded.failures=0 THEN 0
          WHEN ai_service_health.last_failure < ? THEN 1 ELSE ai_service_health.failures+1 END,
        blocked = CASE WHEN excluded.failures=0 THEN 0
          WHEN excluded.blocked=1 OR ai_service_health.blocked=1
            OR (ai_service_health.last_failure >= ? AND ai_service_health.failures>=2) THEN 1 ELSE 0 END,
        failure_count = ai_service_health.failure_count + excluded.failure_count
      WHERE excluded.failures=1 OR ai_service_health.last_failure <= ?
      RETURNING blocked, failures`,
      [
        model,
        issue ? 0 : now,
        issue ? now : 0,
        issue ?? "",
        Number(!!issue),
        Number(hard),
        Number(!!issue),
        issue ?? "",
        now - streakMs,
        now - streakMs,
        startedAt,
      ],
    );
    if (issue)
      console.warn("ai_chat_failure", {
        model,
        issue,
        failures: state.failures,
        paused: !!state.blocked,
      });
  } catch {
    // Telemetry must never turn a delivered answer into a failed turn.
    console.error("Could not persist AI service health.");
  }
}

export async function chatHealth(model: string) {
  await ensureHealth();
  const [row] = await query<{
    last_success: number | string;
    last_failure: number | string;
    reason: ServiceIssue | "";
    failures: number;
    blocked: number;
    failure_count: number | string;
    last_reason: ServiceIssue | "";
  }>("SELECT * FROM ai_service_health WHERE model=?", [model]);
  return row;
}

export async function canSellAI(
  config: { chatEnabled: boolean; chatModel?: string },
  environment: "test" | "prod",
) {
  if (environment === "test") return true;
  if (!config.chatEnabled || !config.chatModel) return false;
  try {
    const health = await chatHealth(config.chatModel);
    return !!health && !health.blocked && Number(health.last_success) > 0;
  } catch {
    console.error("Cannot verify AI availability. New checkouts paused.");
    return false;
  }
}

export async function modelTokens(model: string) {
  const [row] = await query<{ tokens: string | number }>(
    "SELECT COALESCE(SUM(total_tokens),0) AS tokens FROM ai_token_usage WHERE model=?",
    [model],
  );
  return Number(row.tokens);
}
const dayMs = 86_400_000;
export type TrialKind = "chat" | "vision" | "related";
let lastPrunedDay = -1;

export async function reserveTrial(
  device: string,
  kind: TrialKind,
  now = Date.now(),
) {
  const day = Math.floor(now / dayMs);
  if (lastPrunedDay < day) {
    await query("DELETE FROM trial_usage WHERE day < ?", [day - 2]);
    lastPrunedDay = day;
  }
  const [reservation] = await query<{ count: number }>(
    `
    INSERT INTO trial_usage (device, day, kind, count) VALUES (?, ?, ?, 1)
    ON CONFLICT (device, day, kind) DO UPDATE SET count = trial_usage.count + 1
    WHERE trial_usage.count < ? RETURNING count
  `,
    [device, day, kind, dailyLimit],
  );
  let released = false;
  return {
    accepted: Boolean(reservation),
    resetsAt: new Date((day + 1) * dayMs).toISOString(),
    async release() {
      if (!reservation || released) return;
      released = true;
      await query(
        `UPDATE trial_usage SET count = count - 1
        WHERE device = ? AND day = ? AND kind = ? AND count > 0`,
        [device, day, kind],
      );
    },
  };
}

export async function activeSubscription(
  scope: string,
  userId: string,
  now = Date.now(),
) {
  const [row] = await query<{ state: string; expires_at: string | number }>(
    `
    SELECT state, expires_at FROM subscriptions
    WHERE scope = ? AND user_id = ? AND expires_at > ?
      AND state IN ('active', 'canceling', 'past_due')
    ORDER BY expires_at DESC LIMIT 1`,
    [scope, userId, now],
  );
  return row
    ? { state: row.state, expiresAt: Number(row.expires_at) }
    : undefined;
}

export async function recordSubscription({
  scope,
  orderId,
  userId,
  state,
  expiresAt,
  updatedAt,
}: {
  scope: string;
  orderId: string;
  userId: string;
  state: string;
  expiresAt: number;
  updatedAt: number;
}) {
  await query(
    `
    INSERT INTO subscriptions (scope, order_id, user_id, state, expires_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (scope, order_id) DO UPDATE SET
      state = excluded.state, expires_at = excluded.expires_at, updated_at = excluded.updated_at
    WHERE subscriptions.user_id = excluded.user_id
      AND (excluded.updated_at > subscriptions.updated_at
        OR (excluded.updated_at = subscriptions.updated_at
          AND excluded.state = 'ended' AND subscriptions.state != 'ended'))
  `,
    [scope, orderId, userId, state, expiresAt, updatedAt],
  );
}

export const checkoutDurationSeconds = 1800;

export async function latestCheckoutId(scope: string, userId: string) {
  const [row] = await query<{ id: string }>(
    "SELECT id FROM checkout_attempts WHERE scope = ? AND user_id = ?",
    [scope, userId],
  );
  return row?.id;
}

export async function subscriptionOrderIds(scope: string, userId: string) {
  const rows = await query<{ order_id: string }>(
    `SELECT order_id FROM subscriptions WHERE scope = ? AND user_id = ?
    ORDER BY updated_at DESC LIMIT 20`,
    [scope, userId],
  );
  return rows.map(({ order_id }) => order_id);
}

export async function checkoutAttempt(
  scope: string,
  userId: string,
  now = Date.now(),
) {
  const candidateId = randomUUID();
  const [attempt] = await query<{ id: string }>(
    `
    INSERT INTO checkout_attempts AS attempts (scope,user_id,id,expires_at) VALUES (?, ?, ?, ?)
    ON CONFLICT (scope, user_id) DO UPDATE SET
      id = CASE WHEN attempts.expires_at <= ? THEN excluded.id ELSE attempts.id END,
      expires_at = CASE WHEN attempts.expires_at <= ? THEN excluded.expires_at ELSE attempts.expires_at END
    RETURNING id`,
    [
      scope,
      userId,
      candidateId,
      now + (checkoutDurationSeconds + 60) * 1000,
      now,
      now,
    ],
  );
  return { ...attempt, reused: attempt.id !== candidateId };
}

export async function releaseFailedCheckout(
  scope: string,
  userId: string,
  attemptId: string,
) {
  await query(
    "DELETE FROM checkout_attempts WHERE scope = ? AND user_id = ? AND id = ?",
    [scope, userId, attemptId],
  );
}

export async function saveTokenUsage(
  userId: string,
  model: string,
  kind: TrialKind,
  input: number,
  output: number,
  total: number,
) {
  await query(
    `INSERT INTO ai_token_usage
    (day,user_id,model,kind,calls,input_tokens,output_tokens,total_tokens)
    VALUES (?, ?, ?, ?, 1, ?, ?, ?)
    ON CONFLICT (day,user_id,model,kind) DO UPDATE SET
      calls = ai_token_usage.calls + 1,
      input_tokens = ai_token_usage.input_tokens + excluded.input_tokens,
      output_tokens = ai_token_usage.output_tokens + excluded.output_tokens,
      total_tokens = ai_token_usage.total_tokens + excluded.total_tokens`,
    [Math.floor(Date.now() / dayMs), userId, model, kind, input, output, total],
  );
}

export type PaymentRecord = {
  id: string;
  orderId: string;
  status: string;
  createdAt: string;
  amount: { display: string; currency: string };
  refundedAmount: { display: string; currency: string };
  refundStatus: string;
};

export async function savePayments(
  scope: string,
  userId: string,
  payments: PaymentRecord[],
) {
  if (!payments.length) return;
  await query(
    `INSERT INTO billing_payments
    (scope,payment_id,order_id,user_id,status,created_at,amount,currency,refund_status,refunded_amount)
    VALUES ${payments.map(() => "(?,?,?,?,?,?,?,?,?,?)").join(",")}
    ON CONFLICT (scope,payment_id) DO UPDATE SET status=excluded.status,
      refund_status=excluded.refund_status, refunded_amount=excluded.refunded_amount
    WHERE billing_payments.user_id=excluded.user_id AND billing_payments.order_id=excluded.order_id`,
    payments.flatMap((p) => [
      scope,
      p.id,
      p.orderId,
      userId,
      p.status,
      p.createdAt,
      p.amount.display,
      p.amount.currency,
      p.refundStatus,
      p.refundedAmount.display,
    ]),
  );
}

export async function storedPaymentHistory(
  scope: string,
  userId: string,
): Promise<PaymentRecord[]> {
  const rows = await query<{
    payment_id: string;
    order_id: string;
    status: string;
    created_at: string;
    amount: string;
    currency: string;
    refund_status: string;
    refunded_amount: string;
  }>(
    `SELECT payment_id, order_id, status, created_at, amount, currency, refund_status, refunded_amount
     FROM billing_payments WHERE scope=? AND user_id=? ORDER BY created_at DESC LIMIT 100`,
    [scope, userId],
  );
  return rows.map((p) => ({
    id: p.payment_id,
    orderId: p.order_id,
    status: p.status,
    createdAt: p.created_at,
    amount: { display: p.amount, currency: p.currency },
    refundStatus: p.refund_status,
    refundedAmount: { display: p.refunded_amount, currency: p.currency },
  }));
}

export async function adminBillingStats(scope?: string) {
  const today = Math.floor(Date.now() / dayMs);
  const since = today - 29;
  const [members, counts, usage] = await Promise.all([
    scope
      ? query<{
          user_id: string;
          order_id: string;
          state: string;
          expires_at: string;
        }>(
          `
      SELECT s.user_id, s.order_id, s.state, s.expires_at FROM subscriptions s
      WHERE s.scope = ? AND s.expires_at > ? AND s.state IN ('active','canceling','past_due')
      AND s.order_id = (SELECT t.order_id FROM subscriptions t
        WHERE t.scope=s.scope AND t.user_id=s.user_id AND t.state IN ('active','canceling','past_due')
        ORDER BY t.expires_at DESC, t.order_id DESC LIMIT 1)
      ORDER BY s.expires_at DESC LIMIT 50`,
          [scope, Date.now()],
        )
      : [],
    scope
      ? query<{ total: string }>(
          `SELECT COUNT(DISTINCT user_id) AS total FROM subscriptions
      WHERE scope = ? AND expires_at > ? AND state IN ('active','canceling','past_due')`,
          [scope, Date.now()],
        )
      : [],
    query<{
      day: number;
      model: string;
      calls: string;
      input_tokens: string;
      output_tokens: string;
      total_tokens: string;
    }>(
      `
      SELECT day, model, SUM(calls) AS calls, SUM(input_tokens) AS input_tokens,
        SUM(output_tokens) AS output_tokens, SUM(total_tokens) AS total_tokens
      FROM ai_token_usage WHERE day >= ? GROUP BY day, model ORDER BY day DESC, model ASC`,
      [since],
    ),
  ]);
  return { members, memberCount: Number(counts[0]?.total ?? 0), usage };
}
