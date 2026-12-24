import { metadataFor } from "../../seo/tdk";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSessionCookie } from "better-auth/cookies";
import { authAvailability, getAuth, getAuthBaseURL } from "../auth/server";
import {
  billingConfig,
  hasReviewAccess,
  paymentHistory,
  reconcileLatestCheckout,
  subscriptionFor,
} from "../billing/waffo";
import { getAIConfig } from "../ai-config";
import { canSellAI, dailyLimit } from "../billing/store";
import { monthlyPlan } from "../billing/plan";
import {
  AccountForm,
  PaymentStatusRefresh,
  ProfileForm,
  SignOut,
} from "./AccountForm";
import styles from "./account.module.css";

export const instant = false;

export const metadata = metadataFor("/account", 1, false);

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const register = params.mode === "register";
  const wantsPlan = params.plan === "monthly";
  const oauthError = Array.isArray(params.error)
    ? params.error.at(-1)
    : params.error;
  const availability = authAvailability();
  const requestHeaders = await headers();
  const authBase = new URL(getAuthBaseURL());
  // Google must return to the same host that issued the OAuth state cookie.
  if (
    availability.google &&
    authBase.hostname === "localhost" &&
    requestHeaders.get("host") ===
      authBase.host.replace("localhost", "127.0.0.1")
  ) {
    const account = new URL("/account", authBase);
    if (register) account.searchParams.set("mode", "register");
    if (wantsPlan) account.searchParams.set("plan", "monthly");
    if (params.view === "billing") account.searchParams.set("view", "billing");
    if (typeof params.billing === "string")
      account.searchParams.set("billing", params.billing);
    if (oauthError) account.searchParams.set("error", oauthError);
    redirect(account.href);
  }
  const auth = getSessionCookie(requestHeaders) ? getAuth() : undefined;
  const session = auth
    ? await auth.api.getSession({ headers: requestHeaders }).catch(() => null)
    : null;
  if (session) {
    const billing = billingConfig();
    const billingView =
      params.view === "billing" ||
      wantsPlan ||
      typeof params.billing === "string";
    const result =
      billing && billingView
        ? await reconcileLatestCheckout(billing, session.user.id).catch(
            () => "unavailable",
          )
        : undefined;
    const subscription = await subscriptionFor(session.user.id);
    const review = !subscription && await hasReviewAccess(session.user);
    const paused = billing && !review && !subscription &&
      !(await canSellAI(getAIConfig(process.env, requestHeaders), billing.environment));
    const history =
      billing && billingView
        ? await paymentHistory(billing, session.user.id).catch(() => null)
        : [];
    const today = new Intl.DateTimeFormat("en", {
      dateStyle: "medium",
      timeZone: "UTC",
    });
    const returned = params.billing === "return";
    const manual = subscription?.state === "manual";
    const planName = manual ? "Complimentary access" : subscription || review ? "AI Assistant Monthly" : "Free";
    const displayName = session.user.name || session.user.username || "Player";
    return (
      <main className={styles.dashboard} data-billing={billingView}>
        <header className={styles.dashboardHeader}>
          <a href="/">Path of Exile 2</a>
          <a href="/#assistant">Back to AI Assistant</a>
        </header>
        <div className={styles.dashboardGrid}>
          <aside>
            <div className={styles.dashboardIdentity}>
              <span className={styles.initial} aria-hidden="true">
                {Array.from(displayName.trim())[0]?.toUpperCase() || "E"}
              </span>
              <div>
                <strong>{displayName}</strong>
                <small>{planName}</small>
              </div>
            </div>
            <nav className={styles.dashboardNav} aria-label="Your account">
              <a
                href="/account"
                aria-current={!billingView ? "page" : undefined}
              >
                Profile
              </a>
              <a
                href="/account?view=billing"
                aria-current={billingView ? "page" : undefined}
              >
                Billing
              </a>
            </nav>
            <SignOut className={styles.navSignOut} />
          </aside>
          <div className={styles.dashboardContent}>
            <h1>{billingView ? "Billing" : "Profile"}</h1>
            {!subscription && result === "mismatch" ? (
              <section className={styles.paymentNotice} role="alert">
                <strong>We couldn’t match your payment to this plan and account.</strong>
                <p>
                  Please don’t pay again. Send your order number to{" "}
                  <a href="mailto:support@pathofexile2.tools">support@pathofexile2.tools</a>
                  {" "}so we can check your subscription.
                </p>
              </section>
            ) : returned && (
              <section className={styles.paymentNotice} role="status">
                <strong>
                  {subscription
                    ? "Your subscription is active"
                    : result === "failed"
                      ? "Payment didn’t go through"
                      : result === "unavailable"
                        ? "We couldn’t verify your payment yet"
                        : result === "paid"
                          ? "Payment found · Subscription inactive"
                          : "We’re checking your payment"}
                </strong>
                <p>
                  {subscription
                    ? "You can keep asking questions in your current conversation."
                    : result === "failed"
                      ? "You can try again from the plan below."
                      : result === "paid"
                        ? "Review your payment history below. Contact support if you expected access to be active."
                        : "If you have a receipt, check again before starting another checkout."}
                </p>
                {subscription ? (
                  <a className={styles.action} href="/#assistant">
                    Continue conversation
                  </a>
                ) : (
                  result !== "failed" &&
                  result !== "paid" && <PaymentStatusRefresh />
                )}
              </section>
            )}
            {!billingView && (
              <section className={styles.dashboardCard}>
                <h2>Personal information</h2>
                <ProfileForm email={session.user.email} name={displayName} />
              </section>
            )}
            <section id="subscription" className={styles.dashboardCard}>
              <div className={styles.planHeading}>
                <h2>Subscription</h2>
                <span
                  className={styles.planStatus}
                  data-paid={Boolean(subscription || review)}
                >
                  {planName}
                </span>
              </div>
              {manual ? (
                <p>Unlimited AI questions until {new Date(subscription.expiresAt).toUTCString()}. No charge or automatic renewal.</p>
              ) : review ? (
                <p>Unlimited AI questions · Complimentary review access. No payment or renewal required.</p>
              ) : subscription ? (
                <p>
                  Unlimited Agent questions.{" "}
                  {subscription.state === "canceling"
                    ? "Auto-renewal is off. Access ends"
                    : subscription.state === "past_due"
                      ? "Payment needs attention. Access is available through"
                      : "Current paid period ends"}{" "}
                  {today.format(subscription.expiresAt)} (UTC).
                </p>
              ) : (
                <p>
                  {dailyLimit} free questions per day. AI Assistant Monthly includes
                  unlimited questions for {monthlyPlan.label} before applicable
                  taxes.
                </p>
              )}
              {!billingView ? (
                <a
                  className={styles.action}
                  href="/account?view=billing#subscription"
                >
                  {subscription || review
                    ? "View subscription"
                    : billing && !paused
                      ? "Upgrade to Monthly"
                      : "View billing"}
                </a>
              ) : review || manual ? (
                <a className={styles.action} href="/#assistant">Open AI Assistant</a>
              ) : billing ? (
                <>
                  {billing.environment === "test" && (
                    <p className={styles.muted}>
                      Test mode · No real payment is collected.
                    </p>
                  )}
                  {params.billing === "retry" && (
                    <p role="alert">
                      Could not open checkout. Please try again.
                    </p>
                  )}
                  {params.billing === "consent" && (
                    <p role="alert">
                      Confirm monthly renewal before opening checkout.
                    </p>
                  )}
                  {subscription ? (
                    <form method="post" action="/api/billing/portal">
                      <button className={styles.outlineAction}>
                        Manage renewal in Waffo ↗
                      </button>
                    </form>
                  ) : paused ? (
                    <p role="status">New subscriptions are paused while we check AI availability. You can still use free questions when the assistant is available. <a href="/legal/contact-us">Contact support</a></p>
                  ) : (
                    ((!returned && result !== "unavailable" && result !== "mismatch") ||
                      result === "failed") && (
                      <form
                        method="post"
                        action="/api/billing/checkout"
                        noValidate
                      >
                        <label className={styles.renewalConsent}>
                          <input
                            type="checkbox"
                            name="monthlyRenewal"
                            value="accepted"
                            required
                          />
                          <span>
                            I agree to {monthlyPlan.label} plus applicable taxes
                            and monthly renewal until canceled. I accept the{" "}
                            <a href="/legal/terms-of-service">
                              Terms of Service
                            </a>{" "}
                            and the{" "}
                            <a href="/refunds">
                              cancellation and refund policy
                            </a>
                            .
                          </span>
                        </label>
                        <p className={styles.muted}>
                          Waffo is the merchant of record. Access starts on this account after payment confirmation. Cancel in Billing at least 48 hours before renewal. Read the <a href="/legal/privacy-policy">Privacy Policy</a> and <a href="/legal/acceptable-use-policy">Acceptable Use Policy</a>.
                        </p>
                        <button className={styles.action}>
                          Continue to Waffo checkout
                        </button>
                      </form>
                    )
                  )}
                </>
              ) : (
                <p>
                  Monthly subscriptions are not open yet. Your free questions
                  reset at 00:00 UTC.
                </p>
              )}
            </section>
            {billingView && (
              <section className={styles.dashboardCard}>
                <h2>Payment history</h2>
                {history === null || result === "unavailable" ? (
                  <p role="status">
                    Payment history is temporarily unavailable. Refresh to try
                    again.
                  </p>
                ) : history.length ? (
                  <div className={styles.paymentTable}>
                    <table>
                      <thead>
                        <tr>
                          <th scope="col">Date (UTC)</th>
                          <th scope="col">Order</th>
                          <th scope="col">Product</th>
                          <th scope="col">Payment status</th>
                          <th scope="col">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {history.map((payment) => (
                          <tr key={payment.id}>
                            <td>{today.format(new Date(payment.createdAt))}</td>
                            <td>{payment.orderId}</td>
                            <td>AI Assistant Monthly</td>
                            <td>
                              {payment.refundStatus &&
                              payment.refundStatus !== "none"
                                ? payment.refundStatus.replaceAll("_", " ")
                                : payment.status === "succeeded"
                                  ? "Paid"
                                  : payment.status.replaceAll("_", " ")}
                            </td>
                            <td>
                              {payment.amount.display} {payment.amount.currency}
                              {Number(payment.refundedAmount.display) > 0 && (
                                <small>
                                  {payment.refundedAmount.display}{" "}
                                  {payment.refundedAmount.currency} refunded
                                </small>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p>
                    No payments yet. Your Waffo payments will appear here once
                    confirmed.
                  </p>
                )}
              </section>
            )}
            <footer className={styles.legal}>
              <a href="/pricing">Pricing</a>
              <a href="/refunds">Cancellation and refunds</a>
              <a href="/legal/contact-us">Contact support</a>
            </footer>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className={styles.shell} data-register={register}>
      <section className={styles.art} aria-label="Path of Exile 2">
        <p className={styles.brand}>Path of Exile 2</p>
        <a className={styles.back} href="/">
          ← Back to Path of Exile 2
        </a>
      </section>
      <section className={styles.panel}>
        <div className={styles.card}>
          <AccountForm
            key={`${register}:${wantsPlan}:${oauthError ?? ""}`}
            register={register}
            wantsPlan={wantsPlan}
            {...availability}
            oauthError={oauthError}
          />
        </div>
        <div className={styles.legal}>
          <a href="/legal/privacy-policy">Privacy</a>
          <a href="/legal/terms-of-service">Terms</a>
          <a href="/legal/contact-us">Contact support</a>
        </div>
      </section>
    </main>
  );
}
