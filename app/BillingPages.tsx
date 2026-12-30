import { getAIConfig } from "./ai-config";
import { canSellAI } from "./billing/store";
import { billingConfig } from "./billing/waffo";
import {
  dailyLimit,
  buyerPrivacy,
  buyerTerms,
  monthlyPlan,
  monthlySignup,
  subscriptionSection,
  supportEmail,
} from "./billing/plan";
import { Compass, Crown, ShieldCheck } from "lucide-react";
import s from "./site.module.css";

export async function BillingPage({ kind }: { kind: string }) {
  const billing = kind === "pricing" ? billingConfig() : undefined;
  const paused =
    billing && !(await canSellAI(getAIConfig(), billing.environment));
  const support = <a href={`mailto:${supportEmail}`}>{supportEmail}</a>;
  const paymentTerms = <a href={buyerTerms}>Waffo Buyer Terms</a>;
  const paymentPrivacy = <a href={buyerPrivacy}>Waffo Privacy Policy</a>;
  if (kind === "pricing")
    return (
      <article className={s.pricingPage}>
        <header className={s.pricingHero}>
          <small>Path of Exile 2 · Membership</small>
          <h1>AI Assistant Pricing</h1>
          <p>
            Start with {dailyLimit} free questions a day. Choose Monthly when
            you want to work through a build, one gear change at a time.
          </p>
        </header>
        <div className={s.planGrid}>
          <section className={s.planCard}>
            <h2>
              <Compass aria-hidden="true" />
              Free
            </h2>
            <p className={s.planPrice}>
              <strong>$0</strong> <span>USD · No card required</span>
            </p>
            <p>
              Check a support gem, find a quest reward or plan your next passive
              point.
            </p>
            <ul>
              <li>Browse the item database and passive tree</li>
              <li>Compare confirmed gear stats</li>
              <li>{dailyLimit} AI questions per signed-in account per day</li>
            </ul>
            <a className={s.planSecondary} href="/#assistant">
              Ask a question
            </a>
            <small>Resets at 00:00 UTC. No automatic upgrade.</small>
          </section>
          <section className={`${s.planCard} ${s.monthlyCard}`}>
            <h2>
              <Crown aria-hidden="true" />
              AI Assistant Monthly
            </h2>
            <p className={s.planPrice}>
              <strong>${monthlyPlan.amount.toFixed(2)}</strong>{" "}
              <span>USD / month</span>
            </p>
            <p>
              Compare two bows, check how the swap affects your skills, then
              refine your passive route.
            </p>
            <ul>
              <li>Unlimited AI questions for personal use</li>
              <li>Manage renewal and receipts through Waffo</li>
              <li>Automatic monthly renewal until canceled</li>
            </ul>
            {billing && !paused ? (
              <>
                <a className={s.primary} rel="nofollow" href={monthlySignup}>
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
              <>
                <a className={s.planSecondary} href="#delivery">
                  How membership works
                </a>
                <small>
                  {paused
                    ? "New subscriptions paused while we check AI availability."
                    : "Checkout is closed. Price excludes applicable taxes."}
                </small>
              </>
            )}
          </section>
        </div>
        <section
          className={s.pricingAnswers}
          aria-label="Subscription questions"
        >
          <h2 id="delivery">How membership works</h2>
          <p>
            Monthly covers the web assistant on pathofexile2.tools. Guides, the
            database and skill tree stay free. We sell no game access, currency,
            items or account services.
          </p>
          <p>
            <ShieldCheck size={18} aria-hidden="true" /> Waffo handles payment
            as merchant of record. When checkout is available, you’ll see the
            full total including applicable taxes before confirming.{" "}
            <a href="/refunds">Cancellation and refunds</a>
          </p>
          <details>
            <summary>What counts as a question?</summary>
            <p>
              Each question you send, including a follow-up, uses your daily
              allowance. Reading previous answers and browsing guides are free.
              Unused questions don’t roll over. Monthly removes the daily cap
              for <a href="/legal/acceptable-use-policy">personal use</a>.
              Answers can be wrong and{" "}
              <a href="/legal/ai-disclaimer">service interruptions</a> can
              affect both plans.
            </p>
          </details>
          <details>
            <summary>When does access start?</summary>
            <p>
              Access is digital. Unlimited questions unlock on the account used
              at checkout once Waffo confirms payment. If Billing still shows
              Free, refresh and check the signed-in account. Email {support}{" "}
              with your order ID before trying to pay again.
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
              Open <a rel="nofollow" href={subscriptionSection}>Account → Billing</a> and
              choose <strong>Manage renewal in Waffo</strong>, or use the link
              in your Waffo receipt. Cancel at least 48 hours before renewal.
              For a past charge, request a refund separately. See our{" "}
              <a href="/refunds">cancellation and refund policy</a> for
              instructions and timing.
            </p>
          </details>
          <details>
            <summary>Where can I find a receipt?</summary>
            <p>
              Use your Waffo receipt email to open the Buyer Portal. You can
              also check your order in <a rel="nofollow" href={subscriptionSection}>Billing</a>
              . See the {paymentTerms}.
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
            <small>Updated 21 December 2026 · pathofexile2.tools</small>
            <h1>Terms of Service</h1>
            <p>
              Path of Exile 2 at pathofexile2.tools is an independent website
              run by an individual in China. These terms cover this website and
              its AI assistant only. Grinding Gear Games does not operate,
              endorse or sponsor this service.
            </p>
            <nav aria-label="Terms sections">
              <a href="#accounts">Service and accounts</a>
              <a href="#billing">Subscription and billing</a>
              <a href="#changes">Service changes and support</a>
            </nav>
          </header>
          <h2 id="accounts">Access and account responsibilities</h2>
          <p>
            You may browse public guides without an account. You must be able to
            agree to these terms and authorize any purchase. If local law
            requires parental consent, ask a parent or guardian to review these
            terms and approve your use first. Sign in to ask the assistant. Free
            accounts receive {dailyLimit} AI questions per day, resetting at
            00:00 UTC. Keep your credentials secure, provide accurate account
            information, and contact us if you suspect unauthorized access. Paid
            access belongs to the account used at checkout.
          </p>
          <h2>Acceptable use</h2>
          <p>
            Our <a href="/legal/acceptable-use-policy">Acceptable Use Policy</a>{" "}
            applies to free and paid access. Use the service lawfully and submit
            only material you have permission to share. You may not resell or
            share paid access, circumvent usage controls, automate bulk access,
            or disrupt the service. We may restrict access to address abuse,
            protect users and their accounts, or meet legal obligations. Contact
            support if you believe a restriction was applied in error.
          </p>
          <h2>AI guidance, game content and privacy</h2>
          <p>
            The <a href="/legal/ai-disclaimer">AI assistant</a> provides
            gameplay guidance. Answers may be incomplete, inaccurate or out of
            date. Check important build, gear and trade decisions against the
            relevant game patch and in-game information. Game names, marks and
            third-party content belong to their respective owners. Our{" "}
            <a href="/legal/privacy-policy">Privacy Policy</a> describes how we
            handle account information, prompts and optional uploads.
          </p>
          <h2 id="billing">Price, renewal and digital delivery</h2>
          <p>
            <a href="/pricing">AI Assistant Monthly</a> costs{" "}
            {monthlyPlan.label} before applicable taxes. The hosted checkout
            displays the total and currency before you confirm. Waffo acts as
            merchant of record and handles payment and receipts under the{" "}
            {paymentTerms}. The site operator delivers access online and handles
            technical support.
          </p>
          <p>
            You confirm the recurring charge before checkout. The plan renews
            monthly until canceled. Unlimited AI questions unlock on the site
            account used at checkout when Waffo confirms the payment and are
            available while paid access is active. If a renewal fails, paid
            access may end when the paid period expires. Visit the Waffo portal
            to check your billing status or update your payment method.
          </p>
          <p>
            Manage your plan from <a rel="nofollow" href={subscriptionSection}>Account</a>. Our{" "}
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
          <h2>Closing an account and resolving disputes</h2>
          <p>
            You may stop using the website at any time. Cancel renewal
            separately before requesting account deletion by email. We may
            suspend access for serious or repeated misuse. You can request a
            review and explain what happened. If an interruption prevents you
            from using paid features, keep the order ID and dates so we can
            investigate.
          </p>
          <p>
            Contact us first if you want help resolving a dispute. Nothing here
            prevents you from seeking a remedy through the consumer authorities
            or courts available to you under applicable law.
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
          <header className={s.policyIntro}>
            <small>Updated 21 December 2026 · pathofexile2.tools</small>
            <h1>Privacy Policy</h1>
            <p>
              An individual in China operates the independent Path of Exile 2
              website at pathofexile2.tools and handles privacy requests at{" "}
              {support}.
            </p>
            <nav aria-label="Privacy sections">
              <a href="#ai">AI processing</a>
              <a href="#providers">Service providers</a>
              <a href="#rights">Your choices</a>
            </nav>
          </header>
          <h2>Accounts and local browser data</h2>
          <p>
            We use account details such as username, recovery email, password
            hash or Google sign-in profile to authenticate users. We store daily
            usage and subscription status with your account. Session cookies
            keep you signed in. Chat history, drafts, notes and bookmarks remain
            in the browser unless you send their contents with a request.
          </p>
          <p>
            For billing and troubleshooting, we keep a separate account-linked
            record of each AI request, including the time, model, token usage,
            estimated cost, duration and status codes. These records exclude
            questions and answers. We remove entries older than 30 days during
            routine cleanup.
          </p>
          <p>
            To measure answer quality, we record response times, token counts,
            search outcomes, source domains, citation counts and safety check
            outcomes. A random reply ID links these measurements to your account’s
            usage record. Administrators can see whether you marked a reply as
            helpful or not helpful. You can change or remove your vote. These
            records contain no questions or answers. We remove records older than 30 days during routine
            cleanup. Public game references may be cached for up to 15 minutes.
          </p>
          <p>
            On a shared device, delete saved conversations and clear site data
            before leaving. Signing out alone may leave locally saved
            information on the device. Clearing browser storage does not cancel
            a subscription or delete your account.
          </p>
          <h2 id="ai">AI processing</h2>
          <p>Before each model call, Waffo Prompt Sift checks the text for restricted content. This can include recent messages and answers, character details, gear stat names and text used for follow-up suggestions. Before you see a reply, we check the full text locally and send it to Waffo Prompt Sift for screening. This includes suggested questions and item stats read from screenshots. Waffo does not receive screenshot files. If a check fails or needs review, we withhold the result. Only approved requests proceed. We keep check identifiers, times, outcomes and reason codes for audit purposes. We remove records older than 30 days during routine checks. These records do not include the prompt text.</p>
          <p>
            When you ask a question, we send your message, relevant parts of the
            conversation and any character details you include to Tencent Cloud
            to generate your answer and suggested follow-up questions. We use
            the Guangzhou endpoint in mainland China, including for players
            outside China. For game research, Tencent Cloud may also use web search to look up relevant public information. For independent lookups, our server may send public game terms to Bing and game reference sites. These lookups exclude your account, question text and chat history. Your request may therefore cross national borders.
            When you submit a screenshot, Tencent Cloud receives it for analysis or stat extraction. Analysis can use your question, relevant recent messages and public web searches for game terms. Crop out personal details before sending. The site does not retain original image uploads. Avoid
            submitting credentials, payment details or sensitive information in
            chat.
          </p>
          <h2 id="providers">Billing and service providers</h2>
          <p>
            Vercel hosts the website and may process IP addresses, request times
            and browser details for delivery and security. Neon hosts our
            production database. We use account identifiers, daily usage
            counters and model token totals to apply plan limits and monitor
            usage. Support correspondence is handled through Zoho Mail.
            Providers may process information outside your country.
          </p>
          <p>
            Waffo collects billing and payment details through its hosted
            checkout and returns subscription identifiers and status to us. The
            site does not collect card numbers. See the {paymentPrivacy} for how
            Waffo handles buyer data. Google handles authentication when you
            choose Google sign-in.
          </p>
          <h2>Retention and security</h2>
          <p>
            Daily allowance counters older than the previous two UTC days are
            removed during usage cleanup. This does not remove separate billing
            or model usage records. We limit administrative access and use
            password hashing. No online system can guarantee complete security.
            Report suspected account misuse promptly.
          </p>
          <h2 id="rights">Your choices and requests</h2>
          <p>
            Email {support} with the account concerned and the action you want
            us to take. We may need to verify ownership. If a child has provided
            personal information without required permission, a parent or
            guardian can contact us for assistance. Never send a password or
            full payment details.
          </p>
          <p>
            We retain account and billing records as needed to operate the
            service, address disputes and meet legal obligations. You can clear
            local chat data through your browser and contact us to request
            access, correction or deletion of account data, subject to
            applicable requirements. Waffo handles requests about its own
            billing records.
          </p>
          <h2>Chat data and advertising choices</h2>
          <p>
            Additional notice, 29 December 2026. We do not use your prompts,
            screenshots or replies to train our own models or build advertising
            audiences. The service providers described above process submitted
            content under their own terms. To remove saved conversations on
            this device, use Clear chats. For account data requests, email
            {support} without including private chat text.
          </p>
          <h3>Third-party advertising cookies</h3>
          <p>
            We currently serve no ads. If we enable Google AdSense, third-party
            vendors, including Google, may use cookies to serve ads based on
            your previous visits to this website or other websites. Google and
            its partners may use advertising cookies to personalize ads based on
            those visits. Ad providers may receive your IP address, browser
            identifiers and the address of the page you visit. Cookies and web
            beacons can help measure impressions, limit repeated ads and detect
            fraud, even when ads are chosen by page topic.
          </p>
          <p>
            You can turn off personalized Google ads in My Ad Center and block
            or delete third-party cookies in your browser. Where consent is
            required, we will ask before using advertising cookies and provide
            a privacy settings link to change your choices or withdraw consent.
            Declining personalized ads will not affect access to our guides.
          </p>
        </>
      )}
      {kind === "refunds" && (
        <>
          <header className={s.policyIntro}>
            <small>Updated 21 December 2026 · pathofexile2.tools</small>
            <h1>Cancellation and Refund Policy</h1>
            <p>
              Manage renewal for AI Assistant Monthly ({monthlyPlan.label}{" "}
              before applicable taxes), request a refund for a specific payment,
              or get help when paid access has not appeared.
            </p>
            <nav aria-label="Cancellation and refund sections">
              <a href="#cancel">Cancel a subscription</a>
              <a href="#request-refund">Request a refund</a>
              <a href="#refund-status">Check refund status</a>
            </nav>
          </header>
          <h2 id="cancel">Cancel a subscription</h2>
          <ol>
            <li>Sign in to the site account you used at checkout.</li>
            <li>
              Open <a rel="nofollow" href={subscriptionSection}>Account → Billing</a> and
              select <strong>Manage renewal in Waffo</strong>. You can also open
              the Buyer Portal from your Waffo receipt.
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
            Signing out or deleting your local chats leaves renewal in place.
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
