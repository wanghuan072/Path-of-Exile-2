import assert from "node:assert/strict";
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, next) {
    const modules = [
      "../auth/server",
      "../auth/registration-captcha",
      "./registration-captcha",
      "./store",
      "../postgres",
      "../ai-usage",
      "./billing/store",
      "./plan",
    ];
    return next(
      context.parentURL?.includes("/app/") && modules.includes(specifier)
        ? specifier + ".ts"
        : specifier,
      context,
    );
  },
});

process.env.BILLING_DB_PATH = ":memory:";
process.env.BETTER_AUTH_SECRET = "Local billing test secret only";
delete process.env.DATABASE_URL;
delete process.env.VERCEL;
const {
  recordChatOutcome,
  chatHealth,
  canSellAI,
  modelTokens,
  activeSubscription,
  checkoutAttempt,
  dailyLimit,
  reserveTrial,
  releaseFailedCheckout,
} = await import("../app/billing/store.ts");
const { applyWaffoEvent, checkoutProof, reconcileLatestCheckout, verifyWaffo } =
  await import("../app/billing/waffo.ts");

const now = Date.parse("2026-12-17T23:59:00Z");
const configAI = { chatModel: "hy4", chatEnabled: true };
const sale = () => canSellAI(configAI, "prod");
assert.equal(await sale(), false);
assert.equal(await canSellAI(configAI, "test"), true);
assert.equal(await modelTokens("hy4"), 0);
await recordChatOutcome("hy4", undefined, now);
assert(await sale());
for (const issue of ["auth", "quota"]) {
  await recordChatOutcome("hy4", issue, now);
  assert.equal(await sale(), false);
  await recordChatOutcome("hy4", undefined, now + 1, now - 1000);
  assert.equal(await sale(), false);
  await recordChatOutcome("hy4", "rate", now + 1);
  assert.equal((await chatHealth("hy4")).reason, issue);
  await recordChatOutcome("hy4", undefined, now + 2);
  assert(await sale());
}
await recordChatOutcome("hy4", "timeout", now + 100);
await recordChatOutcome("hy4", "rate", now + 400000);
await recordChatOutcome("hy4", "generation", now + 401000);
assert(await sale());
await recordChatOutcome("hy4", "timeout", now + 402000);
assert(await sale());
assert.equal((await chatHealth("hy4")).failures,3);
await recordChatOutcome("hy4", undefined, now + 404000);
assert(await sale());
assert.equal(
  await canSellAI({ ...configAI, chatEnabled: false }, "prod"),
  false,
);
for (let i = 0; i < dailyLimit - 1; i++) {
  assert((await reserveTrial("browser-a", "chat", now)).accepted);
}
const rejectedRequest = await reserveTrial("browser-a", "chat", now);
assert(rejectedRequest.accepted);
assert.equal((await reserveTrial("browser-a", "chat", now)).accepted, false);
await rejectedRequest.release();
assert((await reserveTrial("browser-a", "chat", now)).accepted);
assert.equal((await reserveTrial("browser-a", "chat", now)).accepted, false);
assert((await reserveTrial("browser-b", "chat", now)).accepted);
assert((await reserveTrial("browser-a", "vision", now)).accepted);
assert((await reserveTrial("browser-a", "related", now)).accepted);
assert.equal(
  (await reserveTrial("browser-a", "chat", now)).resetsAt,
  "2026-12-18T00:00:00.000Z",
);
assert((await reserveTrial("browser-a", "chat", now + 60_000)).accepted);

const config = {
  scope: "test:merchant:store:product",
  environment: "test",
  storeId: "store",
  productId: "product",
  currency: "USD",
};
const userId = "user-123";
const attempt = await checkoutAttempt(config.scope, userId, now);
assert.equal(
  (await checkoutAttempt(config.scope, userId, now + 1000)).id,
  attempt.id,
);
assert.notEqual(
  (await checkoutAttempt(config.scope, userId, now + 1_861_000)).id,
  attempt.id,
);
const retryable = await checkoutAttempt(config.scope, "retry-user", now);
await releaseFailedCheckout(config.scope, "retry-user", retryable.id);
const retry = await checkoutAttempt(config.scope, "retry-user", now);
assert.notEqual(retry.id, retryable.id);
await releaseFailedCheckout(config.scope, "retry-user", retryable.id);
assert.equal(
  (await checkoutAttempt(config.scope, "retry-user", now)).id,
  retry.id,
);

const activated = {
  eventType: "subscription.activated",
  mode: "test",
  storeId: "store",
  timestamp: "2026-12-17T00:00:00Z",
  data: {
    orderId: "order-1",
    billingPeriod: "monthly",
    currency: "USD",
    merchantProvidedBuyerIdentity: userId,
    orderMetadata: { exileProof: checkoutProof(config, userId) },
    currentPeriodEnd: "2027-01-17T00:00:00Z",
  },
};
assert.throws(() => verifyWaffo(config, JSON.stringify(activated), "invalid"));
await applyWaffoEvent(config, { ...activated, storeId: "different-store" });
await applyWaffoEvent(config, { ...activated, mode: "prod" });
await applyWaffoEvent(config, {
  ...activated,
  data: { ...activated.data, merchantProvidedBuyerIdentity: "wrong-user" },
});
assert(!(await activeSubscription(config.scope, userId, now)));
await applyWaffoEvent(config, activated);
assert.equal(
  (await activeSubscription(config.scope, userId, now))?.state,
  "active",
);
assert(!(await activeSubscription("prod:merchant:store:product", userId, now)));
assert(
  !(await activeSubscription(config.scope, userId, Date.parse("2027-01-17"))),
);

const renewed = {
  ...activated,
  eventType: "subscription.renewed",
  timestamp: "2027-01-17T00:00:00Z",
  data: { ...activated.data, currentPeriodEnd: "2027-02-17T00:00:00Z" },
};
const paidRenewal = async () => ({
  status: "active",
  currentPeriodStart: "2027-01-17",
  currentPeriodEnd: "2027-02-17",
});
await applyWaffoEvent(config, renewed, paidRenewal);
await applyWaffoEvent(config, activated);
assert.equal(
  (await activeSubscription(config.scope, userId, now))?.expiresAt,
  Date.parse("2027-02-17"),
);
const pastDueRenewal = async () => ({
  status: "past_due",
  currentPeriodStart: "2027-02-17",
  currentPeriodEnd: "2027-03-17",
});
const failedRenewal = { ...renewed, timestamp: "2027-01-17T01:00:00Z" };
await applyWaffoEvent(
  config,
  { ...failedRenewal, eventType: "subscription.past_due" },
  pastDueRenewal,
);
await applyWaffoEvent(
  config,
  { ...failedRenewal, timestamp: "2027-01-17T02:00:00Z" },
  pastDueRenewal,
);
assert.equal(
  (await activeSubscription(config.scope, userId, now))?.state,
  "past_due",
);
assert.equal(
  (await activeSubscription(config.scope, userId, now))?.expiresAt,
  Date.parse("2027-02-17"),
);
assert(
  !(await activeSubscription(config.scope, userId, Date.parse("2027-02-17"))),
);
const canceling = {
  ...renewed,
  eventType: "subscription.canceling",
  timestamp: "2027-01-17T08:00:00Z",
};
await applyWaffoEvent(config, canceling);
assert.equal(
  (
    await activeSubscription(
      config.scope,
      userId,
      Date.parse(canceling.timestamp),
    )
  )?.state,
  "canceling",
);
await applyWaffoEvent(config, {
  ...canceling,
  eventType: "subscription.canceled",
  timestamp: "2027-02-17T00:00:01Z",
});
await applyWaffoEvent(config, renewed, paidRenewal);
assert(
  !(await activeSubscription(
    config.scope,
    userId,
    Date.parse(canceling.timestamp),
  )),
);

const returningUser = "checkout-return-user";
const reference = (await checkoutAttempt(config.scope, returningUser)).id;
const confirmed = {
  id: "confirmed-order",
  storeId: config.storeId,
  status: "active",
  currency: "USD",
  testMode: true,
  isInTrial: false,
  willRenew: true,
  billingPeriod: "monthly",
  currentPeriodNumber: 1,
  updatedAt: new Date().toISOString(),
  currentPeriodEnd: new Date(Date.now() + 60_000).toISOString(),
  merchantProvidedBuyerIdentity: returningUser,
  orderMerchantExternalId: reference,
  subscriptionProduct: { id: config.productId },
  payments: [{ status: "succeeded", periodNumber: 1 }],
};
const provider = (order, status = "succeeded") => ({
  graphql: {
    async query({ variables }) {
      assert.equal(variables.ref, reference);
      return { data: { payments: [{ status, subscriptionOrder: order }] } };
    },
  },
});
assert.equal(
  await reconcileLatestCheckout(
    config,
    returningUser,
    provider({ ...confirmed, merchantProvidedBuyerIdentity: "another-user" }),
  ),
  "mismatch",
);
for (const order of [
  { ...confirmed, merchantProvidedBuyerIdentity: "another-user" },
  { ...confirmed, testMode: false },
  { ...confirmed, orderMerchantExternalId: "unrelated-checkout" },
  { ...confirmed, payments: [{ status: "succeeded", periodNumber: 0 }] },
]) {
  await reconcileLatestCheckout(config, returningUser, provider(order));
  assert(!(await activeSubscription(config.scope, returningUser)));
}
assert.equal(
  await reconcileLatestCheckout(
    config,
    returningUser,
    provider(confirmed, "failed"),
  ),
  "failed",
);
assert(!(await activeSubscription(config.scope, returningUser)));
assert.equal(
  await reconcileLatestCheckout(config, returningUser, provider(confirmed)),
  "paid",
);
assert.equal(
  (await activeSubscription(config.scope, returningUser))?.state,
  "active",
);
console.log(
  "PASS: trial limits, checkout idempotency, authenticated payment recovery, webhook rejection and subscription lifecycle",
);

const {reserveTokens,releaseTokens,tokenBudget,coolingDown,saveTokenUsage}=await import("../app/billing/store.ts");
const {withUsageAccount,admitModel,recordModelTokens}=await import("../app/ai-usage.ts");
const baseline=await tokenBudget();
process.env.AI_DAILY_TOKEN_LIMIT=String(baseline.today+100);
process.env.AI_MONTHLY_TOKEN_LIMIT=String(baseline.used+120);
const holds=await Promise.all(Array.from({length:10},()=>reserveTokens(25)));
assert.equal(holds.filter(Boolean).length,4);
assert.equal((await tokenBudget()).blocked,true);
assert.equal(await sale(),false);
for(const id of holds.filter(Boolean))await releaseTokens(id);
assert.equal((await tokenBudget()).today,baseline.today);
assert.equal(await sale(),false); // under 12k even after releasing concurrent holds
await saveTokenUsage("offline","hy4","chat",75,10,85);
assert.equal((await tokenBudget()).warning,true);
assert.equal(await reserveTokens(16),undefined);
process.env.AI_DAILY_TOKEN_LIMIT="500000";
assert.equal(await reserveTokens(36),undefined);
delete process.env.AI_MONTHLY_TOKEN_LIMIT;
await withUsageAccount("offline","chat",async()=>{
  assert.equal(await admitModel({max_tokens:300}),true);
  assert.ok((await tokenBudget()).today>=baseline.today+385);
  await assert.rejects(admitModel({}),/One model request/);
  await recordModelTokens({prompt_tokens:23,completion_tokens:7,total_tokens:30},"hy4");
});
assert.equal((await tokenBudget()).today,baseline.today+115);
for (const issue of ["generation","generation","generation","generation","rate","timeout"]) {
  await recordChatOutcome("hy4",issue);
  assert.equal(await coolingDown("hy4"),false);
}
for (const issue of ["quota","package","auth","arrears","billing"]) {
  await recordChatOutcome("hy4",issue);
  assert.equal(await coolingDown("hy4"),true);
  await recordChatOutcome("hy4","generation");
  assert.equal((await chatHealth("hy4")).reason,issue);
  assert.equal(await coolingDown("hy4"),true);
  await recordChatOutcome("hy4",undefined,Date.now()+1,Date.now()+1);
}
await recordChatOutcome("hy4","quota",Date.now());
assert.equal(await coolingDown("hy4"),true);
assert.equal(await sale(),false);
await recordChatOutcome("hy4",undefined,Date.now()+1,Date.now()+1);
assert.equal(await coolingDown("hy4"),false);
assert.equal(await sale(),true);
console.log("PASS: concurrent budget admission, monthly limit, warning, one-call guard, settlement and checkout recovery");

{
  const {beginQuality,finishRequestUsage}=await import("../app/ai-usage.ts");
  const {saveQuality,voteHelpful}=await import("../app/billing/store.ts");
  const { trackRequestUsage, countModelCall, recordModelRequest } =
    await import("../app/ai-usage.ts");
  const { requestLedger, usageCost, saveRequestUsage } =
    await import("../app/billing/store.ts");
  await Promise.all(
    ["qa", "qb"].map((id) =>
      trackRequestUsage(id, "vision", "hy4-flash", async () => {
        if (id === "qb") return new Response(null, { status: 429 });
        countModelCall("https://tokenhub.tencentmaas.com/v1/chat/completions");
        recordModelRequest(200, Date.now());
        await recordModelTokens(
          {
            prompt_tokens: 20760,
            completion_tokens: 338,
            total_tokens: 21098,
            prompt_tokens_details: { cached_tokens: 8640 },
          },
          "hy4-flash",
        );
        return Response.json({ ok: true });
      }),
    ),
  );
  const {
    rows: [row],
    stats,
  } = await requestLedger({
    user: "qa",
    model: "hy4-flash",
    result: "success",
  });
  assert.equal(stats.requests, 1);
  assert.equal(row.total_tokens, 21098);
  assert.equal(row.cost_units, 690880);
  assert.equal(row.cached_tokens, 8640);
  await trackRequestUsage("photo-user","vision","hy4-flash",async()=>{
    const quality=beginQuality();
    quality.completed=true;
    await finishRequestUsage(200);
    await saveQuality(quality);
    assert.equal(await voteHelpful(quality.id,1,"other-user"),false);
    assert.equal(await voteHelpful(quality.id,1,"photo-user"),true);
    assert.equal((await requestLedger({user:"photo-user"})).rows[0].rating,1);
    return Response.json({});
  });
  const blocked = (await requestLedger({ result: "blocked" })).rows[0];
  assert.equal(blocked.user_id, "qb");
  assert.equal(blocked.cost_units, 0);
  assert.equal(blocked.calls, 0);
  assert.equal(
    usageCost({
      ...row,
      mainland: true,
      model: "hy4",
      created_ms: Date.parse("2026-12-31T16:00Z"),
    }),
    2 *
      usageCost({
        ...row,
        mainland: true,
        model: "hy4",
        created_ms: Date.parse("2026-12-31T15:59Z"),
      }),
  );
  assert.equal(
    usageCost({ ...row, mainland: true, model: "unknown" }),
    undefined,
  );
  const fixture = { ...row, mainland: true, user_id: "pages" };
  for (let i = 0; i < 31; i++)
    await saveRequestUsage({ ...fixture, id: "r" + i });
  await saveRequestUsage({ ...fixture, id: "r0" });
  await saveRequestUsage({
    ...fixture,
    id: "old",
    created_ms: Date.now() - 31 * 86400000,
  });
  const second = await requestLedger({
    user: "pages",
    page: 2,
    day: new Date(row.created_ms + 28800000).toISOString().slice(0, 10),
  });
  assert.equal(second.rows.length, 1);
  assert.equal(second.stats.requests, 31);
  console.log(
    "PASS: request accounts, cached pricing, status, retention, UTC+8 filters and pagination",
  );
}

{
  const {updateBudget,budgetReport,warningLevel}=await import("../app/billing/store.ts");
  delete process.env.AI_DAILY_TOKEN_LIMIT;
  delete process.env.AI_MONTHLY_TOKEN_LIMIT;
  const b=await budgetReport();
  assert.deepEqual([b.daily,b.monthly,b.revision],[2000000,30000000,0]);
  assert.deepEqual([79,80,89,90,94,95,100,101].map(n=>warningLevel(n,100)),[0,80,80,90,90,95,100,100]);
  for(const pair of [[0,1],[2,1],[1.1,5],[1,1000000001]])assert.equal(await updateBudget(...pair,0),false);
  const cap=b.used+100;
  assert.equal(await updateBudget(b.today+100,cap,0),true);
  assert.equal(await updateBudget(1,1,0),false);
  assert.equal(await reserveTokens(101),undefined);
  const hold=await reserveTokens(100);
  assert.ok(hold);
  const full=await budgetReport();
  assert.ok(full.blocked);
  assert.equal(full.periods[0].remaining,0);
  assert.equal(full.periods[0].held,b.periods[0].held+100);
  assert.equal(full.periods[0].cost,b.periods[0].cost);
  assert.equal(await updateBudget(2000000,30000000,1),true);
  assert.equal(await updateBudget(1,1,1),false);
  await releaseTokens(hold);
  const after=await budgetReport();
  assert.equal(after.today,b.today);
  assert.equal(after.used,b.used);
  assert.equal(after.revision,2);
  assert.ok(after.periods[1].cost>0);
  assert.ok(after.periods[1].forecast>0);
  console.log("PASS: editable daily and monthly budgets, stale writes, thresholds, holds and cost estimates");
}
