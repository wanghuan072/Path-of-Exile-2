"use client";

import { useActionState } from "react";
import b from "./budget.module.css";
export default function BudgetForm({
  save,
  daily,
  monthly,
  revision,
}: {
  save: (previous: string, form: FormData) => Promise<string>;
  daily: number;
  monthly: number;
  revision: number;
}) {
  const [message, action, pending] = useActionState(save, "");
  return (
    <form
      className={b.form}
      action={action}
      onSubmit={(event) => {
        const data = new FormData(event.currentTarget);
        const d = Number(data.get("daily")),
          m = Number(data.get("monthly"));
        if (m < d) {
          event.preventDefault();
          window.alert("月限额不能低于日限额。");
          return;
        }
        if (
          !window.confirm(
            "确认全站新限额？每日 " +
              d.toLocaleString("zh-CN") +
              "，每月 " +
              m.toLocaleString("zh-CN") +
              " Token。保存后立即生效。",
          )
        )
          event.preventDefault();
      }}
    >
      <input type="hidden" name="revision" value={revision} />
      <label>
        每日 Token 上限
        <input
          name="daily"
          type="number"
          inputMode="numeric"
          defaultValue={daily}
          min="1"
          max="1000000000"
          required
        />
      </label>
      <label>
        每月 Token 上限
        <input
          name="monthly"
          type="number"
          inputMode="numeric"
          defaultValue={monthly}
          min="1"
          max="1000000000"
          required
        />
      </label>
      <button disabled={pending}>{pending ? "正在保存…" : "保存预算"}</button>
      {message && <span role="alert">{message}</span>}
    </form>
  );
}
