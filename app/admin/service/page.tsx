import { AdminPage, requireAdmin, number } from "../AdminPage";
import s from "../admin.module.css";
import {
  adminUsage,
  searchHealthKey,
  pauseSeconds,
  tokenBudget,
  chatHealth,
  modelTokens,
} from "../../billing/store";
import { getAIConfig } from "../../ai-config";
import { date } from "../AdminPage";
const dayMs = 86400000;
const reasons = {
  arrears: "腾讯云账户欠费，推理服务被隔离（403004）",
  package: "当前服务没有可用的免费体验包（401007）",
  billing: "供应商拒绝计费请求（402），具体原因待核实",
  quota: "当前服务免费额度耗尽（401008）",
  auth: "模型鉴权失败",
  rate: "供应商限流",
  timeout: "回答超时",
  generation: "生成失败或回答中断",
};

async function ServiceHealth() {
  const { chatModel, chatEnabled } = getAIConfig();
  if (!chatEnabled || !chatModel)
    return <p className={s.error}>未配置可用模型，暂停正式新订阅。</p>;
  const result = await Promise.all([
    chatHealth(chatModel),
    modelTokens(chatModel),
    tokenBudget(),
    chatHealth(searchHealthKey(chatModel)),
  ]).catch(() => null);
  if (!result)
    return <p className={s.error}>暂时无法读取模型监控数据，请检查数据库。</p>;
  const [health, tokens, budget, pluginHealth] = result;
  const pluginPause = pauseSeconds(pluginHealth);
  const threshold = Number(
    process.env.AI_TOKEN_WARNING_THRESHOLD ??
      (chatModel === "hy4" ? 800000 : 0),
  );
  const showWarning = threshold > 0 && tokens >= threshold;
  const timestamp = (value: string | number) =>
    new Date(Number(value)).toISOString().slice(0, 19).replace("T", " ") +
    " UTC";
  const paused =
    !!pluginPause ||
    budget.pauseSales ||
    health?.blocked ||
    !Number(health?.last_success);
  return (
    <div
      className={s.health}
      data-warning={!!paused || showWarning || budget.warning || !!pluginPause}
    >
      {pluginPause > 0 && (
        <p role="alert">
          联网搜索插件额度不足，Lite 暂停约 {Math.ceil(pluginPause / 60)}{" "}
          分钟。后续提问使用独立检索和模型，若模型单独返回额度错误将暂停生成。
        </p>
      )}
      <strong>
        {chatModel} ·{" "}
        {health?.blocked && health.reason
          ? reasons[health.reason]
          : !Number(health?.last_success)
            ? "等待首次完整回答"
            : health?.failures
              ? "近期有失败请求"
              : "最近回答成功"}
      </strong>
      <p>
        {paused
          ? "暂停正式新订阅，预算可用且服务恢复后开放。"
          : "服务状态检查通过。"}{" "}
        账单和取消续费不受影响。
      </p>
      <p>
        最近成功　
        {Number(health?.last_success)
          ? timestamp(health!.last_success)
          : "暂无"}
        <br />
        最近失败　
        {health?.last_reason
          ? reasons[health.last_reason] + " · " + timestamp(health.last_failure)
          : "暂无"}
        <br />
        连续失败 {health?.failures ?? 0} 次 · 监控以来累计失败{" "}
        {number.format(Number(health?.failure_count ?? 0))} 次
      </p>
      <p>
        本站该模型累计 {number.format(tokens)} Token
        {threshold > 0 && <> · 预警线 {number.format(threshold)}</>}
        。仅含供应商返回用量的请求，实际余额请以腾讯云控制台为准。
      </p>
      <p>
        全站 UTC 预算（含在途和未回报预留） · 今日 {number.format(budget.today)}{" "}
        / {number.format(budget.daily)} · 本月 {number.format(budget.used)} /{" "}
        {number.format(budget.monthly)}
      </p>
      {(budget.warning || budget.pauseSales) && (
        <strong role="alert">
          {budget.blocked
            ? "预算耗尽，已暂停调用及新订阅"
            : budget.pauseSales
              ? "可用预算不足 12,000 Token，暂停新订阅"
              : "已触发 " + budget.level + "% 预算预警"}
        </strong>
      )}
      <p>
        <a href="/admin/budget">查看费用与调整预算 →</a>
      </p>
      {showWarning && (
        <strong role="alert">已达到预警线，请尽快核对免费额度和有效期。</strong>
      )}
    </div>
  );
}

export const instant = false;
export const metadata = {
  title: "AI 服务状态 | Path of Exile 2",
  robots: { index: false, follow: false },
};
export default async function Page() {
  await requireAdmin();
  const usage = await adminUsage();
  const byDay = new Map<number, number>();
  for (const row of usage)
    byDay.set(row.day, (byDay.get(row.day) ?? 0) + Number(row.total_tokens));
  const maximum = Math.max(1, ...byDay.values());

  return (
    <AdminPage
      page="service"
      title="AI 服务状态"
      description="查看当前模型、联网搜索、用量限制和最近的服务异常。"
    >
      <section className={s.panel}>
        <div className={s.tabs}>
          <a href="/admin/ai-usage">查看逐条调用记录 →</a>
        </div>
        <ServiceHealth />
        <details>
          <summary>历史用量汇总（按天）</summary>
          <p>
            按 UTC 日期和模型汇总最近 30
            天的用量。统计以模型实际返回的用量为准。
          </p>
          {byDay.size > 0 && (
            <ul className={s.bars} aria-label="每日词元总量">
              {[...byDay].slice(0, 7).map(([day, amount]) => (
                <li key={day}>
                  <span>{date.format(day * dayMs)}</span>
                  <meter
                    min={0}
                    max={maximum}
                    value={amount}
                    aria-label={date.format(day * dayMs)}
                  />
                  <strong>{number.format(amount)}</strong>
                </li>
              ))}
            </ul>
          )}
          {usage.length ? (
            <div className={s.table}>
              <table>
                <thead>
                  <tr>
                    <th scope="col">日期（UTC）</th>
                    <th scope="col">模型</th>
                    <th scope="col">已计量调用次数</th>
                    <th scope="col">输入词元</th>
                    <th scope="col">输出词元</th>
                    <th scope="col">总词元</th>
                  </tr>
                </thead>
                <tbody>
                  {usage.map((row) => (
                    <tr key={row.day + ":" + row.model}>
                      <td>{date.format(row.day * dayMs)}</td>
                      <td>{row.model}</td>
                      <td>{number.format(Number(row.calls))}</td>
                      <td>{number.format(Number(row.input_tokens))}</td>
                      <td>{number.format(Number(row.output_tokens))}</td>
                      <td>{number.format(Number(row.total_tokens))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className={s.empty}>模型首次返回用量后，此处会显示记录。</p>
          )}
        </details>
      </section>
    </AdminPage>
  );
}
