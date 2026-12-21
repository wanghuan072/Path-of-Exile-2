import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { betterAuth } from "better-auth";
import { username } from "better-auth/plugins";
import { registrationCaptcha } from "./registration-captcha";
import { postgresPool } from "../postgres";

export function authAvailability() {
  const ready = (process.env.BETTER_AUTH_SECRET?.length ?? 0) >= 32;
  return {
    google:
      ready &&
      Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    credentials: ready,
  };
}

export function getAuthBaseURL() {
  return (
    process.env.BETTER_AUTH_URL ||
    process.env.SITE_URL ||
    "http://localhost:3000"
  );
}

function sqliteAuthDatabase() {
  const path = process.env.AUTH_DB_PATH || ".local/auth.sqlite";
  const databasePath = resolve(/* turbopackIgnore: true */ path);
  if (path !== ":memory:")
    mkdirSync(dirname(databasePath), { recursive: true });
  const database = new DatabaseSync(path === ":memory:" ? path : databasePath);
  database.exec(
    "PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;",
  );
  return database;
}

function createAuth(secret: string) {
  const { google } = authAvailability();
  const baseURL = getAuthBaseURL();
  return betterAuth({
    appName: "Path of Exile 2",
    baseURL,
    secret,
    database: postgresPool() ?? sqliteAuthDatabase(),
    user: {
      additionalFields: {
        role: {
          type: "string",
          required: true,
          defaultValue: "player",
          input: false,
        },
      },
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      customRules: { "/registration-captcha": { window: 60, max: 12 } },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 15,
      maxPasswordLength: 128,
      requireEmailVerification: false,
    },
    account: { accountLinking: { enabled: false } },
    socialProviders: google
      ? {
          google: {
            clientId: process.env.GOOGLE_CLIENT_ID!,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
          },
        }
      : {},
    onAPIError: { errorURL: "/account" },
    disabledPaths: [
      "/request-password-reset",
      "/reset-password",
      "/send-verification-email",
      "/verify-email",
    ],
    plugins: [
      username({
        maxUsernameLength: 32,
        usernameValidator: (value) => /^[a-z0-9][a-z0-9_.-]*$/i.test(value),
      }),
      registrationCaptcha(secret, new URL(baseURL).protocol === "https:"),
    ],
  });
}

let auth: ReturnType<typeof createAuth> | undefined;
export function getAuth() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32) return undefined;
  return (auth ??= createAuth(secret));
}
