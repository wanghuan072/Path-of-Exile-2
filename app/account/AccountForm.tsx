"use client";

import { usernameClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type FormEvent } from "react";
import { monthlyPlan, subscriptionSection } from "../billing/plan";
import { playerError } from "../player-language";
import styles from "./account.module.css";

const auth = createAuthClient({ plugins: [usernameClient()] });

function invalidAccountField(field: HTMLInputElement, register: boolean) {
  switch (field.name) {
    case "identifier":
      return register
        ? "Use 3–32 letters, numbers, periods, underscores, or hyphens. Start with a letter or number."
        : "Enter your username or email address.";
    case "email":
      return "Enter a valid recovery email address.";
    case "password":
      return register
        ? "Use a password with at least 15 characters."
        : "Enter your password.";
    case "confirmPassword":
      return "Re-enter your password to confirm it.";
    case "captcha":
      return "Enter the six letters or numbers shown in the image.";
    default:
      return "Check this field and try again.";
  }
}

export function PaymentStatusRefresh() {
  const router = useRouter();
  const [attempts, setAttempts] = useState(0);
  const [pending, refresh] = useTransition();

  useEffect(() => {
    if (pending || attempts >= 5) return;
    const timer = setTimeout(() => {
      setAttempts((count) => count + 1);
      refresh(() => router.refresh());
    }, 4_000);
    return () => clearTimeout(timer);
  }, [attempts, pending, router]);

  return (
    <button
      className={styles.outlineAction}
      disabled={pending}
      type="button"
      onClick={() => refresh(() => router.refresh())}
    >
      {pending ? "Checking payment…" : "Check payment again"}
    </button>
  );
}

function googleErrorMessage(code?: string) {
  switch (code) {
    case undefined:
      return "";
    case "access_denied":
      return "Google sign-in was canceled. You can try again or sign in with your password.";
    case "account_not_linked":
    case "unable_to_link_account":
      return "An account already uses this email. Sign in with the method you originally used.";
    case "state_not_found":
    case "state_mismatch":
    case "state_security_mismatch":
    case "no_code":
      return "This Google sign-in attempt expired or could not be verified. Start a new attempt from this page.";
    case "invalid_code":
    case "unable_to_get_user_info":
      return "We couldn’t complete the request to Google. Wait a moment and start a new Google sign-in attempt, or use your password if you have one.";
    default:
      return "Google sign-in did not complete. Please try again.";
  }
}

export function AccountForm({
  register,
  wantsPlan,
  google,
  credentials,
  oauthError,
}: {
  register: boolean;
  wantsPlan: boolean;
  google: boolean;
  credentials: boolean;
  oauthError?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [failure, fail] = useState(() => googleErrorMessage(oauthError));
  const [captcha, setCaptcha] = useState(0);
  const [captchaError, setCaptchaError] = useState(false);
  const successUrl = wantsPlan ? subscriptionSection : "/";

  function refreshCaptcha() {
    setCaptcha((current) => current + 1);
    setCaptchaError(false);
  }

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    fail("");
    try {
      await action();
    } catch (error) {
      fail(
        playerError(
          error instanceof Error ? error.message : undefined,
          "Please try again.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const invalid = Array.from(event.currentTarget.elements).find(
      (field): field is HTMLInputElement =>
        field instanceof HTMLInputElement && !field.validity.valid,
    );
    if (invalid) {
      fail(invalidAccountField(invalid, register));
      invalid.focus();
      return;
    }
    const form = new FormData(event.currentTarget);
    const identifier = String(form.get("identifier") || "").trim();
    const password = String(form.get("password") || "");
    void run(async () => {
      if (register && password !== form.get("confirmPassword")) {
        throw Error("Passwords do not match.");
      }
      if (register) {
        try {
          const { error } = await auth.signUp.email(
            {
              name: identifier,
              username: identifier,
              email: String(form.get("email") || "").trim(),
              password,
            },
            {
              headers: { "X-Exile-Captcha": String(form.get("captcha") || "") },
            },
          );
          if (error)
            throw Error(error.message || "The account could not be created.");
        } catch (error) {
          refreshCaptcha();
          throw error;
        }
      } else {
        const { error } = identifier.includes("@")
          ? await auth.signIn.email({ email: identifier, password })
          : await auth.signIn.username({ username: identifier, password });
        if (error) throw Error(error.message || "Sign-in failed.");
      }
      window.location.replace(successUrl);
    });
  }

  return (
    <>
      <h1>{register ? "Create account" : "Sign in"}</h1>
      {wantsPlan && (
        <p className={styles.muted}>
          {register ? "Create an account" : "Sign in"} to review AI Assistant
          Monthly ({monthlyPlan.label}). You can review the subscription before
          checkout. <a href="/pricing">Back to pricing</a>
        </p>
      )}
      <nav className={styles.tabs} aria-label="Account access">
        <a
          href={wantsPlan ? "/account?plan=monthly" : "/account"}
          aria-current={!register ? "page" : undefined}
        >
          Sign in
        </a>
        <a
          href={
            wantsPlan
              ? "/account?mode=register&plan=monthly"
              : "/account?mode=register"
          }
          aria-current={register ? "page" : undefined}
        >
          Create account
        </a>
      </nav>
      {!credentials && (
        <p className={styles.muted}>Account sign-in is being configured.</p>
      )}
      <form className={styles.form} onSubmit={submit} noValidate>
        <div className={styles.field}>
          <label>
            {register ? "Username" : "Username or email address"}
            <input
              name="identifier"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              aria-describedby={register ? "username-hint" : undefined}
              minLength={register ? 3 : undefined}
              maxLength={register ? 32 : 254}
              pattern={
                register ? "[A-Za-z0-9][A-Za-z0-9_.\\-]{2,31}" : undefined
              }
              required
              disabled={!credentials || busy}
            />
          </label>
          {register && (
            <small id="username-hint">
              3–32 characters. Start with a letter or number.
            </small>
          )}
        </div>
        {register && (
          <label>
            Recovery email
            <input
              type="email"
              name="email"
              autoComplete="email"
              maxLength={254}
              required
              disabled={!credentials || busy}
            />
          </label>
        )}
        <div className={styles.field}>
          <label>
            Password
            <input
              name="password"
              type="password"
              aria-describedby={register ? "password-hint" : undefined}
              autoComplete={register ? "new-password" : "current-password"}
              minLength={register ? 15 : undefined}
              maxLength={128}
              required
              disabled={!credentials || busy}
            />
          </label>
          {register && (
            <small id="password-hint">Use at least 15 characters.</small>
          )}
        </div>
        {register && (
          <>
            <label>
              Confirm password
              <input
                name="confirmPassword"
                type="password"
                autoComplete="new-password"
                minLength={15}
                maxLength={128}
                required
                disabled={!credentials || busy}
              />
            </label>
            {credentials && (
              <fieldset className={styles.captchaField}>
                <legend>Image verification</legend>
                <div className={styles.captchaRow}>
                  {/* The current challenge comes from a private, uncacheable auth endpoint. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    key={captcha}
                    src={`/api/auth/registration-captcha?v=${captcha}`}
                    width={200}
                    height={62}
                    alt="Six-character verification code"
                    onError={() => setCaptchaError(true)}
                  />
                  <button
                    type="button"
                    className={styles.refresh}
                    onClick={refreshCaptcha}
                    disabled={busy}
                  >
                    New code
                  </button>
                </div>
                {captchaError && (
                  <p className={styles.error} role="status">
                    The image could not load. Select New code.
                  </p>
                )}
                <label>
                  Code in the image
                  <input
                    key={captcha}
                    name="captcha"
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    minLength={6}
                    maxLength={6}
                    pattern="[A-Za-z0-9]{6}"
                    required
                    disabled={busy || captchaError}
                  />
                </label>
              </fieldset>
            )}
          </>
        )}
        {failure && (
          <p className={styles.error} role="alert">
            {failure}
          </p>
        )}
        <button
          className={styles.action}
          disabled={!credentials || busy || (register && captchaError)}
        >
          {busy ? "Please wait…" : register ? "Create account" : "Sign in"}
        </button>
      </form>
      <button
        className={styles.google}
        type="button"
        disabled={!google || busy}
        onClick={() =>
          void run(async () => {
            const returnTo = new URL("/account", window.location.origin);
            if (register) returnTo.searchParams.set("mode", "register");
            if (wantsPlan) returnTo.searchParams.set("plan", "monthly");
            const { error } = await auth.signIn.social({
              provider: "google",
              callbackURL: successUrl,
              errorCallbackURL: returnTo.pathname + returnTo.search,
            });
            if (error)
              throw Error(error.message || "Google sign-in could not start.");
          })
        }
      >
        Continue with Google
      </button>
      <p className={styles.muted}>
        This account is for an independent fan site. By creating one you agree to the{" "}
        <a href="/legal/terms-of-service">Terms of Service</a> and{" "}
        <a href="/legal/acceptable-use-policy">Acceptable Use Policy</a>. See our{" "}
        <a href="/legal/privacy-policy">Privacy Policy</a>.
      </p>
    </>
  );
}

export function ProfileForm({ email, name }: { email: string; name: string }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [failure, setFailure] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const updatedName = String(
      new FormData(event.currentTarget).get("name") ?? "",
    ).trim();
    if (!updatedName || updatedName.length > 64) {
      setFailure(true);
      setNotice("Enter a display name between 1 and 64 characters.");
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      const { error } = await auth.updateUser({ name: updatedName });
      if (error) throw Error();
      window.location.reload();
    } catch {
      setFailure(true);
      setNotice("Could not save your display name. Please try again.");
      setBusy(false);
    }
  }

  return (
    <form className={styles.profileForm} onSubmit={save} noValidate>
      <label>
        Email
        <input value={email} readOnly type="email" />
      </label>
      <label>
        Display name
        <input
          name="name"
          defaultValue={name}
          required
          maxLength={64}
          autoComplete="nickname"
        />
      </label>
      <button className={styles.action} disabled={busy}>
        {busy ? "Saving…" : "Save changes"}
      </button>
      {notice && <p role={failure ? "alert" : "status"}>{notice}</p>}
    </form>
  );
}

export function SignOut({ className = styles.google }: { className?: string }) {
  const [busy, setBusy] = useState(false);
  const [failure, fail] = useState("");
  return (
    <>
      <button
        className={className}
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          fail("");
          try {
            const { error } = await auth.signOut();
            if (error) throw Error();
            window.location.assign("/account");
          } catch {
            fail("Sign-out failed. Please try again.");
            setBusy(false);
          }
        }}
      >
        Sign out
      </button>
      {failure && (
        <p className={styles.error} role="alert">
          {failure}
        </p>
      )}
    </>
  );
}
