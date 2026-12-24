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

export type ServiceIssue = "arrears" | "package" | "billing" | "quota" | "auth" | "rate" | "timeout" | "generation";
const streakMs = 5 * 60_000;
export function blocksProvider(issue?:ServiceIssue|""){
  return issue==="quota" || issue==="auth" || issue==="arrears" || issue==="package" || issue==="billing";
}

export async function recordChatOutcome(
  model: string,
  issue?: ServiceIssue,
  now = Date.now(),
  startedAt = now,
) {
  try {
    await ensureHealth();
    const hard = blocksProvider(issue);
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
          WHEN excluded.blocked=1 OR ai_service_health.blocked=0 OR ai_service_health.reason NOT IN ('auth','billing','quota','arrears','package') THEN excluded.reason ELSE ai_service_health.reason END,
        failures = CASE WHEN excluded.failures=0 THEN 0
          WHEN ai_service_health.last_failure < ? THEN 1 ELSE ai_service_health.failures+1 END,
        blocked = CASE WHEN excluded.failures=0 THEN 0
          WHEN excluded.blocked=1 OR (ai_service_health.blocked=1 AND ai_service_health.reason IN ('auth','billing','quota','arrears','package')) THEN 1 ELSE 0 END,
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
  // Legacy generation streaks must not disable chat or checkout after upgrade.
  if (row?.blocked && !blocksProvider(row.reason)) row.blocked = 0;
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
    const budget=await tokenBudget();
    return !!health && !health.blocked && Number(health.last_success)>0 && !budget.pauseSales &&
      !(await coolingDown(searchHealthKey(config.chatModel)));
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

// No prompts, answers, URLs or account IDs. A random receipt allows one reversible vote.
let qualityReady: Promise<unknown> | undefined;
function ensureQuality(){
  return qualityReady ??= query(`CREATE TABLE IF NOT EXISTS ai_quality (
    id TEXT PRIMARY KEY, day INTEGER NOT NULL, completed INTEGER NOT NULL,
    elapsed INTEGER NOT NULL, search_ms INTEGER NOT NULL, scan_ms INTEGER NOT NULL,
    scan_failed INTEGER NOT NULL, outcome TEXT NOT NULL, returned INTEGER NOT NULL,
    included INTEGER NOT NULL, wiki INTEGER NOT NULL, cited INTEGER NOT NULL,
    search_tokens BIGINT NOT NULL, answer_tokens BIGINT NOT NULL,
    domains TEXT NOT NULL, helpful INTEGER NOT NULL DEFAULT 0
  )`).then(()=>query("CREATE INDEX IF NOT EXISTS quality_day ON ai_quality(day)"))
    .catch(error=>{qualityReady=undefined;throw error;});
}
export type Quality = {
  requestId?: string;
  stage?: "input" | "context" | "research" | "model" | "draft" | "references" | "output" | "delivery";
  validation?:"not_run"|"failed"|"partial"|"repaired"|"passed";
  calls?:number; attemptedCombine?:boolean; fallback?:string; rejected?:Record<string,number>;
  coverage?:{sources:number;sentences:number;supported:number};
  id:string; completed:boolean; elapsed:number; searchMs:number; scanMs:number;
  scanFailed:boolean; outcome:string; returned:number; included:number; wiki:number;
  cited:number; searchTokens:number; answerTokens:number; domains:string[];
};
// Keep older quality records intact. Only store counts and fixed reason codes.
let detailReady: Promise<unknown> | undefined;
function ensureDetail(){
  return detailReady ??= query(`CREATE TABLE IF NOT EXISTS ai_web_quality (
    id TEXT PRIMARY KEY REFERENCES ai_quality(id) ON DELETE CASCADE,
    attempted INTEGER NOT NULL, fallback TEXT NOT NULL, rejected TEXT NOT NULL,
    sources INTEGER NOT NULL, sentences INTEGER NOT NULL, supported INTEGER NOT NULL
  )`).catch(error=>{detailReady=undefined;throw error;});
}
let metricsReady:Promise<unknown>|undefined;
function ensureMetrics(){
  return metricsReady??=query(`CREATE TABLE IF NOT EXISTS ai_turn_metrics (
    id TEXT PRIMARY KEY REFERENCES ai_quality(id) ON DELETE CASCADE,
    validation TEXT NOT NULL, model_calls INTEGER NOT NULL
  )`).catch(error=>{metricsReady=undefined;throw error;});
}
let cleanupDay=-1;
export async function saveQuality(q:Quality){
  await ensureQuality();
  const day=Math.floor(Date.now()/dayMs);
  await query(`INSERT INTO ai_quality
    (id,day,completed,elapsed,search_ms,scan_ms,scan_failed,outcome,returned,included,wiki,cited,search_tokens,answer_tokens,domains)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [q.id,day,+q.completed,q.elapsed,q.searchMs,q.scanMs,+q.scanFailed,q.outcome,q.returned,q.included,q.wiki,q.cited,q.searchTokens,q.answerTokens,q.domains.join(",")]);
  if (q.completed && q.requestId) {
    await ensureLedger();
    await query(`INSERT INTO ai_feedback_links(receipt,request_id)
      SELECT ?,id FROM ai_request_usage WHERE id=? AND kind IN ('chat','vision') AND result='success'`,[q.id,q.requestId]);
  }
  await ensureMetrics();
  await query("INSERT INTO ai_turn_metrics(id,validation,model_calls) VALUES(?,?,?)",[q.id,q.validation??"not_run",q.calls??0]);
  if(q.coverage || q.attemptedCombine!==undefined){
    await ensureDetail();
    await query("INSERT INTO ai_web_quality (id,attempted,fallback,rejected,sources,sentences,supported) VALUES(?,?,?,?,?,?,?)",
      [q.id,Number(!!q.attemptedCombine),q.fallback||"",JSON.stringify(q.rejected??{}),
       q.coverage?.sources??0,q.coverage?.sentences??0,q.coverage?.supported??0]);
  }
  if(cleanupDay!==day){
    await ensureDetail();
    await query("DELETE FROM ai_web_quality WHERE id IN (SELECT id FROM ai_quality WHERE day < ?)",[day-29]);
    await query("DELETE FROM ai_turn_metrics WHERE id IN (SELECT id FROM ai_quality WHERE day < ?)",[day-29]);
    await query("DELETE FROM ai_quality WHERE day < ?",[day-29]);
    cleanupDay=day;
  }
}
export async function voteHelpful(id:string,rating:-1|0|1,userId:string){
  await ensureLedger();
  const rows=await query<{id:string}>(`UPDATE ai_quality SET helpful=?
    WHERE id=? AND completed=1 AND day>=? AND EXISTS (
      SELECT 1 FROM ai_feedback_links f JOIN ai_request_usage r ON r.id=f.request_id
      WHERE f.receipt=ai_quality.id AND r.user_id=? AND r.created_ms>=?
    ) RETURNING id`,[rating,id,Math.floor(Date.now()/dayMs)-29,userId,Date.now()-usageWindow]);
  return rows.length===1;
}
export async function qualityStats(){
  await ensureQuality();
  const since=Math.floor(Date.now()/dayMs)-29;
  const [summary]=await query<Record<string,string>>(`SELECT COUNT(*) AS attempts,
    SUM(completed) AS completed, SUM(CASE WHEN helpful=1 THEN 1 ELSE 0 END) AS helpful,
    SUM(CASE WHEN helpful=-1 THEN 1 ELSE 0 END) AS unhelpful, SUM(scan_failed) AS failed,
    SUM(CASE WHEN outcome NOT IN ('off','cached','supplemental','no_public_sources') THEN 1 ELSE 0 END) AS searches,
    SUM(CASE WHEN outcome='cached' THEN 1 ELSE 0 END) AS cached,
    SUM(CASE WHEN outcome='supplemental' THEN 1 ELSE 0 END) AS public_hits,
    SUM(CASE WHEN outcome='no_public_sources' THEN 1 ELSE 0 END) AS public_empty,
    SUM(CASE WHEN returned>0 THEN 1 ELSE 0 END) AS hits,
    SUM(returned) AS results, SUM(included) AS included, SUM(wiki) AS wiki,
    SUM(CASE WHEN completed=1 AND (included+wiki>0 OR domains<>'' OR outcome='cached') THEN 1 ELSE 0 END) AS researched,
    SUM(cited) AS cited, AVG(CASE WHEN completed=1 THEN elapsed END) AS elapsed,
    AVG(CASE WHEN search_ms>0 AND outcome NOT IN ('combined','cached') THEN search_ms END) AS search_ms, AVG(scan_ms) AS scan_ms,
    SUM(CASE WHEN outcome='combined' THEN completed ELSE 0 END) AS combined,
    AVG(CASE WHEN outcome='combined' AND completed=1 THEN elapsed END) AS combined_ms,
    SUM(CASE WHEN outcome='combined' THEN search_tokens ELSE 0 END) AS combined_tokens,
    SUM(CASE WHEN outcome<>'combined' THEN search_tokens ELSE 0 END) AS search_tokens, SUM(answer_tokens) AS answer_tokens
    FROM ai_quality WHERE day>=?`,[since]);
  await ensureDetail();
  const [extra]=await query<Record<string,string>>(`SELECT SUM(w.attempted) AS attempted_merge,
    SUM(CASE WHEN w.attempted=1 AND q.completed=1 AND q.outcome='combined' THEN 1 ELSE 0 END) AS merged,
    SUM(CASE WHEN q.completed=1 THEN w.sources ELSE 0 END) AS used_sources,
    SUM(w.supported) AS marked, SUM(w.sentences) AS sentences,
    AVG(CASE WHEN q.completed=1 THEN q.answer_tokens+q.search_tokens END) AS avg_web_tokens
    FROM ai_web_quality w JOIN ai_quality q ON q.id=w.id WHERE q.day>=?`,[since]);
  Object.assign(summary,extra);
  const reasons=await query<{fallback:string;rejected:string;n:string}>(`SELECT w.fallback,w.rejected,COUNT(*) AS n
    FROM ai_web_quality w JOIN ai_quality q ON q.id=w.id WHERE q.day>=? GROUP BY w.fallback,w.rejected`,[since]);
  const rejected=new Map<string,number>(), fallback=new Map<string,number>();
  for(const row of reasons){
    if(row.fallback)fallback.set(row.fallback,(fallback.get(row.fallback)||0)+Number(row.n));
    for(const [key,count] of Object.entries(JSON.parse(row.rejected)))
      rejected.set(key,(rejected.get(key)||0)+Number(count)*Number(row.n));
  }
  const groups=await query<{domains:string;hits:string}>("SELECT domains,COUNT(*) AS hits FROM ai_quality WHERE completed=1 AND day>=? AND domains<>'' GROUP BY domains",[since]);
  const sites=new Map<string,number>();
  for(const row of groups)for(const host of new Set(row.domains.split(",")))sites.set(host,(sites.get(host)??0)+Number(row.hits));
  await ensureMetrics();
  const [counts]=await query<Record<string,string>>(`SELECT
    SUM(CASE WHEN validation='passed' THEN 1 ELSE 0 END) AS passed,
    SUM(CASE WHEN validation='failed' THEN 1 ELSE 0 END) AS invalid,
    SUM(CASE WHEN validation='not_run' THEN 1 ELSE 0 END) AS skipped,
    SUM(CASE WHEN validation IN ('partial','repaired') THEN 1 ELSE 0 END) AS corrected,
    SUM(CASE WHEN model_calls=1 AND completed=1 THEN 1 ELSE 0 END) AS single_turns,
    SUM(CASE WHEN model_calls>1 THEN 1 ELSE 0 END) AS repeated
    FROM ai_turn_metrics m JOIN ai_quality q ON m.id=q.id WHERE day>=?`,[since]);
  Object.assign(summary,counts);
  const trend=await query<{day:number;turns:string;tokens:string;lost:string;missing:string}>(`SELECT day,
    COUNT(*) AS turns, SUM(search_tokens+answer_tokens) AS tokens,
    SUM(CASE WHEN completed=0 THEN search_tokens+answer_tokens ELSE 0 END) AS lost,
    SUM(CASE WHEN search_tokens+answer_tokens=0 THEN 1 ELSE 0 END) AS missing
    FROM ai_quality WHERE day>=? GROUP BY day ORDER BY day DESC LIMIT 7`,[since]);
  return {summary,trend,rejected:[...rejected],fallback:[...fallback],sites:[...sites].sort((a,b)=>b[1]-a[1]).slice(0,10)};
}

// Manual access has no payment, order or renewal. Retain closed grants for audit.
let grantsReady: Promise<void> | undefined;
async function ensureGrants() {
  return grantsReady ??= (async()=>{
    await query(`CREATE TABLE IF NOT EXISTS manual_memberships (
      id TEXT PRIMARY KEY, scope TEXT NOT NULL, user_id TEXT NOT NULL,
      granted_by TEXT NOT NULL, created_ms BIGINT NOT NULL, expires_at BIGINT NOT NULL,
      closed_ms BIGINT, revoked_by TEXT
    )`);
    await query(`CREATE UNIQUE INDEX IF NOT EXISTS manual_one_open
      ON manual_memberships(scope,user_id) WHERE closed_ms IS NULL`);
  })().catch(error=>{ grantsReady=undefined; throw error; });
}
function grantScope(scope?: string) {
  return [process.env.VERCEL_ENV || process.env.NODE_ENV || "local",scope || "unconfigured"].join(":");
}
export async function manualAccess(scope:string|undefined,userId:string,now=Date.now()) {
  await ensureGrants();
  const [row]=await query<{expires_at:number|string}>(`SELECT expires_at FROM manual_memberships
    WHERE scope=? AND user_id=? AND closed_ms IS NULL AND expires_at>?`,[grantScope(scope),userId,now]);
  return row && {state:"manual" as const, expiresAt:Number(row.expires_at)};
}
export async function grantMembership(scope:string|undefined,userId:string,adminId:string,days:number) {
  if(!Number.isInteger(days)||days<1||days>365||!userId||!adminId||userId===adminId) return false;
  await ensureGrants();
  const now=Date.now(), key=grantScope(scope);
  await query(`UPDATE manual_memberships SET closed_ms=expires_at
    WHERE scope=? AND user_id=? AND closed_ms IS NULL AND expires_at<=?`,[key,userId,now]);
  const rows=await query(`INSERT INTO manual_memberships
    (id,scope,user_id,granted_by,created_ms,expires_at)
    SELECT ?,?,?,?,?,? WHERE NOT EXISTS (
      SELECT 1 FROM subscriptions WHERE scope=? AND user_id=? AND expires_at>?
      AND state IN ('active','canceling','past_due')
    ) ON CONFLICT DO NOTHING RETURNING id`,
    [randomUUID(),key,userId,adminId,now,now+days*dayMs,scope||"",userId,now]);
  return rows.length===1;
}
export async function revokeMembership(scope:string|undefined,userId:string,adminId:string,id:string) {
  await ensureGrants();
  const now=Date.now();
  const rows=await query(`UPDATE manual_memberships SET closed_ms=?,revoked_by=?
    WHERE id=? AND scope=? AND user_id=? AND closed_ms IS NULL AND expires_at>? RETURNING id`,
    [now,adminId,id,grantScope(scope),userId,now]);
  return rows.length===1;
}
const liveMembers=`SELECT user_id,order_id,state,expires_at,NULL AS grant_id FROM subscriptions
    WHERE scope=? AND expires_at>? AND state IN ('active','canceling','past_due')
    UNION ALL SELECT user_id,NULL,'manual',expires_at,id FROM manual_memberships
    WHERE scope=? AND expires_at>? AND closed_ms IS NULL`;
function memberArgs(scope:string|undefined,now:number) {
  return [scope||"",now,grantScope(scope),now];
}
export async function playerMemberships(scope:string|undefined,ids:string[]) {
  if(!ids.length) return new Map<string,string>();
  await ensureGrants();
  const rows=await query<{user_id:string;state:string}>(`SELECT user_id,state FROM (${liveMembers}) m
    WHERE user_id IN (${ids.map(()=>"?").join(",")}) ORDER BY expires_at`,[...memberArgs(scope,Date.now()),...ids]);
  return new Map(rows.map(r=>[r.user_id,r.state]));
}
export async function adminMemberCount(scope?: string, now = Date.now()) {
  await ensureGrants();
  const counts=await query<{total:string}>(`SELECT COUNT(DISTINCT user_id) AS total FROM (${liveMembers}) m`,memberArgs(scope,now));
  return Number(counts[0]?.total ?? 0);
}
export const adminSizes = [5, 10, 20, 30, 50] as const;
export type AdminSize = (typeof adminSizes)[number];
export function adminSize(raw:unknown):AdminSize {
 return adminSizes.find(value=>String(value)===raw)??5;
}

export async function adminMembers(scope?: string, requestedPage = 1, size:AdminSize=50) {
  const now = Date.now();
  const count = await adminMemberCount(scope, now);
  const pages = Math.max(1, Math.ceil(count / size));
  const page = Math.max(1, Math.min(Math.floor(requestedPage || 1), pages));
  const members = await query<{
        user_id: string;
        order_id: string|null;
        manual_id: string|null;
        manual_end: string|null;
        state: string;
        expires_at: string;
      }>(
        `
      SELECT * FROM (SELECT m.*, ROW_NUMBER() OVER (PARTITION BY user_id
        ORDER BY CASE WHEN grant_id IS NULL THEN 0 ELSE 1 END,expires_at DESC,order_id DESC) AS rn,
        MAX(grant_id) OVER (PARTITION BY user_id) AS manual_id,
        MAX(CASE WHEN grant_id IS NOT NULL THEN expires_at END) OVER (PARTITION BY user_id) AS manual_end
        FROM (${liveMembers}) m) ranked WHERE rn=1
      ORDER BY expires_at DESC,user_id LIMIT ? OFFSET ?`,
        [...memberArgs(scope,now), size, (page - 1) * size],
      );
  return { members, count, page, pages };
}
export async function adminUsage() {
  const since = Math.floor(Date.now() / dayMs) - 29;
  return query<{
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
  );
}
// UTC budget shared across all models and instances. Admission includes historical
// reported usage and outstanding holds. Missing usage remains reserved until reset.
let budgetReady: Promise<unknown> | undefined;
async function budgetWindow() {
  await (budgetReady ??= Promise.all([query(`CREATE TABLE IF NOT EXISTS ai_holds (
    id TEXT PRIMARY KEY, day INTEGER NOT NULL, tokens BIGINT NOT NULL
  )`),query(`CREATE TABLE IF NOT EXISTS ai_budget_limits (
    id INTEGER PRIMARY KEY CHECK(id=1), daily BIGINT NOT NULL, monthly BIGINT NOT NULL,
    revision INTEGER NOT NULL, updated_ms BIGINT NOT NULL
  )`)]).catch(error=>{budgetReady=undefined;throw error;}));
  const now=new Date();
  const day=Math.floor(now.getTime()/dayMs);
  const month=Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1)/dayMs;
  function limit(value:string|undefined,fallback:number){
    const n=Number(value);
    return Number.isSafeInteger(n) && n>0 ? n : fallback;
  }
  return {day,month,daily:limit(process.env.AI_DAILY_TOKEN_LIMIT,2000000),
    monthly:limit(process.env.AI_MONTHLY_TOKEN_LIMIT,30000000)};
}
const totals=`SELECT COALESCE(SUM(CASE WHEN day=? THEN tokens ELSE 0 END),0) AS today,
  COALESCE(SUM(tokens),0) AS monthly_used FROM (
    SELECT day,total_tokens AS tokens FROM ai_token_usage WHERE day>=?
    UNION ALL SELECT day,tokens FROM ai_holds WHERE day>=?
  ) usage_rows`;
const limitsSql = `SELECT COALESCE(b.daily,CAST(? AS BIGINT)) AS daily,
  COALESCE(b.monthly,CAST(? AS BIGINT)) AS monthly, COALESCE(b.revision,0) AS revision,
  b.updated_ms FROM (SELECT 1 AS id) seed LEFT JOIN ai_budget_limits b ON b.id=seed.id`;

export function warningLevel(used:number,limit:number){
  return [100,95,90,80].find(level=>used*100>=limit*level)??0;
}

export async function updateBudget(daily:number,monthly:number,revision:number){
  if (![daily,monthly,revision].every(Number.isSafeInteger) || daily<1 || monthly<daily ||
      monthly>1000000000 || revision<0) return false;
  await budgetWindow();
  const now=Date.now();
  const changed=revision===0
    ? await query("INSERT INTO ai_budget_limits(id,daily,monthly,revision,updated_ms) VALUES(1,?,?,1,?) ON CONFLICT(id) DO NOTHING RETURNING id",[daily,monthly,now])
    : await query("UPDATE ai_budget_limits SET daily=?, monthly=?, revision=revision+1, updated_ms=? WHERE id=1 AND revision=? RETURNING id",[daily,monthly,now,revision]);
  return changed.length===1;
}

export async function tokenBudget(){
  const w=await budgetWindow();
  const [row]=await query<{today:string;monthly_used:string;daily:string;monthly:string;revision:number;updated_ms:string|null}>(
    "SELECT * FROM ("+totals+") u CROSS JOIN ("+limitsSql+") b",[w.day,w.month,w.month,w.daily,w.monthly]);
  w.daily=Number(row.daily);
  w.monthly=Number(row.monthly);
  const today=Number(row.today), used=Number(row.monthly_used);
  // Keep enough headroom for a typical researched turn before selling access.
  const pauseSales=Math.min(w.daily-today,w.monthly-used)<12000;
  const level=Math.max(warningLevel(today,w.daily),warningLevel(used,w.monthly));
  return {...w,today,used,pauseSales,level,revision:row.revision,updated:Number(row.updated_ms),warning:level>0,
    blocked:today>=w.daily || used>=w.monthly};
}
export async function reserveTokens(tokens:number){
  if(!Number.isSafeInteger(tokens)||tokens<=0)throw Error("Invalid token reservation");
  const w=await budgetWindow();
  const id=randomUUID();
  const sql=`INSERT INTO ai_holds(id,day,tokens)
    SELECT ?,?,? FROM (${totals}) cost CROSS JOIN (${limitsSql}) limits WHERE today<=daily-? AND monthly_used<=monthly-? RETURNING id`;
  const params=[id,w.day,tokens,w.day,w.month,w.month,w.daily,w.monthly,tokens,tokens];
  const pool=billingPool();
  if(!pool) return (await query(sql,params)).length?id:undefined;
  const client=await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(73246125)");
    let i=0;
    const result=await client.query(sql.replaceAll("?",()=>"$"+(++i)),params);
    await client.query("COMMIT");
    return result.rowCount?id:undefined;
  }catch(error){
    await client.query("ROLLBACK");
    throw error;
  }finally{client.release();}
}
export async function releaseTokens(id:string){
  await query("DELETE FROM ai_holds WHERE id=? OR day<?",[id,Math.floor(Date.now()/dayMs)-32]);
}
export const searchHealthKey = (model:string) => model + ':web-lite';
export function pauseSeconds(state:Awaited<ReturnType<typeof chatHealth>>, now=Date.now()) {
  if (!state?.blocked || !blocksProvider(state.reason)) return 0;
  return Math.max(0, Math.ceil((Number(state.last_failure)+1800000-now)/1000));
}
export async function coolingDown(model:string){
  const state=await chatHealth(model);
  return pauseSeconds(state)>0;
}

export type RequestUsage = {
  mainland?: boolean;
  id: string;
  user_id: string;
  kind: TrialKind;
  model: string;
  created_ms: number;
  calls: number;
  site_status: number;
  provider_status: number;
  elapsed_ms: number;
  result: "success" | "failed" | "blocked";
  reason: string;
  input_tokens?: number;
  output_tokens?: number;
  total_tokens?: number;
  cached_tokens?: number;
};

const usageWindow = 30 * 86400000;
let ledgerReady: Promise<void> | undefined;
function ensureLedger() {
  return (ledgerReady ??= (async () => {
    await query(`CREATE TABLE IF NOT EXISTS ai_request_usage (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, model TEXT NOT NULL,
      created_ms BIGINT NOT NULL, calls INTEGER NOT NULL, site_status INTEGER NOT NULL,
      provider_status INTEGER NOT NULL, elapsed_ms INTEGER NOT NULL, result TEXT NOT NULL,
      reason TEXT NOT NULL, input_tokens BIGINT, output_tokens BIGINT, total_tokens BIGINT,
      cached_tokens BIGINT, cost_units BIGINT
    )`);
    await query(
      "CREATE INDEX IF NOT EXISTS ai_request_time ON ai_request_usage(created_ms DESC,id DESC)",
    );
    await ensureQuality();
    await query(`CREATE TABLE IF NOT EXISTS ai_feedback_links (
      receipt TEXT PRIMARY KEY REFERENCES ai_quality(id) ON DELETE CASCADE,
      request_id TEXT NOT NULL UNIQUE REFERENCES ai_request_usage(id) ON DELETE CASCADE
    )`);
    await query(
      "CREATE INDEX IF NOT EXISTS ai_request_account ON ai_request_usage(user_id,created_ms DESC)",
    );
  })().catch((e) => {
    ledgerReady = undefined;
    throw e;
  }));
}

// Tencent TokenHub mainland rates. One unit = RMB 10^-8. Freeze at request time.
// https://cloud.tencent.com/document/product/1823/130055
export function usageCost(r: RequestUsage) {
  if (!r.calls) return 0;
  if (!r.mainland) return undefined;
  const { input_tokens: i, output_tokens: o, cached_tokens: c = 0 } = r;
  if (i === undefined || o === undefined || c > i || r.total_tokens !== i + o)
    return undefined;
  const rates =
    r.model === "hy4-flash"
      ? [50, 200, 2]
      : r.model === "hy4"
        ? r.created_ms < Date.parse("2027-01-01T00:00:00+08:00")
          ? [300, 900, 15]
          : [600, 1800, 30]
        : undefined;
  if (rates) return (i - c) * rates[0] + o * rates[1] + c * rates[2];
}

export async function saveRequestUsage(r: RequestUsage) {
  await ensureLedger();
  await query(
    `INSERT INTO ai_request_usage
    (id,user_id,kind,model,created_ms,calls,site_status,provider_status,elapsed_ms,result,reason,
     input_tokens,output_tokens,total_tokens,cached_tokens,cost_units)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,NULLIF(?, -1),NULLIF(?, -1),NULLIF(?, -1),NULLIF(?, -1),NULLIF(CAST(? AS BIGINT), -1))
    ON CONFLICT(id) DO NOTHING`,
    [
      r.id,
      r.user_id,
      r.kind,
      r.model,
      r.created_ms,
      r.calls,
      r.site_status,
      r.provider_status,
      r.elapsed_ms,
      r.result,
      r.reason,
      r.input_tokens ?? -1,
      r.output_tokens ?? -1,
      r.total_tokens ?? -1,
      r.cached_tokens ?? -1,
      usageCost(r) ?? -1,
    ],
  );
  await query("DELETE FROM ai_request_usage WHERE created_ms < ?", [
    Date.now() - usageWindow,
  ]);
}

type UsageRow = { rating: number|null } & Omit<
  RequestUsage,
  "input_tokens" | "output_tokens" | "total_tokens" | "cached_tokens"
> &
  Record<
    | "input_tokens"
    | "output_tokens"
    | "total_tokens"
    | "cached_tokens"
    | "cost_units",
    number | string | null
  >;
export async function requestLedger(
  filters: {
    user?: string;
    model?: string;
    result?: string;
    day?: string;
    page?: number;
    size?: AdminSize;
  } = {},
) {
  await ensureLedger();
  const cutoff = Date.now() - usageWindow;
  const where = ["created_ms >= ?"];
  const values: Parameter[] = [cutoff];
  for (const [field, value] of [
    ["user_id", filters.user],
    ["model", filters.model],
    ["result", filters.result],
  ] as const) {
    if (value) {
      where.push(field + " = ?");
      values.push(value);
    }
  }
  if (filters.day && /^\d{4}-\d\d-\d\d$/.test(filters.day)) {
    const start = Date.parse(filters.day + "T00:00:00+08:00");
    if (Number.isFinite(start)) {
      where.push("created_ms >= ? AND created_ms < ?");
      values.push(start, start + 86400000);
    }
  }
  const from = " FROM ai_request_usage WHERE " + where.join(" AND ");
  const [stats] = await query<Record<string, string | number | null>>(
    "SELECT COUNT(*) AS requests" + from,
    values,
  );
  const size=filters.size??30;
  const pages = Math.max(1, Math.ceil(Number(stats.requests) / size));
  const page = Math.min(pages, Math.max(1, Math.floor(filters.page || 1)));
  const rows = await query<UsageRow>(
    `SELECT *, (SELECT q.helpful FROM ai_feedback_links f JOIN ai_quality q ON q.id=f.receipt
      WHERE f.request_id=ai_request_usage.id) AS rating` + from + " ORDER BY created_ms DESC,id DESC LIMIT ? OFFSET ?",
    [...values, size, (page - 1) * size],
  );
  const models = await query<{ model: string }>(
    "SELECT DISTINCT model FROM ai_request_usage WHERE created_ms >= ? ORDER BY model",
    [cutoff],
  );
  return { rows, stats, models, page, pages };
}

// Independent view of the anonymous quality archive. Never join to account data.
export async function anonymousTurns(requestedPage=1,size:AdminSize=50){
  await Promise.all([ensureQuality(),ensureMetrics(),ensureDetail()]);
  const since=Math.floor(Date.now()/dayMs)-29;
  const [summary]=await query<{n:number|string}>("SELECT COUNT(*) AS n FROM ai_quality WHERE day>=?",[since]);
  const count=Number(summary.n);
  const pages=Math.max(1,Math.ceil(count/size));
  const page=Math.min(pages,Math.max(1,Math.floor(requestedPage||1)));
  const rows=await query<{day:number;completed:number;helpful:number;elapsed:number;tokens:number|string;model_calls:number|null;fallback:string|null;cited:number;returned:number}>(
    `SELECT q.day,q.completed,q.helpful,q.elapsed,q.search_tokens+q.answer_tokens AS tokens,
    m.model_calls,w.fallback,q.cited,q.returned FROM ai_quality q
    LEFT JOIN ai_turn_metrics m ON m.id=q.id LEFT JOIN ai_web_quality w ON w.id=q.id
    WHERE q.day>=? ORDER BY q.day DESC,q.id DESC LIMIT ? OFFSET ?`,
    [since,size,(page-1)*size]);
  return {rows,count,page,pages};
}

// Match the per-request price frozen at dispatch, including cached input discounts.
export async function budgetReport(){
  const b=await tokenBudget();
  await ensureLedger();
  const rows=await query<{period:string;cost:string;priced:string}>(
    `SELECT CASE WHEN created_ms>=? THEN 'today' ELSE 'prior' END AS period,
      SUM(cost_units) AS cost, SUM(total_tokens) AS priced
     FROM ai_request_usage WHERE created_ms>=? AND created_ms<? AND calls>0 AND cost_units IS NOT NULL
     GROUP BY 1`,[b.day*dayMs,b.month*dayMs,(b.day+1)*dayMs]);
  const holds=await query<{today:string;monthly:string}>(
    "SELECT SUM(CASE WHEN day=? THEN tokens ELSE 0 END) AS today, SUM(tokens) AS monthly FROM ai_holds WHERE day>=?",[b.day,b.month]);
  function period(month:boolean){
    const used=month?b.used:b.today;
    const limit=month?b.monthly:b.daily;
    const sample=rows.filter(r=>month||r.period==="today");
    const priced=sample.reduce((n,r)=>n+Number(r.priced),0);
    const cost=sample.reduce((n,r)=>n+Number(r.cost),0)/1e8;
    return {used,limit,remaining:Math.max(0,limit-used),level:warningLevel(used,limit),
      held:Number(month?holds[0].monthly:holds[0].today),priced,cost,
      forecast:priced?cost*limit/priced:null};
  }
  return {...b,periods:[period(false),period(true)]};
}
