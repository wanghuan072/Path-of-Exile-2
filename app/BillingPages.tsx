import { billingConfig } from "./billing/waffo";
import {
  buyerPrivacy,
  buyerTerms,
  monthlyPlan,
  monthlySignup,
  subscriptionSection,
  supportEmail,
} from "./billing/plan";
import { dailyLimit } from "./billing/store";
import s from "./site.module.css";

export function BillingPage({ kind }: { kind: string }) {
  const billing = kind === "pricing" ? billingConfig() : undefined;
  const support = <a href={`mailto:${supportEmail}`}>{supportEmail}</a>;
  const paymentTerms = <a href={buyerTerms}>Waffo Buyer Terms</a>;
  const paymentPrivacy = <a href={buyerPrivacy}>Waffo Privacy Policy</a>;
  if (kind === "pricing")
    return (
      <article className={s.pricingPage}>
        <header className={s.pricingHero}>
          <h1>Exile AI pricing</h1>
          <p>
            Explore Path of Exile 2 builds, compare gear and work through a boss
            or mechanic with follow-up questions.
          </p>
        </header>
        <div className={s.planGrid}>
          <section className={s.planCard}>
            <h2>Free</h2>
            <p className={s.planPrice}>
              <strong>$0</strong>
            </p>
            <p>Look up game information and try the Agent at your own pace.</p>
            <ul>
              <li>Browse the item database and passive tree</li>
              <li>Compare confirmed gear stats</li>
              <li>
                {dailyLimit} Agent questions per account each day after signing
                in
              </li>
            </ul>
            <a className={s.planSecondary} href="/#assistant">
              Try the Agent
            </a>
          </section>
          <section className={`${s.planCard} ${s.monthlyCard}`}>
            <h2>Exile AI Monthly</h2>
            <p className={s.planPrice}>
              <strong>${monthlyPlan.amount.toFixed(2)}</strong>{" "}
              <span>USD / month</span>
            </p>
            <p>
              Keep asking when a build, boss or gear decision takes more than a
              few questions.
            </p>
            <ul>
              <li>Unlimited Agent questions with an active subscription</li>
              <li>
                Follow up across a conversation about builds, gear or mechanics
              </li>
              <li>Self-service billing and cancellation through Waffo</li>
            </ul>
            {billing ? (
              <>
                <a className={s.primary} href={monthlySignup}>
                  {billing.environment === "test"
                    ? "Open test checkout"
                    : "Continue with Monthly"}
                </a>
                <small>
                  {billing.environment === "test"
                    ? "Test mode · No real payment is collected."
                    : "Renews monthly until canceled. Applicable taxes are shown at checkout."}
                </small>
              </>
            ) : (
              <p>
                Monthly subscriptions are not open yet. Sign in to ask five
                questions a day for free.
              </p>
            )}
          </section>
        </div>
        <section
          className={s.pricingAnswers}
          aria-label="Subscription questions"
        >
          <h2>Subscription questions</h2>
          <details>
            <summary>When does access start?</summary>
            <p>
              Unlimited questions unlock on the Exile AI account you used at
              checkout after Waffo confirms payment.
            </p>
          </details>
          <details>
            <summary>When do free questions reset?</summary>
            <p>
              Free accounts get {dailyLimit} questions each day. The allowance
              resets at 00:00 UTC.
            </p>
          </details>
          <details>
            <summary>How do I cancel or request a refund?</summary>
            <p>
              Open <a href={subscriptionSection}>Account → Billing</a> and
              choose <strong>Manage renewal in Waffo</strong>, or use the
              link in your Waffo receipt. See our{" "}
              <a href="/refunds">cancellation and refund policy</a> for
              instructions and timing.
            </p>
          </details>
          <details>
            <summary>Who processes my payment?</summary>
            <p>
              Waffo handles checkout as merchant of record, provides receipts
              and displays the amount due before you confirm. See {paymentTerms}
              .
            </p>
          </details>
        </section>
        <nav className={s.policyLinks} aria-label="Billing policies">
          <a href="/legal/terms-of-service">Terms of Service</a>
          <a href="/legal/privacy-policy">Privacy Policy</a>
          <a href="/refunds">Cancellation and refunds</a>
          <a href="/legal/contact-us">Contact support</a>
        </nav>
      </article>
    );
  return (
    <article className={`${s.panel} ${s.policy}`}>
      {kind === "terms" && (
        <>
          <header className={s.policyIntro}>
            <h1>Exile AI Terms of Service</h1>
            <p>
              These terms govern your use of Exile AI at pathofexile2.tools, an
              independent Path of Exile 2 fan site and AI assistant. Grinding
              Gear Games does not operate, endorse or sponsor this service.
            </p>
            <nav aria-label="Terms sections">
              <a href="#accounts">Service and accounts</a>
              <a href="#billing">Subscription and billing</a>
              <a href="#changes">Service changes and support</a>
            </nav>
          </header>
          <h2 id="accounts">Access and account responsibilities</h2>
          <p>
            Anyone can browse the public guides. Sign in to ask the Agent. Free
            accounts receive {dailyLimit} Agent questions per day, resetting at
            00:00 UTC. Keep your credentials secure, provide accurate account
            information, and contact us if you suspect unauthorized access. Paid
            access belongs to the account used at checkout.
          </p>
          <h2>Acceptable use</h2>
          <p>
            Use the service lawfully and submit only material you have
            permission to share. You may not resell or share paid access,
            circumvent usage controls, automate bulk access, or disrupt the
            service. We may restrict access to address abuse, protect users and
            their accounts, or meet legal obligations. Contact support if you
            believe a restriction was applied in error.
          </p>
          <h2>AI guidance, game content and privacy</h2>
          <p>
            The Agent provides gameplay guidance. Answers may be incomplete,
            inaccurate or out of date. Check important build, gear and trade
            decisions against the relevant game patch and in-game information.
            Game names, marks and third-party content belong to their respective
            owners. Our <a href="/legal/privacy-policy">Privacy Policy</a>{" "}
            describes how we handle account information, prompts and optional
            uploads.
          </p>
          <h2 id="billing">Price, renewal and digital delivery</h2>
          <p>
            <a href="/pricing">Exile AI Monthly</a> costs {monthlyPlan.label}{" "}
            before applicable taxes. The hosted checkout displays the total and
            currency before you confirm. Waffo acts as merchant of record and
            handles payment and receipts under the {paymentTerms}. Exile AI
            delivers access online and handles technical support.
          </p>
          <p>
            You confirm the recurring charge before checkout. The plan renews
            monthly until canceled. Unlimited Agent questions unlock on the
            Exile AI account used at checkout when Waffo confirms the payment
            and are available while paid access is active. If a renewal fails,
            paid access may end when the paid period expires. Visit the Waffo
            portal to check your billing status or update your payment method.
          </p>
          <p>
            Manage your plan from <a href={subscriptionSection}>Account</a>. Our{" "}
            <a href="/refunds">Cancellation and Refund Policy</a> explains how
            to stop renewal, verify the date access ends and request a refund.
          </p>
          <h2 id="changes">Service changes and consumer rights</h2>
          <p>
            We may update the service and these terms as the game, software or
            operational requirements change. We will communicate material
            changes as required by applicable law. Waffo handles recurring-price
            notices under its buyer terms. Maintenance, network failures and
            upstream outages may interrupt access. These terms preserve all
            rights and remedies available under mandatory consumer law.
          </p>
          <h2>Support and billing contacts</h2>
          <p>
            For account access, product issues or intellectual property
            questions, contact {support}. For receipts, charges or refunds,
            start with the Waffo Buyer Portal or the support link in your
            receipt.
          </p>
        </>
      )}
      {kind === "privacy" && (
        <>
          <h1>Exile AI Privacy Policy</h1>
          <p>
            This policy explains how Exile AI handles information at
            pathofexile2.tools. Privacy requests can be sent to {support}.
          </p>
          <h2>Accounts and local browser data</h2>
          <p>
            We use account details such as username, recovery email, password
            hash or Google sign-in profile to authenticate users. We store daily
            usage and subscription status with your account. Session cookies
            keep you signed in. Chat history, drafts, notes and bookmarks remain
            in the browser unless you send their contents with a request.
          </p>
          <h2>AI processing</h2>
          <p>
            When you ask a question, we send your message, relevant parts of the
            conversation and any character details you include to Tencent Cloud
            to generate your answer and suggested follow-up questions. We use
            the Guangzhou endpoint in mainland China, including for players
            outside China. Your request may therefore cross national borders.
            When
            image extraction is available, images you submit are sent for
            processing. Exile AI does not retain original image uploads. Avoid
            submitting credentials, payment details or sensitive information in
            chat.
          </p>
          <h2>Billing and service providers</h2>
          <p>
            Waffo collects billing and payment details through its hosted
            checkout and returns subscription identifiers and status to us.
            Exile AI does not collect card numbers. See the {paymentPrivacy} for
            how Waffo handles buyer data. Google handles authentication when you
            choose Google sign-in.
          </p>
          <h2>Retention and requests</h2>
          <p>
            We retain account and billing records as needed to operate the
            service, address disputes and meet legal obligations. You can clear
            local chat data through your browser and contact us to request
            access, correction or deletion of account data, subject to
            applicable requirements. Waffo handles requests about its own
            billing records.
          </p>
        </>
      )}
      {kind === "refunds" && (
        <>
          <header className={s.policyIntro}>
            <h1>Exile AI Cancellation and Refund Policy</h1>
            <p>
              Manage renewal for Exile AI Monthly, request a refund for a
              specific payment, or get help when paid access has not appeared.
            </p>
            <nav aria-label="Cancellation and refund sections">
              <a href="#cancel">Cancel a subscription</a>
              <a href="#request-refund">Request a refund</a>
              <a href="#refund-status">Check refund status</a>
            </nav>
          </header>
          <h2 id="cancel">Cancel a subscription</h2>
          <ol>
            <li>Sign in to the Exile AI account you used at checkout.</li>
            <li>
              Open{" "}
              <a href={subscriptionSection}>Account → Billing</a> and
              select <strong>Manage renewal in Waffo</strong>. You can also open the
              Buyer Portal from your Waffo receipt.
            </li>
            <li>
              Choose your subscription and cancel renewal. Check Waffo’s
              confirmation for the date your paid access ends.
            </li>
          </ol>
          <p>
            The {paymentTerms} advise canceling at least 48 hours before the
            current billing period ends. Paid access continues through the
            confirmed end date, then your account returns to the free allowance.
            Signing out or ceasing to use Exile AI leaves renewal in place.
            Cancellation stops future renewals. Submit a separate refund request
            if you want Waffo to review a past payment.
          </p>
          <h2 id="request-refund">Request a refund for a payment</h2>
          <ol>
            <li>
              Open the Waffo Buyer Portal from your receipt or follow the Waffo
              support link in that receipt.
            </li>
            <li>
              Identify the affected payment using the order ID, checkout email,
              payment date, amount and currency. Describe the issue and provide
              any relevant receipt or error details.
            </li>
            <li>Submit the request and keep the confirmation for follow-up.</li>
          </ol>
          <p>
            Waffo reviews requests for issues such as duplicate or unauthorized
            charges, a material problem with the service, or missing access
            after successful payment. Its Buyer Terms describe a general request
            period of 120 days from delivery, subject to the applicable
            subscription and consumer provisions. Unused subscription time alone
            generally does not qualify. Mandatory refund, withdrawal and other
            consumer rights still apply.
          </p>
          <h2 id="refund-status">Refund decision and processing</h2>
          <p>
            Check the request through Waffo or follow up through the support
            link in your receipt. Waffo returns approved refunds to the original
            payment method. Its Buyer Terms provide up to 14 business days from
            approval to process the refund. The payment provider determines when
            the credit appears on your statement. If you disagree with the
            outcome, use the complaints procedure in the {paymentTerms}.
          </p>
          <p>
            Refunds apply to individual payments. To stop future charges, cancel
            renewal in the Buyer Portal. Waffo describes both processes in its{" "}
            <a href="https://docs.waffo.ai/features/refunds">refund guide</a>.
          </p>
          <h2>Help with missing access or a failed renewal</h2>
          <p>
            After payment, check the subscription section while signed in with
            the account you used at checkout. If access is still missing,
            contact {support} with your order ID. For a failed renewal, use
            Waffo to check your billing status and payment method. Keep
            passwords, full card numbers and security codes out of support
            messages.
          </p>
        </>
      )}
    </article>
  );
}
