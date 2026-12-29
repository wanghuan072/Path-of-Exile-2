import { BillingPage } from "../BillingPages";
import s from "../site.module.css";
import { dailyLimit } from "../billing/plan";
const email = "support@pathofexile2.tools";
const contact = <a href={"mailto:" + email}>{email}</a>;
export function TextPage({ path }: { path: string }) {
  if (path === "/legal/privacy-policy") return <BillingPage kind="privacy" />;
  if (path === "/legal/terms-of-service") return <BillingPage kind="terms" />;
  if (path === "/legal/acceptable-use-policy")
    return (
      <article className={s.panel + " " + s.policy}>
        <header className={s.policyIntro}>
          <small>Updated 21 December 2026 · pathofexile2.tools</small>
          <h1>Acceptable Use Policy</h1>
          <p>
            These rules apply to everyone using this independent Path of Exile 2
            website, including visitors, free accounts and monthly subscribers.
          </p>
          <nav aria-label="Usage rules">
            <a href="#personal">Personal use</a>
            <a href="#safety">Account safety</a>
            <a href="#review">Report an issue</a>
          </nav>
        </header>
        <h2 id="personal">Planning your own character</h2>
        <p>
          Use the guides, database and assistant to compare gear, plan passives
          and understand encounters. You can share a link to a guide or your
          exported skill tree. A monthly subscription removes the daily question
          cap for one person. It gives no rights to resell access, run a public
          bot, pool logins or provide an API to others.
        </p>
        <h2>Keeping play fair</h2>
        <p>
          Do not use the site to automate gameplay, evade anti-cheat
          protections, exploit vulnerabilities or arrange real-money trades for
          items, currency, accounts or boosting. We cannot log into your game
          account, deliver an item or complete a boss encounter for you.
        </p>
        <h2 id="safety">Protecting accounts and content</h2>
        <ul>
          <li>
            Keep your login private. Do not impersonate other players, staff or
            the game publisher.
          </li>
          <li>
            Only upload material you have permission to share. Crop out account
            names, private messages and payment information.
          </li>
          <li>
            Do not submit unlawful, abusive, sexually exploitative or
            threatening content, malware or other people’s private data.
          </li>
          <li>
            Do not bypass limits with extra accounts, scrape in bulk, probe
            private systems or interfere with other players’ access.
          </li>
        </ul>
        <h2 id="review">Reports and account review</h2>
        <p>
          We may remove offending content or restrict accounts to protect other
          users and investigate abuse. To report a problem or appeal a
          restriction, email {contact} with a page address, approximate time and
          a short explanation. Do not send login codes.
        </p>
        <p>
          See the <a href="/legal/terms-of-service">Terms of Service</a> and{" "}
          <a href="/refunds">cancellation and refund policy</a> for subscription
          rights.
        </p>
      </article>
    );
  if (path === "/legal/ai-disclaimer")
    return (
      <article className={s.panel + " " + s.policy}>
        <header className={s.policyIntro}>
          <small>Updated 21 December 2026 · pathofexile2.tools</small>
          <h1>AI Disclaimer</h1>
          <p>
            The assistant generates answers and follow-up questions for Path of
            Exile 2 players. Grinding Gear
            Games does not review or endorse its replies.
          </p>
          <nav aria-label="AI guidance">
            <a href="#check">Check an answer</a>
            <a href="#data">What you share</a>
            <a href="#availability">Availability</a>
          </nav>
        </header>
        <h2 id="check">Before you spend currency or refund points</h2>
        <p>
          A confident answer can still be wrong. Include your league, current
          act and main skill. Confirm requirements in the game client,
          especially after a patch. A compatible support can still be a poor fit
          for the way you deal damage.
        </p>
        <ul>
          <li>
            For crafting, check the base type, item level and existing modifiers
            before using currency.
          </li>
          <li>
            For trades, compare current listings in your league. A historical
            exchange rate or equipment estimate cannot guarantee a sale.
          </li>
          <li>
            For bosses, verify the encounter and difficulty. A possible drop is
            never a promise that your run will yield it.
          </li>
        </ul>
        <h2 id="data">What the assistant can see</h2>
        <p>
          The assistant cannot inspect your game account or change your
          character. Waffo checks text prompts before generation. We screen replies, suggested questions and extracted item stats locally and with Waffo before displaying them. Your question, relevant conversation context and details
          you choose to share may be processed by Tencent Cloud in Guangzhou,
          China. Keep passwords and personal messages out of prompts and
          screenshots. Read more about{" "}
          <a href="/legal/privacy-policy#ai">AI data processing</a>.
        </p>
        <h2 id="availability">Access and interruptions</h2>
        <p>
          Monthly removes the daily question limit. It does not guarantee
          response times, accuracy or uninterrupted access. Provider limits,
          maintenance and network failures may interrupt replies. You can still
          use the <a href="/database">database</a> and{" "}
          <a href="/skill-tree">passive tree</a> independently of the model.
        </p>
        <h2>Report an incorrect answer</h2>
        <p>
          Email {contact} with the game version and a short excerpt showing the
          problem. For missing paid access, include the order ID and see{" "}
          <a href="/refunds">billing help</a>.
        </p>
      </article>
    );
  return (
    <article className={s.panel + " " + s.policy}>
      {path === "/legal/about-us" ? (
        <>
          <h1>About pathofexile2.tools</h1>
          <p>
            Path of Exile 2 is the name of this independent website at
            pathofexile2.tools. An individual in China runs the site for the
            moments when you have a question mid-run and want to get back to
            Wraeclast quickly.
          </p>
          <h2>Planning a character</h2>
          <p>
            Start with a skill you enjoy or a class that suits how you play. Our
            build guides show how equipment and skills change through the
            campaign. The passive tree lets you try a route, split points
            between weapon sets and save a plan before spending points in the
            game.
          </p>
          <h2>Checking gear and encounters</h2>
          <p>
            Look up an item base before crafting, compare a support with your
            main skill or check which boss to fight for a reward. When a guide
            lists a piece of equipment, pay attention to the stats that make it
            useful. A rare item you already own may do the job.
          </p>
          <h2>How we handle changes</h2>
          <p>
            Game updates can change a skill, reward or drop condition. Check the
            version on a build before trading for expensive gear. The assistant
            can explain choices, but it can make mistakes. For a more useful
            answer, include your class, main skill, current act and the problem
            you want to solve.
          </p>
          <h2>Free tools and optional membership</h2>
          <p>
            Guides, the database and the passive tree are open to everyone. Sign
            in for {dailyLimit} free AI questions each day. The optional{" "}
            <a href="/pricing">monthly plan</a> covers unlimited personal
            questions. Read the <a href="/legal/ai-disclaimer">AI disclaimer</a>{" "}
            before relying on an answer.
          </p>
          <h2>Independence and corrections</h2>
          <p>
            Grinding Gear Games does not operate or endorse this site. A
            subscription pays for access to the assistant and grants no in-game
            items or benefits. If something looks wrong, email {contact} with
            the page address and the game version you played.
          </p>
          <h2>How we check game information</h2>
          <p>
            Our equipment and passive tools use community game data from
            RePoE. We track changes in the game’s patch notes and use completed
            Currency Exchange trades for market estimates. A price on the site
            is a record of past trades, not an offer. When an item differs from
            our listing, check the league and the wording on your own copy.
            A cropped tooltip sent to {contact} helps us check the difference.
          </p>
        </>
      ) : path === "/legal/contact-us" ? (
        <>
          <h1>Contact Us</h1>
          <p>
            This mailbox reaches the individual operator of pathofexile2.tools
            in China. We handle questions about this independent Path of Exile 2
            website.
          </p>
          <p>
            Email {contact} for help with pathofexile2.tools. Tell us what you
            were trying to do, what happened instead and which page you were on.
          </p>
          <h2>Sign-in and account access</h2>
          <p>
            Include the sign-in method you used, the approximate time of the
            problem and the error message. If possible, write from the email
            address associated with the account. Never send passwords,
            verification codes, session cookies or recovery links.
          </p>
          <h2>Payments and subscriptions</h2>
          <p>
            For a missing subscription, duplicate payment or refund request,
            include the order ID, payment date, amount and currency. You can
            find your payment history under Billing. Do not include a full card
            number, security code or an unedited bank statement.
          </p>
          <p>
            For a refund decision, follow the steps in our{" "}
            <a href="/refunds">refund policy</a>. To raise a complaint about the
            website, include “Complaint” in your subject, describe what went
            wrong and tell us what outcome you are seeking. Keep replies in one
            email thread.
          </p>
          <h2>Report a site issue or game change</h2>
          <p>
            For display problems, include the browser, device and steps that
            reproduce the issue. For an incorrect drop, item stat or quest
            reward, include the exact in-game name, patch and league. Remove
            personal details from any screenshots.
          </p>
          <h2>Privacy and rights requests</h2>
          <p>
            Use “Privacy” or “Copyright” in the subject line and identify the
            account or page concerned. We may ask for information needed to
            confirm your identity or authority. For a game account, lost
            character or in-game purchase, contact Grinding Gear Games directly.
            We cannot access your game account.
          </p>
        </>
      ) : (
        <>
          <h1>Copyright Notice</h1>
          <p>
            This notice explains how original writing, site design and game
            materials are used on pathofexile2.tools, an independent website.
          </p>
          <h2>Game artwork and names</h2>
          <p>
            Path of Exile, Path of Exile 2 and associated game names, icons,
            illustrations, screenshots and other game materials belong to
            Grinding Gear Games or their respective rights holders. Their
            appearance here helps players identify the items, skills and
            encounters discussed on each page. No affiliation or endorsement is
            implied.
          </p>
          <h2>Original material and reuse</h2>
          <p>
            Rights in original guides, editorial text, branding and site design
            remain with their respective creators. You are welcome to link to
            public pages. For permission to republish original content beyond
            the uses allowed by applicable law, email {contact} and describe the
            material and intended use. We cannot grant permission for assets
            owned by others.
          </p>
          <h2>Reporting a concern</h2>
          <p>
            If you own rights in material displayed here or act for the owner,
            send {contact} the exact page URL, a description of the work, the
            part you believe is affected and a way to reach you. Include your
            name, your relationship to the work and any details that help us
            identify the original.
          </p>
          <h2>Review and corrections</h2>
          <p>
            We review the identified material and may request clarification,
            correct an attribution, restrict access or remove content as
            appropriate. Please avoid sending unrelated personal information or
            confidential documents.
          </p>
        </>
      )}
    </article>
  );
}
