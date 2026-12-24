import { headers } from "next/headers";
import { getSessionCookie } from "better-auth/cookies";
import { redirect } from "next/navigation";
import { getAuth } from "../auth/server";
import { ShieldCheck } from "lucide-react";
import { AdminNav, type AdminSection } from "./AdminNav";
import { AdminSignOut } from "./AdminLogin";
import s from "./admin.module.css";
import type { ReactNode } from "react";

export async function adminSession() {
  const h = await headers();
  const auth = getSessionCookie(h) ? getAuth() : undefined;
  const session = await auth?.api.getSession({ headers: h });
  return {
    auth: session?.user.role === "superadmin" ? auth : undefined,
    hasSession: Boolean(session),
  };
}
export async function requireAdmin() {
  const { auth } = await adminSession();
  if (!auth) redirect("/admin");
  return auth;
}
export const date = new Intl.DateTimeFormat("zh-CN", {
  dateStyle: "medium",
  timeZone: "UTC",
});
export const number = new Intl.NumberFormat("zh-CN");
export function AdminPage({
  page,
  title,
  description,
  children,
  extra,
}: {
  page: AdminSection;
  title: string;
  description: string;
  children: ReactNode;
  extra?: ReactNode;
}) {
  return (
    <main className={s.dashboard} lang="zh-CN">
      <header className={s.header}>
        <a className={s.brand} href="/">
          <ShieldCheck size={23} /> Path of Exile 2
        </a>
        <AdminSignOut />
      </header>
      <div className={s.workspace}>
        <AdminNav page={page} />
        <div className={s.content}>
          <section className={s.hero}>
            <div>
              <h1>{title}</h1>
              <p>{description}</p>
            </div>
            {extra}
          </section>
          {children}
        </div>
      </div>
    </main>
  );
}
