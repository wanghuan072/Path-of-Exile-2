import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AdminPage, requireAdmin, number } from "../AdminPage";
import { budgetReport, updateBudget } from "../../billing/store";
import { billingUser } from "../../billing/waffo";
import s from "../admin.module.css";
import b from "./budget.module.css";
import BudgetForm from "./BudgetForm";

export const instant = false;
export const metadata = {
  title: "预算管理 | Path of Exile 2",
  robots: { index: false, follow: false },
};
const currency = new Intl.NumberFormat("zh-CN", {
  style: "currency",
  currency: "CNY",
  maximumFractionDigits: 4,
});
async function save(_previous: string, form: FormData) {
  "use server";
  const auth = await requireAdmin();
  const user = await billingUser(await headers());
  const actor =
    user && (await (await auth.$context).internalAdapter.findUserById(user.id));
  if (!actor || !("role" in actor) || actor.role !== "superadmin")
    redirect("/admin");
  const [daily, monthly, rev] = ["daily", "monthly", "revision"].map((key) => {
    const raw = form.get(key);
    return typeof raw === "string" && /^\d{1,10}$/.test(raw)
      ? Number(raw)
      : NaN;
  });
  if (
    ![daily, monthly, rev].every(Number.isSafeInteger) ||
    daily < 1 ||
    monthly < daily ||
    monthly > 1000000000
  )
    return "请输入正整数。月限额不能低于日限额，也不能超过 10 亿。";
  try {
    if (!(await updateBudget(daily, monthly, rev)))
      return "设置已在其他窗口修改，请刷新页面后再保存。";
  } catch {
    return "保存失败，请刷新核对当前限额。";
  }
  redirect("/admin/budget?saved=1");
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  await requireAdmin();
  const report = await budgetReport().catch(() => null);
  const saved = (await searchParams).saved === "1";
  return (
    <AdminPage
      page="budget"
      title="预算管理"
      description="全站所有账号和模型共享额度。按 UTC 结算，北京时间每日 08:00、每月 1 日 08:00 重置。"
      extra={<a href="/admin/budget">刷新用量 ↻</a>}
    >
      {!report ? (
        <p className={s.error}>暂时无法读取预算，请稍后刷新。</p>
      ) : (
        <>
          {saved && (
            <p className={s.health} role="status">
              预算已保存，新请求立即使用下方限额。
            </p>
          )}
          {(report.warning || report.pauseSales) && (
            <div className={s.health} data-warning="true" role="alert">
              {report.blocked
                ? "预算已耗尽，暂停新调用和新订阅。"
                : report.pauseSales
                  ? "剩余不足 12,000 Token，暂停新订阅，部分提问可能无法预留用量。"
                  : "已触发 " +
                    report.level +
                    "% 预警。请核对用量与费用，接近上限时大请求可能提前受限。"}
            </div>
          )}
          <div className={b.grid}>
            {report.periods.map((p, i) => {
              const title = i ? "本月" : "今日";
              const percent = Math.floor((1000 * p.used) / p.limit) / 10;
              return (
                <section key={title} className={s.panel} data-level={p.level}>
                  <div className={b.row}>
                    <h2>{title}用量</h2>
                    <strong>
                      {p.level === 100
                        ? "已达上限"
                        : p.level
                          ? p.level + "% 预警"
                          : "正常"}{" "}
                      · {percent}%
                    </strong>
                  </div>
                  <progress
                    aria-label={title + "预算使用率"}
                    max={p.limit}
                    value={Math.min(p.used, p.limit)}
                  />
                  <div className={b.row}>
                    <span>已占用 {number.format(p.used)}</span>
                    <span>上限 {number.format(p.limit)}</span>
                  </div>
                  <dl>
                    <dt>剩余 Token</dt>
                    <dd>{number.format(p.remaining)}</dd>
                    <dt>已预留（计入占用）</dt>
                    <dd>{number.format(p.held)}</dd>
                    <dt>可计价 Token</dt>
                    <dd>{number.format(p.priced)}</dd>
                    <dt>已用预估费用</dt>
                    <dd>
                      {p.priced
                        ? currency.format(p.cost)
                        : p.used
                          ? "暂无数据"
                          : "¥0.00"}
                    </dd>
                    <dt>用满限额预计费用</dt>
                    <dd>
                      {p.forecast == null
                        ? "暂无数据"
                        : currency.format(p.forecast)}
                    </dd>
                  </dl>
                </section>
              );
            })}
          </div>
          <p className={b.note}>
            费用按近 30
            天内属于本周期的可计价调用明细估算，用满费用按同一平均单价推算。未计入预留、缺失明细和搜索费用，未扣免费额度。模型和输入输出比例会影响实际费用，以腾讯云账单为准。{" "}
            <a href="/admin/ai-usage">核对调用记录 →</a>
          </p>
          <section className={s.panel}>
            <h2>调整限额</h2>
            <p>
              达到 80%、90%、95%
              时在管理首页和本页预警。超出任一限额的请求会被拦截。调整限额不会清空已用量，提高限额可能增加费用。
            </p>
            <BudgetForm
              key={report.revision}
              save={save}
              daily={report.daily}
              monthly={report.monthly}
              revision={report.revision}
            />
            <small>
              {report.updated
                ? "上次更新 " +
                  new Date(report.updated).toLocaleString("zh-CN", {
                    timeZone: "Asia/Shanghai",
                  }) +
                  "（北京时间）"
                : "当前使用站点默认限额"}
            </small>
          </section>
        </>
      )}
    </AdminPage>
  );
}
