import { headers } from "next/headers";
import { getSessionCookie } from "better-auth/cookies";
import { getAuth } from "./server";
import { SignOut } from "../account/AccountForm";
import { subscriptionFor } from "../billing/waffo";
import s from "../site.module.css";

export async function AccountLink({ className }: { className: string }) {
  const requestHeaders = await headers();
  const auth = getSessionCookie(requestHeaders) ? getAuth() : undefined;
  const session = auth
    ? await auth.api.getSession({ headers: requestHeaders }).catch(() => null)
    : null;
  if (!session)
    return (
      <a className={className} href="/account">
        Sign in
      </a>
    );
  const name = session.user.name || session.user.username || "Player";
  return (
    <details className={s.userMenu}>
      <summary title={name} aria-label={`Account menu for ${name}`}>
        {Array.from(name.trim())[0]?.toUpperCase() || "E"}
      </summary>
      <div>
        <strong>{name}</strong>
        <small>
          {(await subscriptionFor(session.user.id))
            ? "Exile AI Monthly"
            : "Free plan"}
        </small>
        <a href="/account">Profile</a>
        <a href="/account?view=billing">Billing</a>
        <SignOut className={s.menuSignOut} />
      </div>
    </details>
  );
}
