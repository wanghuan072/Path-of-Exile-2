import { headers } from "next/headers";
import { getSessionCookie } from "better-auth/cookies";
import { Activity, CreditCard, ShieldCheck, Users } from "lucide-react";
import { getAuth } from "../auth/server";
import { getAIConfig } from "../ai-config";
import { adminBillingStats, chatHealth, modelTokens } from "../billing/store";
import { billingConfig } from "../billing/waffo";
import { AdminLogin, AdminSignOut } from "./AdminLogin";
import s from "./admin.module.css";

export const instant = false;
export const metadata = {
  title: "管理后台 | Path of Exile 2",
  robots: { index: false, follow: false },
};

const date = new Intl.DateTimeFormat("zh-CN", {
  dateStyle: "medium",
  timeZone: "UTC",
});
const number = new Intl.NumberFormat("zh-CN");
const dayMs = 86_400_000;
const subscriptionStatus = new Map([
  ["active", "生效中"],
  ["canceling", "已取消续订"],
  ["past_due", "续费逾期"],
  ["ended", "已结束"],
]);

const reasons = {
  quota: "供应商额度或计费异常",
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
  ]).catch(() => null);
  if (!result)
    return <p className={s.error}>暂时无法读取模型监控数据，请检查数据库。</p>;
  const [health, tokens] = result;
  const threshold = Number(
    process.env.AI_TOKEN_WARNING_THRESHOLD ??
      (chatModel === "hy4" ? 800000 : 0),
  );
  const showWarning = threshold > 0 && tokens >= threshold;
  const timestamp = (value: string | number) =>
    new Date(Number(value)).toISOString().slice(0, 19).replace("T", " ") +
    " UTC";
  const paused = health?.blocked || !Number(health?.last_success);
  return (
    <div className={s.health} data-warning={!!paused || showWarning}>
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
          ? "暂停正式新订阅，下一次完整回答成功后自动恢复。"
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
      {showWarning && (
        <strong role="alert">已达到预警线，请尽快核对免费额度和有效期。</strong>
      )}
    </div>
  );
}

export default async function AdminPage() {
  const requestHeaders = await headers();
  const auth = getSessionCookie(requestHeaders) ? getAuth() : undefined;
  const session = await auth?.api.getSession({ headers: requestHeaders });
  if (!auth || session?.user.role !== "superadmin")
    return (
      <main className={s.gate} lang="zh-CN">
        <section>
          <ShieldCheck size={30} aria-hidden="true" />
          <h1>管理员登录</h1>
          <AdminLogin hasSession={Boolean(session)} />
          <a href="/">返回首页</a>
        </section>
      </main>
    );

  const { internalAdapter } = await auth.$context;
  const playerFilter = [{ field: "role", value: "player" }];
  const billing = billingConfig();
  const [users, registrations, stats] = await Promise.all([
    internalAdapter.listUsers(
      50,
      0,
      { field: "createdAt", direction: "desc" },
      playerFilter,
    ),
    internalAdapter.countTotalUsers(playerFilter),
    adminBillingStats(billing?.scope),
  ]);
  const memberIds = stats.members.map(({ user_id }) => user_id);
  const memberProfiles = memberIds.length
    ? await internalAdapter.listUsers(memberIds.length, 0, undefined, [
        { field: "id", operator: "in", value: memberIds },
      ])
    : [];
  const names = new Map(
    memberProfiles.map((user) => [user.id, user.name || user.email]),
  );
  const byDay = new Map<number, number>();
  for (const row of stats.usage)
    byDay.set(row.day, (byDay.get(row.day) ?? 0) + Number(row.total_tokens));
  const maximum = Math.max(1, ...byDay.values());
  const total = stats.usage.reduce(
    (sum, row) => sum + Number(row.total_tokens),
    0,
  );

  return (
    <main className={s.dashboard} lang="zh-CN">
      <header className={s.header}>
        <a className={s.brand} href="/">
          <ShieldCheck size={23} /> Path of Exile 2
        </a>
        <AdminSignOut />
      </header>
      <section className={s.hero}>
        <div>
          <h1>管理后台</h1>
          <p>查看玩家注册、订阅和模型用量。</p>
        </div>
        <small>
          {process.env.DATABASE_URL ? "PostgreSQL" : "本地 SQLite"} ·{" "}
          {billing?.environment === "test"
            ? "测试支付"
            : billing
              ? "正式支付"
              : "未配置支付"}
        </small>
      </section>
      <nav className={s.tabs} aria-label="后台分区">
        <a href="#users">注册用户</a>
        <a href="#members">订阅会员</a>
        <a href="#usage">AI 用量</a>
      </nav>
      <div className={s.metrics}>
        <a href="#users">
          <Users size={19} />
          <span>注册用户</span>
          <strong>{number.format(registrations)}</strong>
        </a>
        <a href="#members">
          <CreditCard size={19} />
          <span>有效订阅会员</span>
          <strong>{number.format(stats.memberCount)}</strong>
        </a>
        <a href="#usage">
          <Activity size={19} />
          <span>近 30 天 AI 词元用量</span>
          <strong>{number.format(total)}</strong>
        </a>
      </div>
      <section id="users" className={s.panel}>
        <h2>注册用户</h2>
        <p>显示最近注册的 50 位玩家，日期按协调世界时（UTC）显示。</p>
        {users.length ? (
          <div className={s.table}>
            <table>
              <thead>
                <tr>
                  <th scope="col">显示名称</th>
                  <th scope="col">邮箱</th>
                  <th scope="col">注册日期</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td>{user.name}</td>
                    <td>{user.email}</td>
                    <td>{date.format(new Date(user.createdAt))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className={s.empty}>暂无玩家注册。</p>
        )}
      </section>
      <section id="members" className={s.panel}>
        <h2>订阅会员</h2>
        <p>最多显示 50 位订阅权益仍有效的会员。</p>
        {stats.members.length ? (
          <div className={s.table}>
            <table>
              <thead>
                <tr>
                  <th scope="col">玩家</th>
                  <th scope="col">订单号</th>
                  <th scope="col">订阅状态</th>
                  <th scope="col">权益有效期至（UTC）</th>
                </tr>
              </thead>
              <tbody>
                {stats.members.map((member) => (
                  <tr key={member.order_id}>
                    <td>{names.get(member.user_id) ?? member.user_id}</td>
                    <td>{member.order_id}</td>
                    <td>
                      <span className={s.status}>
                        {subscriptionStatus.get(member.state) ?? "未知状态"}
                      </span>
                    </td>
                    <td>{date.format(Number(member.expires_at))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className={s.empty}>当前环境暂无有效订阅。</p>
        )}
      </section>
      <section id="usage" className={s.panel}>
        <h2>AI 服务与词元用量</h2>
        <ServiceHealth />
        <p>
          按 UTC 日期和模型汇总最近 30 天的用量。统计以模型实际返回的用量为准。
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
        {stats.usage.length ? (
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
                {stats.usage.map((row) => (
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
      </section>
    </main>
  );
}
