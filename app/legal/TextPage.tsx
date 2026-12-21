import { BillingPage } from "../BillingPages";
import s from "../site.module.css";
const email = "support@pathofexile2.tools";
const contact = <a href={"mailto:" + email}>{email}</a>;
export function TextPage({ path }: { path: string }) {
  if (path === "/legal/privacy-policy") return <BillingPage kind="privacy" />;
  if (path === "/legal/terms-of-service") return <BillingPage kind="terms" />;
  return (
    <article className={s.panel + " " + s.policy}>
      {path === "/legal/about-us" ? (
        <>
          <h1>About Exile AI</h1>
          <p>
            Exile AI is an independent Path of Exile 2 fan site. We built it for
            the moments when you have a question mid-run and want to get back to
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
          <h2>Independence and corrections</h2>
          <p>
            Grinding Gear Games does not operate or endorse this site. A
            subscription pays for access to the assistant and grants no in-game
            items or benefits. If something looks wrong, email {contact} with
            the page address and the game version you played.
          </p>
        </>
      ) : path === "/legal/contact-us" ? (
        <>
          <h1>Contact Exile AI</h1>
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
          <h1>Exile AI Copyright</h1>
          <p>
            This notice explains how original writing, site design and game
            materials are used on pathofexile2.tools, an independent fan site.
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
