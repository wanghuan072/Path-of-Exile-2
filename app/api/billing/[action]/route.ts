import { getAIConfig } from "../../../ai-config";
import { getAuthBaseURL } from "../../../auth/server";
import {
  canSellAI,
  checkoutAttempt,
  checkoutDurationSeconds,
  releaseFailedCheckout,
} from "../../../billing/store";
import {
  billingConfig,
  billingUser,
  hasReviewAccess,
  checkoutProof,
  checkoutPaymentsFailed,
  checkMonthlyProduct,
  reconcileLatestCheckout,
  subscriptionFor,
  waffoClient,
} from "../../../billing/waffo";

export async function POST(
  req: Request,
  context: { params: Promise<{ action: string }> },
) {
  const { action } = await context.params;
  if (action !== "checkout" && action !== "portal")
    return new Response(null, { status: 404 });
  const base = new URL(getAuthBaseURL());
  if (req.headers.get("origin") !== base.origin)
    return new Response(null, { status: 403 });
  const redirect = (path: string) =>
    new Response(null, {
      status: 303,
      headers: {
        Location: new URL(path, base).href,
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
      },
    });
  const user = await billingUser(req.headers);
  if (!user) return redirect("/account?plan=monthly");
  const config = billingConfig();
  if (!config) return redirect("/account?billing=unavailable#subscription");
  try {
    const client = waffoClient(config);
    if (action === "portal") {
      const paid = await subscriptionFor(user.id);
      if (!paid || paid.state === "manual")
        return redirect("/account?view=billing#subscription");
      const { portalUrl } = await client.auth.createCustomerPortalLink({
        storeId: config.storeId,
        buyerIdentity: user.id,
      });
      return redirect(portalUrl);
    }
    if (await subscriptionFor(user.id))
      return redirect("/account?view=billing#subscription");
    if (await hasReviewAccess(user)) return redirect("/account?view=billing#subscription");
    const consent = await req.formData().catch(() => null);
    if (consent?.get("monthlyRenewal") !== "accepted")
      return redirect("/account?billing=consent#subscription");
    if ((await reconcileLatestCheckout(config, user.id)) === "mismatch")
      return redirect("/account?billing=return#subscription");
    if (await subscriptionFor(user.id))
      return redirect("/account?view=billing#subscription");
    if (!(await canSellAI(getAIConfig(process.env, req.headers), config.environment)))
      return redirect("/account?billing=paused#subscription");
    await checkMonthlyProduct(config, client);
    let attempt = await checkoutAttempt(config.scope, user.id);
    if (attempt.reused && (await checkoutPaymentsFailed(client, attempt.id))) {
      await releaseFailedCheckout(config.scope, user.id, attempt.id);
      attempt = await checkoutAttempt(config.scope, user.id);
    }
    const result = await client.checkout.authenticated.create(
      {
        productId: config.productId,
        currency: config.currency,
        buyerIdentity: user.id,
        buyerEmail: user.emailVerified ? user.email : undefined,
        successUrl: new URL("/account?billing=return#subscription", base).href,
        expiresInSeconds: checkoutDurationSeconds,
        withTrial: false,
        metadata: { exileProof: checkoutProof(config, user.id) },
        orderMerchantExternalId: attempt.id,
      },
      { idempotencyKey: attempt.id },
    );
    return redirect(result.checkoutUrl);
  } catch {
    return redirect("/account?billing=retry#subscription");
  }
}
