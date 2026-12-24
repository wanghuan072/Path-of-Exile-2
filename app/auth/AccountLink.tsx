import { headers } from "next/headers";
import { Crown } from "lucide-react";
import { getSessionCookie } from "better-auth/cookies";
import { getAuth } from "./server";
import { SignOut } from "../account/AccountForm";
import { hasReviewAccess, subscriptionFor } from "../billing/waffo";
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
  const subscription = await subscriptionFor(session.user.id);
  const member = Boolean(subscription) || await hasReviewAccess(session.user);
  const manual = subscription?.state === "manual";
  const plan = manual ? "Complimentary access" : "AI Assistant Monthly";
  const label = member ? `${name} · ${plan}` : name;
  return (
    <details className={s.userMenu} data-member={member}>
      <summary title={label} aria-label={`Account menu for ${label}`}>
        {Array.from(name.trim())[0]?.toUpperCase() || "E"}
        {member && (
          <span className={s.memberCrown} aria-hidden="true">
            <Crown size={13} strokeWidth={2} fill="currentColor" />
          </span>
        )}
      </summary>
      <div>
        <strong>{name}</strong>
        {member ? (
          <div className={s.memberPlan}>
            <span>
              <Crown size={16} aria-hidden="true" />
              {plan}
            </span>
            <small>Unlimited AI questions</small>
            {(manual || subscription?.state === "canceling") && (
              <small>
                Access ends{" "}
                {new Intl.DateTimeFormat("en", {
                  dateStyle: "medium",
                  timeZone: "UTC",
                }).format(subscription.expiresAt)}{" "}
                UTC
              </small>
            )}
            {subscription?.state === "past_due" && (
              <small>Payment needs attention</small>
            )}
          </div>
        ) : (
          <small>Free plan</small>
        )}
        <a href="/account">Profile</a>
        <a href="/account?view=billing">Billing</a>
        <SignOut className={s.menuSignOut} />
      </div>
    </details>
  );
}
