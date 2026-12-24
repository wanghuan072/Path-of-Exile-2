"use client";

import { createAuthClient } from "better-auth/react";
import { usernameClient } from "better-auth/client/plugins";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import s from "./admin.module.css";

const auth = createAuthClient({ plugins: [usernameClient()] });

export function AdminLogin({ hasSession }: { hasSession: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setFailure("");
    try {
      const { error } = await auth.signIn.username({
        username: String(data.get("username") ?? "").trim(),
        password: String(data.get("password") ?? ""),
      });
      if (error) {
        setFailure(
          error.status === 429
            ? "尝试次数过多，请稍后再试。"
            : "用户名或密码错误。",
        );
        return;
      }
      router.refresh();
    } catch {
      setFailure("暂时无法连接，请稍后再试。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className={s.loginForm} onSubmit={submit}>
      {hasSession && <p role="status">当前账号没有管理员权限。</p>}
      <label>
        用户名
        <input name="username" autoComplete="username" required />
      </label>
      <label>
        密码
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </label>
      {failure && (
        <p className={s.error} role="alert">
          {failure}
        </p>
      )}
      <button disabled={busy}>{busy ? "登录中…" : "登录"}</button>
    </form>
  );
}

export function AdminSignOut() {
  const router = useRouter();
  const [failure, setFailure] = useState(false);
  return (
    <div>
      <button
        className={s.signOut}
        type="button"
        onClick={async () => {
          try {
            const { error } = await auth.signOut();
            if (error) throw Error();
            router.refresh();
          } catch {
            setFailure(true);
          }
        }}
      >
        退出登录
      </button>
      {failure && (
        <p className={s.error} role="alert">
          退出失败，请重试。
        </p>
      )}
    </div>
  );
}

export function LegacySection() {
  useEffect(() => {
    const routes = new Map([
      ["#users", "/admin/users"],
      ["#members", "/admin/members"],
      ["#quality", "/admin/quality"],
      ["#usage", "/admin/service"],
    ]);
    const go = () => {
      const url = routes.get(window.location.hash);
      if (url) window.location.replace(url);
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, []);
  return null;
}
