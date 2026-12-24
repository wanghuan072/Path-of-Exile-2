import { createHmac, timingSafeEqual } from "node:crypto";
import {
  WaffoPancake,
  verifyWebhook,
  type WebhookEvent,
  type WebhookEventData,
} from "@waffo/pancake-ts";
import { getSessionCookie } from "better-auth/cookies";
import { reservedReviewer } from "../auth/registration-captcha";
import { getAuth } from "../auth/server";
import { monthlyPlan } from "./plan";
import {
  activeSubscription,
  manualAccess,
  latestCheckoutId,
  recordSubscription,
  savePayments,
  storedPaymentHistory,
  subscriptionOrderIds,
} from "./store";

export function billingConfig() {
  const mode = process.env.WAFFO_MODE;
  if (
    mode === "test" &&
    (process.env.NODE_ENV === "production" || process.env.VERCEL === "1")
  )
    return;
  if (mode === "prod" && process.env.VERCEL_ENV === "preview") return;
  const merchantId = process.env.WAFFO_MERCHANT_ID?.trim();
  const privateKey = process.env.WAFFO_PRIVATE_KEY;
  const storeId = process.env.WAFFO_STORE_ID?.trim();
  const productId = process.env.WAFFO_MONTHLY_PRODUCT_ID?.trim();
  const currency = process.env.WAFFO_CURRENCY?.trim();
  if (
    (mode !== "test" && mode !== "prod") ||
    !merchantId ||
    !privateKey ||
    !storeId ||
    !productId ||
    !currency
  )
    return;
  const environment: "test" | "prod" = mode;
  return {
    environment,
    merchantId,
    privateKey: privateKey.replace(/\\n/g, "\n"),
    storeId,
    productId,
    currency,
    scope: [environment, merchantId, storeId, productId].join(":"),
  };
}

export type BillingConfig = NonNullable<ReturnType<typeof billingConfig>>;

export async function billingUser(headers: Headers) {
  if (!getSessionCookie(headers)) return undefined;
  return (await getAuth()?.api.getSession({ headers }))?.user;
}

// Complimentary access is independent of paid orders and never confers admin rights.
export async function hasReviewAccess(user: {id:string;email:string;emailVerified:boolean}) {
  if (!reservedReviewer(user.email) || !user.emailVerified) return false;
  const context = await getAuth()?.$context;
  const accounts = await context?.internalAdapter.findAccounts(user.id);
  return Boolean(accounts?.some(account => account.providerId === "google"));
}

export async function subscriptionFor(userId: string) {
  const config = billingConfig();
  const paid = config && await activeSubscription(config.scope, userId);
  return paid ?? manualAccess(config?.scope, userId);
}

export function waffoClient({ merchantId, privateKey }: BillingConfig) {
  return new WaffoPancake({ merchantId, privateKey });
}

const billingOrderFields = `
  id storeId status currency testMode isInTrial willRenew billingPeriod
  currentPeriodNumber updatedAt currentPeriodStart currentPeriodEnd
  merchantProvidedBuyerIdentity orderMerchantExternalId subscriptionProduct { id }
  payments { id status createdAt periodNumber refundStatus
    amount { display currency } refundedAmount { display currency } }
`;

export type BillingPayment = {
  id: string;
  status: string;
  createdAt: string;
  periodNumber: number | null;
  refundStatus: string;
  amount: { display: string; currency: string };
  refundedAmount: { display: string; currency: string };
};

type BillingOrder = {
  id: string;
  storeId: string;
  status: string;
  currency: string;
  testMode: boolean;
  isInTrial: boolean;
  willRenew: boolean;
  billingPeriod: string;
  currentPeriodNumber: number;
  updatedAt: string;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  merchantProvidedBuyerIdentity: string;
  orderMerchantExternalId: string | null;
  subscriptionProduct: { id: string } | null;
  payments: BillingPayment[];
};

function accountOwnsOrder(
  config: BillingConfig,
  userId: string,
  order: BillingOrder,
) {
  return (
    order.storeId === config.storeId &&
    order.testMode === (config.environment === "test") &&
    order.merchantProvidedBuyerIdentity === userId &&
    order.subscriptionProduct?.id === config.productId &&
    order.billingPeriod === "monthly" &&
    order.currency === config.currency
  );
}

export async function reconcileLatestCheckout(
  config: BillingConfig,
  userId: string,
  client?: WaffoPancake,
) {
  const reference = await latestCheckoutId(config.scope, userId);
  if (!reference) return "pending";
  const { data, errors } = await (client ?? waffoClient(config)).graphql.query<{
    payments: { status: string; subscriptionOrder: BillingOrder | null }[];
  }>({
    query: `query ($ref: String!) {
      payments(filter: {orderMerchantExternalId: {eq: $ref}}) {
        status subscriptionOrder { ${billingOrderFields} }
      }
    }`,
    variables: { ref: reference },
  });
  if (errors?.length || !data)
    throw Error("Could not check the Waffo payment.");
  let mismatch = false;
  for (const { status, subscriptionOrder: order } of data.payments) {
    if (
      status !== "succeeded" ||
      !order ||
      order.orderMerchantExternalId !== reference
    )
      continue;
    if (!accountOwnsOrder(config, userId, order)) {
      mismatch = true;
      continue;
    }
    const updatedAt = Date.parse(order.updatedAt);
    const paidCurrentPeriod = order.payments.some(
      (payment) =>
        payment.status === "succeeded" &&
        payment.periodNumber === order.currentPeriodNumber,
    );
    // A return URL only identifies the flow. The signed provider API and local
    // checkout reference establish ownership and the paid billing period.
    const terminal = ["canceled", "expired"].includes(order.status);
    const pastDue = order.status === "past_due";
    const state = terminal
      ? "ended"
      : pastDue
        ? "past_due"
        : order.willRenew
          ? "active"
          : "canceling";
    const expiresAt = terminal
      ? 0
      : Date.parse(
          pastDue && config.environment === "test"
            ? order.currentPeriodStart
            : order.currentPeriodEnd,
        );
    if (
      !order.isInTrial &&
      Number.isFinite(updatedAt) &&
      Number.isFinite(expiresAt) &&
      (terminal ||
        pastDue ||
        (paidCurrentPeriod && ["active", "canceling"].includes(order.status)))
    ) {
      await recordSubscription({
        scope: config.scope,
        orderId: order.id,
        userId,
        state,
        updatedAt,
        expiresAt,
      });
    }
    return "paid";
  }
  if (mismatch) return "mismatch";
  return data.payments.length &&
    data.payments.every(({ status }) => status === "failed")
    ? "failed"
    : "pending";
}

export async function paymentHistory(config: BillingConfig, userId: string) {
  const ids = await subscriptionOrderIds(config.scope, userId);
  if (!ids.length) return [];
  const names = ids.map((_, index) => `order${index}`);
  const { data, errors } = await waffoClient(config).graphql.query<
    Record<string, BillingOrder | null>
  >({
    query: `query (${names.map((name) => `$${name}: String!`).join(", ")}) {
      ${names.map((name) => `${name}: subscriptionOrder(id: $${name}) { ${billingOrderFields} }`).join("\n")}
    }`,
    variables: Object.fromEntries(
      names.map((name, index) => [name, ids[index]]),
    ),
  });
  if (errors?.length || !data) throw Error("Could not load payment history.");
  const payments = Object.values(data)
    .flatMap((order) =>
      order && accountOwnsOrder(config, userId, order)
        ? order.payments.map((payment) => ({ ...payment, orderId: order.id }))
        : [],
    )
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  await savePayments(config.scope, userId, payments);
  return storedPaymentHistory(config.scope, userId);
}

export async function checkMonthlyProduct(
  config: BillingConfig,
  client: WaffoPancake,
) {
  const { data, errors } = await client.graphql.query<{
    subscriptionProducts: Array<{
      id: string;
      billingPeriod: string;
      status: string;
      prices: Array<{ currency: string; priceInfo: { amount: string } }>;
    }>;
  }>({
    query: `query ($storeId: String!) {
      subscriptionProducts(storeId: $storeId) {
        id billingPeriod status prices { currency priceInfo { amount } }
      }
    }`,
    variables: { storeId: config.storeId },
  });
  const product = data?.subscriptionProducts.find(
    (item) => item.id === config.productId,
  );
  const price = product?.prices.find(
    (item) => item.currency === config.currency,
  );
  if (
    errors?.length ||
    product?.status !== "active" ||
    product.billingPeriod !== "monthly" ||
    !price ||
    price.currency !== monthlyPlan.currency ||
    Number(price.priceInfo.amount) !== monthlyPlan.amount
  )
    throw Error("Monthly product is unavailable.");
}

export function checkoutProof(config: BillingConfig, userId: string) {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw Error("Missing auth secret.");
  return createHmac("sha256", secret)
    .update(JSON.stringify(["waffo-subscription", config.scope, userId]))
    .digest("hex");
}

export async function checkoutPaymentsFailed(
  client: WaffoPancake,
  attemptId: string,
) {
  const { data, errors } = await client.graphql.query<{
    payments: Array<{ status: string }>;
  }>({
    query: `query ($ref: String!) {
      payments(filter: { orderMerchantExternalId: { eq: $ref } }) { status }
    }`,
    variables: { ref: attemptId },
  });
  const payments = data?.payments;
  return (
    !errors?.length &&
    !!payments?.length &&
    payments.every(({ status }) => status === "failed")
  );
}

export function verifyWaffo(
  config: BillingConfig,
  raw: string,
  signature: string | null,
) {
  return verifyWebhook<WebhookEventData>(raw, signature, {
    environment: config.environment,
  });
}

const subscriptionStates: Record<string, string> = {
  "subscription.activated": "active",
  "subscription.renewed": "active",
  "subscription.recovered": "active",
  "subscription.uncanceled": "active",
  "subscription.canceling": "canceling",
  "subscription.past_due": "past_due",
  "subscription.canceled": "ended",
};

async function currentSubscriptionOrder(
  config: BillingConfig,
  orderId: string,
) {
  const { data, errors } = await waffoClient(config).graphql.query<{
    subscriptionOrder: {
      status: string;
      currentPeriodStart: string;
      currentPeriodEnd: string;
    } | null;
  }>({
    query: `query ($id: String!) {
      subscriptionOrder(id: $id) { status currentPeriodStart currentPeriodEnd }
    }`,
    variables: { id: orderId },
  });
  if (errors?.length || !data?.subscriptionOrder)
    throw Error("Could not verify the Waffo renewal.");
  return data.subscriptionOrder;
}

export async function applyWaffoEvent(
  config: BillingConfig,
  event: WebhookEvent,
  readOrder = currentSubscriptionOrder,
) {
  if (event.storeId !== config.storeId || event.mode !== config.environment)
    return;
  if (!Object.hasOwn(subscriptionStates, event.eventType)) return;
  const {
    orderId,
    merchantProvidedBuyerIdentity: userId,
    orderMetadata,
    currentPeriodEnd,
    billingPeriod,
    currency,
  } = event.data;
  const proof = orderMetadata?.exileProof;
  if (
    !userId ||
    !proof ||
    !/^[a-f0-9]{64}$/.test(proof) ||
    !timingSafeEqual(
      Buffer.from(proof, "hex"),
      Buffer.from(checkoutProof(config, userId), "hex"),
    )
  )
    return;

  const updatedAt = Date.parse(event.timestamp);
  if (
    billingPeriod !== "monthly" ||
    currency !== config.currency ||
    !orderId ||
    !Number.isFinite(updatedAt)
  )
    throw Error("Invalid subscription event.");
  let state = subscriptionStates[event.eventType];
  let periodEnd = currentPeriodEnd;
  if (
    state !== "ended" &&
    (event.eventType === "subscription.renewed" ||
      state === "past_due" ||
      /^\d{4}-\d{2}-\d{2}$/.test(periodEnd || ""))
  ) {
    const order = await readOrder(config, orderId);
    state =
      order.status === "canceled" || order.status === "expired"
        ? "ended"
        : order.status;
    if (!["active", "canceling", "past_due", "ended"].includes(state))
      throw Error("Unexpected Waffo subscription status.");
    // Test failures advance the billing cycle even though the new period is unpaid.
    periodEnd =
      state === "past_due" && config.environment === "test"
        ? order.currentPeriodStart
        : order.currentPeriodEnd;
  }
  const expiresAt = state === "ended" ? 0 : Date.parse(periodEnd || "");
  if (!Number.isFinite(expiresAt))
    throw Error("Invalid subscription expiration.");
  await recordSubscription({
    scope: config.scope,
    orderId,
    userId,
    state,
    expiresAt,
    updatedAt,
  });
}
