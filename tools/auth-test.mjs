import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { registerHooks } from "node:module";
import { getMigrations } from "better-auth/db/migration";
import sharp from "sharp";

registerHooks({
  resolve(specifier, context, next) {
    const appImport = context.parentURL?.includes("/app/");
    const extensionless = [
      "./registration-captcha",
      "./store",
      "../postgres",
      "../ai-usage",
      "../ai-config",
      "./billing/store",
      "./waffo",
      "./plan",
      "../auth/server",
      "../auth/registration-captcha",
    ].includes(specifier);
    return next(
      appImport && extensionless ? `${specifier}.ts` : specifier,
      context,
    );
  },
});
const base = "http://localhost:3000";
const secret = randomBytes(32).toString("base64url");
Object.assign(process.env, {
  BETTER_AUTH_SECRET: secret,
  BETTER_AUTH_URL: base,
  AUTH_DB_PATH: ":memory:",
  BILLING_DB_PATH: ":memory:",
  GOOGLE_CLIENT_ID: "local-test.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "local-test",
  RESEND_API_KEY: "",
  AUTH_EMAIL_FROM: "",
});
delete process.env.DATABASE_URL;
delete process.env.VERCEL;
const { getAuth } = await import("../app/auth/server.ts");
const { withAgentAccess } = await import("../app/billing/trial.ts");
const { dailyLimit, recordSubscription } = await import("../app/billing/store.ts");
const { billingConfig } = await import("../app/billing/waffo.ts");
const auth = getAuth();
await (await getMigrations(auth.options)).runMigrations();
const { internalAdapter } = await auth.$context;
globalThis.fetch = async () => {
  throw Error("Account tests must not send emails or call external services.");
};

function request(path, data, cookie, captcha, clientIp) {
  return auth.handler(
    new Request(`${base}/api/auth/${path}`, {
      method: data ? "POST" : "GET",
      headers: {
        origin: base,
        ...(data && { "Content-Type": "application/json" }),
        ...(cookie && { cookie }),
        ...(captcha && { "X-Exile-Captcha": captcha }),
        ...(clientIp && { "X-Forwarded-For": clientIp }),
      },
      body: data && JSON.stringify(data),
    }),
  );
}
async function prepareCode(answer) {
  const image = await request("registration-captcha");
  assert.equal(image.status, 200);
  assert.equal(image.headers.get("content-type"), "image/png");
  const { data, info } = await sharp(Buffer.from(await image.arrayBuffer()))
    .removeAlpha().greyscale().raw().toBuffer({ resolveWithObject: true });
  assert.equal(info.width, 200);
  assert.equal(info.height, 62);
  for (let i = 0; i < 6; i++) {
    let ink = 0;
    for (let y = 0; y < info.height; y++)
      for (let x = 10 + i * 30; x < 40 + i * 30; x++)
        if (data[y * info.width + x] < 100) ink++;
    assert(ink > 65, "Each captcha character must contain visible dark strokes.");
  }
  assert.match(image.headers.get("cache-control"), /no-store/);
  const setCookie = image.headers.get("set-cookie");
  assert.match(setCookie, /HttpOnly/);
  const id = setCookie.match(/exile_registration_captcha=([a-f0-9-]{36})/)[1];
  const identifier = `registration-captcha:${id}`;
  assert(await internalAdapter.findVerificationValue(identifier));
  // Use a known solution for the HTTP flow without exposing generated image answers.
  await internalAdapter.deleteVerificationByIdentifier(identifier);
  await internalAdapter.createVerificationValue({
    identifier,
    value: createHmac("sha256", secret).update(`${id}:${answer}`).digest("hex"),
    expiresAt: new Date(Date.now() + 10000),
  });
  return `exile_registration_captcha=${id}`;
}

const cookiesFrom = (response) =>
  response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
let agentCalls = 0;
function ask(cookie) {
  const headers = cookie ? { Cookie: cookie } : {};
  return withAgentAccess(
    new Request(base + "/api/chat", { headers }),
    "chat",
    () => {
      agentCalls++;
      return Response.json({ ok: true });
    },
  );
}
const guest = await ask("exile_trial=legacy");
assert.equal(guest.status, 401);
assert.equal((await guest.json()).code, "LOGIN_REQUIRED");
assert.equal(agentCalls, 0);

const payload = {
  name: "ExilePlayer",
  username: "ExilePlayer",
  email: "recovery@example.test",
  password: "Local test password 123!",
};
const code = "QF47ME";
assert.equal((await request("sign-up/email", payload)).status, 400);
const wrong = await prepareCode(code);
assert.equal(
  (await request("sign-up/email", payload, wrong, "QQQQQQ")).status,
  400,
);
assert.equal(
  await internalAdapter.findVerificationValue(
    `registration-captcha:${wrong.split("=")[1]}`,
  ),
  null,
);
// The wrong attempt consumed the challenge. Request a fresh challenge to register.
const valid = await prepareCode(code);
const signup = await request("sign-up/email", payload, valid, code);
assert.equal(signup.status, 200, await signup.text());
const sessionCookies = cookiesFrom(signup);
const session = await (
  await request("get-session", undefined, sessionCookies)
).json();
assert.equal(session.user.username, "exileplayer");
assert.equal(session.user.email, payload.email);
assert.equal(session.user.emailVerified, false);
assert.equal((await ask(sessionCookies)).status, 200);
assert.equal((await ask(sessionCookies)).status, 200);
assert.equal((await request("sign-out", {}, sessionCookies)).status, 200);
const signIn = await request("sign-in/username", {
  username: payload.username,
  password: payload.password,
});
assert.equal(signIn.status, 200);
const newSession = cookiesFrom(signIn);
const emailLogin = await request("sign-in/email", {
  email: payload.email,
  password: payload.password,
});
assert.equal(emailLogin.status, 200);
assert.equal((await emailLogin.json()).user.id, session.user.id);
assert.equal(dailyLimit, 10);
for (let i = 2; i < dailyLimit; i++) assert.equal((await ask(newSession)).status, 200);
const exhausted = await ask(newSession);
assert.equal(exhausted.status, 429);
assert.equal((await exhausted.json()).code, "TRIAL_LIMIT");
assert.equal(agentCalls, dailyLimit);
Object.assign(process.env, {
  WAFFO_MODE: "test",
  WAFFO_MERCHANT_ID: "test-merchant",
  WAFFO_PRIVATE_KEY: "unused",
  WAFFO_STORE_ID: "test-store",
  WAFFO_MONTHLY_PRODUCT_ID: "test-monthly",
  WAFFO_CURRENCY: "USD",
});
await recordSubscription({
  scope: billingConfig().scope,
  userId: session.user.id,
  orderId: "test-order",
  state: "active",
  expiresAt: Date.now() + 60_000,
  updatedAt: Date.now(),
});
assert.equal((await ask(newSession)).status, 200);
assert.equal(
  await internalAdapter.findVerificationValue(
    `registration-captcha:${valid.split("=")[1]}`,
  ),
  null,
);

const google = await request("sign-in/social", {
  provider: "google",
  callbackURL: "/",
});
assert.equal(google.status, 200);
const oauth = new URL((await google.json()).url);
assert.equal(oauth.hostname, "accounts.google.com");
assert.equal(
  oauth.searchParams.get("redirect_uri"),
  `${base}/api/auth/callback/google`,
);
assert(oauth.searchParams.get("state"));
assert(oauth.searchParams.get("code_challenge"));
const provider = (await auth.$context).socialProviders.find(
  ({ id }) => id === "google",
);
provider.validateAuthorizationCode = async ({ code, redirectURI }) => {
  assert.equal(redirectURI, `${base}/api/auth/callback/google`);
  if (code === "network-error")
    throw new TypeError("Simulated token endpoint outage");
  assert.equal(code, "test-google-code");
  return { accessToken: "test-google-access-token" };
};
provider.getUserInfo = async () => ({
  user: {
    id: "test-google-user",
    name: "Google test player",
    email: "google@example.test",
    emailVerified: true,
  },
  data: { sub: "test-google-user" },
});

let oauthClient = 0;
async function finishGoogle(callbackURL, errorCallbackURL, callback) {
  const start = await request(
    "sign-in/social",
    { provider: "google", callbackURL, errorCallbackURL },
    undefined,
    undefined,
    `192.0.2.${++oauthClient}`,
  );
  assert.equal(start.status, 200);
  const { url } = await start.json();
  const state = new URL(url).searchParams.get("state");
  return request(
    `callback/google?${new URLSearchParams({ state, ...callback })}`,
    undefined,
    cookiesFrom(start),
  );
}

process.env.WAFFO_REVIEW_EMAIL = "google@example.test";
const {hasReviewAccess} = await import("../app/billing/waffo.ts");
assert.equal(await hasReviewAccess({id:"unknown",email:"google@example.test",emailVerified:false}),false);
for (const returnTo of ["/", "/account#subscription"]) {
  const response = await finishGoogle(returnTo, "/account?plan=monthly", {
    code: "test-google-code",
  });
  assert.equal(response.status, 302);
  assert.equal(
    new URL(response.headers.get("location"), base).href,
    new URL(returnTo, base).href,
  );
  const verifiedSession = await request(
    "get-session",
    undefined,
    cookiesFrom(response),
  );
  const reviewer = (await verifiedSession.json()).user;
  assert.equal(reviewer.email,"google@example.test");
  assert.equal(reviewer.role,"player");
  assert.equal(await hasReviewAccess(reviewer),true);
  for (let i=0;i<dailyLimit+1;i++) assert.equal((await ask(cookiesFrom(response))).status,200);
  delete process.env.WAFFO_REVIEW_EMAIL;
  assert.equal(await hasReviewAccess(reviewer),false);
  process.env.WAFFO_REVIEW_EMAIL = "google@example.test";
}

for (const [callback, expected] of [
  [{ error: "access_denied" }, "access_denied"],
  [{ code: "network-error" }, "invalid_code"],
]) {
  const response = await finishGoogle(
    "/account#subscription",
    "/account?plan=monthly",
    callback,
  );
  const location = new URL(response.headers.get("location"), base);
  assert.equal(location.pathname, "/account");
  assert.deepEqual(location.searchParams.getAll("error"), [expected]);
  assert.equal(location.searchParams.get("plan"), "monthly");
}

const missingState = await request("callback/google?code=unexpected");
assert.deepEqual(
  new URL(missingState.headers.get("location"), base).searchParams.getAll(
    "error",
  ),
  ["state_not_found"],
);
console.log(
  "PASS: credentials, Google callback and session for home and checkout, Google failure recovery, Agent quota and subscriber access",
);
