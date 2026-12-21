import nextEnv from "@next/env";
import { getMigrations } from "better-auth/db/migration";
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, next) {
    return next(
      ["./registration-captcha", "../postgres", "./plan"].includes(specifier) &&
        context.parentURL?.includes("/app/")
        ? `${specifier}.ts`
        : specifier,
      context,
    );
  },
});
nextEnv.loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");
const { getAuth } = await import("../app/auth/server.ts");
const { initializeBilling } = await import("../app/billing/store.ts");
const { postgresPool } = await import("../app/postgres.ts");
const auth = getAuth();
if (!auth)
  throw Error("Set BETTER_AUTH_SECRET before migrating the account database.");
try {
  const { runMigrations } = await getMigrations(auth.options);
  await runMigrations();
  await initializeBilling();
  const password = process.env.ADMIN_BOOTSTRAP_HASH;
  if (password) {
    if (!/^[0-9a-f]{32}:[0-9a-f]{128}$/.test(password))
      throw Error("Expected a Better Auth password hash.");
    const { adapter, internalAdapter } = await auth.$context;
    const existing = await adapter.findOne({
      model: "user",
      where: [{ field: "username", value: "admin" }],
    });
    if (existing && existing.role !== "superadmin")
      throw Error("The admin username is already in use.");
    const admin =
      existing ??
      (await internalAdapter.createUser({
        name: "Super Administrator",
        username: "admin",
        displayUsername: "admin",
        email: "admin@exile-ai.invalid",
        emailVerified: false,
        role: "superadmin",
      }));
    if (
      !(await internalAdapter.findAccounts(admin.id)).some(
        (account) => account.providerId === "credential",
      )
    ) {
      await internalAdapter.linkAccount({
        providerId: "credential",
        accountId: admin.id,
        userId: admin.id,
        password,
      });
    }
    console.log("Super administrator is ready.");
  }
  console.log("Account, billing and AI usage tables are ready.");
} finally {
  await postgresPool()?.end();
}
