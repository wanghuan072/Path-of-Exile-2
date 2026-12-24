import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { existsSync } from "node:fs";

delete process.env.DATABASE_URL;
delete process.env.VERCEL;
delete process.env.VERCEL_ENV;
delete process.env.WAFFO_REVIEW_EMAIL;
Object.assign(process.env, {
  BILLING_DB_PATH: ":memory:",
  NODE_ENV: "development",
  WAFFO_MODE: "test",
  WAFFO_MERCHANT_ID: "demo",
  WAFFO_STORE_ID: "demo",
  WAFFO_MONTHLY_PRODUCT_ID: "demo",
  WAFFO_PRIVATE_KEY: "demo",
  WAFFO_CURRENCY: "USD",
});
globalThis.fetch = async () => {
  throw Error("Unexpected network request");
};
const users = {
  admin: { id: "admin", role: "superadmin" },
  alice: { id: "alice", role: "player", email: "alice@example.invalid" },
  bob: { id: "bob", role: "player", email: "bob@example.invalid" },
};
globalThis.authFixture = {
  api: {
    getSession: async ({ headers }) => ({ user: users[headers.get("actor")] }),
  },
  $context: { internalAdapter: { findUserById: async (id) => users[id] } },
};
registerHooks({
  resolve(s, ctx, next) {
    if (s.endsWith("/auth/server"))
      return {
        shortCircuit: true,
        url:
          "data:text/javascript," +
          encodeURIComponent(
            'export const getAuth=()=>globalThis.authFixture; export const getAuthBaseURL=()=>"http://localhost:3000"',
          ),
      };
    if (
      s.startsWith(".") &&
      ctx.parentURL?.includes("/app/") &&
      existsSync(new URL(s + ".ts", ctx.parentURL))
    )
      s += ".ts";
    return next(s, ctx);
  },
});
const { POST } = await import("../app/api/admin/membership/route.ts");
const { billingConfig, subscriptionFor } =
  await import("../app/billing/waffo.ts");
const {
  adminMembers,
  adminMemberCount,
  playerMemberships,
  manualAccess,
  recordSubscription,
  subscriptionOrderIds,
} = await import("../app/billing/store.ts");
const { scope } = billingConfig();
async function call(body, actor = "admin", origin = "http://localhost:3000") {
  const response = await POST(
    new Request("http://localhost:3000/api/admin/membership", {
      method: "POST",
      headers: {
        origin,
        actor,
        cookie: "better-auth.session_token=test",
        "sec-fetch-site": "same-origin",
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    }),
  );
  return response.status;
}
const grant = { action: "grant", userId: "alice", days: 30 };
assert.equal(await call(grant, "bob"), 403);
assert.equal(await call(grant, "unknown"), 403);
assert.equal(await call(grant, "admin", "https://other.invalid"), 403);
assert.equal(await call({ ...grant, userId: "unknown" }), 404);
assert.equal(await call({ ...grant, userId: "admin" }), 400);
for (const days of [0, 1.5, 366, "30"])
  assert.equal(await call({ ...grant, days }), 400);
assert.deepEqual(
  (await Promise.all([call(grant), call(grant)])).sort(),
  [204, 409],
);
const access = await subscriptionFor("alice");
assert.equal(access.state, "manual");
assert.equal(await manualAccess(scope, "alice", access.expiresAt), undefined);
assert.equal(await manualAccess("different", "alice"), undefined);
assert.equal(await subscriptionFor("bob"), undefined);
assert.deepEqual(await subscriptionOrderIds(scope, "alice"), []);
assert.equal(
  (await playerMemberships(scope, ["alice", "bob"])).get("alice"),
  "manual",
);
const { members } = await adminMembers(scope);
assert.equal(members.length, 1);
const revoke = {
  action: "revoke",
  userId: "alice",
  grantId: members[0].manual_id,
};
assert.equal(await call({ ...revoke, userId: "bob" }), 409);
assert.equal(await call(revoke), 204);
assert.equal(await subscriptionFor("alice"), undefined);
assert.equal(await call(grant), 204);
assert.equal(await call(revoke), 409);
await recordSubscription({
  scope,
  userId: "alice",
  orderId: "fixture",
  state: "active",
  expiresAt: Date.now() + 86400000,
  updatedAt: Date.now(),
});
assert.equal(await adminMemberCount(scope), 1);
const [overlap] = (await adminMembers(scope)).members;
assert.equal(overlap.order_id, "fixture");
assert.equal(await call({ ...revoke, grantId: overlap.manual_id }), 204);
assert.equal((await subscriptionFor("alice")).state, "active");
assert.equal(await call(grant), 409);
console.log(
  "PASS manual membership permissions, duplicate requests, isolation, expiry, revocation and paid overlap",
);
