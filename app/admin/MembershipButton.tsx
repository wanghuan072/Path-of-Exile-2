"use client";
import { useRef, useState } from "react";
import { Crown, X } from "lucide-react";
import s from "./admin.module.css";

export function MembershipButton({
  userId,
  name,
  email,
  grantId,
  mode,
}: {
  userId: string;
  name: string;
  email: string;
  grantId?: string;
  mode?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const action = grantId ? "撤销手动会员" : "手动开通会员";
  return (
    <>
      <button
        type="button"
        className={s.grantButton}
        data-revoke={!!grantId}
        onClick={() => {
          setError("");
          dialog.current?.showModal();
        }}
      >
        {!grantId && <Crown size={15} />} {grantId ? "撤销授权" : "开通会员"}
      </button>
      <dialog
        ref={dialog}
        className={s.grantDialog}
        aria-label={action}
        onCancel={(e) => {
          if (pending) e.preventDefault();
        }}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (pending) return;
            const days = Number(new FormData(e.currentTarget).get("days"));
            setPending(true);
            setError("");
            try {
              const res = await fetch("/api/admin/membership", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(
                  grantId
                    ? { action: "revoke", userId, grantId }
                    : { action: "grant", userId, days },
                ),
              });
              if (res.status === 204) {
                window.location.reload();
                return;
              }
              setError(
                res.status === 403
                  ? "请检查管理员登录状态。"
                  : res.status === 409
                    ? "已有有效权益或记录发生变化，请刷新后核对。"
                    : "未能保存，请刷新核对该账号。",
              );
            } catch {
              setError("网络异常，请刷新核对会员状态。");
            } finally {
              setPending(false);
            }
          }}
        >
          <header>
            <strong>{action}</strong>
            <button
              type="button"
              aria-label="关闭"
              disabled={pending}
              onClick={() => dialog.current?.close()}
            >
              <X size={18} />
            </button>
          </header>
          <p>
            <b>{name}</b>
            <br />
            {email}
            <br />
            <small>账号 ID　{userId}</small>
          </p>
          {!grantId && (
            <label>
              有效天数（1–365 天）
              <input
                type="number"
                name="days"
                min={1}
                max={365}
                step={1}
                defaultValue={30}
                required
              />
            </label>
          )}
          <p>
            {mode === "test"
              ? "测试环境"
              : mode === "prod"
                ? "正式环境"
                : "当前环境"}{" "}
            ·{" "}
            {grantId
              ? "立即收回本次手动开通的权益，不会取消付费订阅或发起退款。"
              : "确认后立即享有不限次数的 AI 问答，不扣款、不自动续费。到期后自动失效。"}
          </p>
          {error && <p role="alert">{error}</p>}
          <footer>
            <button
              type="button"
              disabled={pending}
              onClick={() => dialog.current?.close()}
            >
              取消
            </button>
            <button
              type="submit"
              disabled={pending}
              className={s.grantButton}
              data-revoke={!!grantId}
            >
              {pending ? "正在处理…" : grantId ? "确认撤销" : "确认开通"}
            </button>
          </footer>
        </form>
      </dialog>
    </>
  );
}
