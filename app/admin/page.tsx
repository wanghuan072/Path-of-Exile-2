import {
  Activity,
  Gauge,
  CreditCard,
  ShieldCheck,
  Users,
  MessagesSquare,
  HeartPulse,
} from "lucide-react";
import { adminMemberCount, adminUsage, tokenBudget } from "../billing/store";
import { billingConfig } from "../billing/waffo";
import { AdminLogin, LegacySection } from "./AdminLogin";
import { AdminPage, adminSession, number } from "./AdminPage";
import s from "./admin.module.css";
export const instant = false;
export const metadata = {
  title: "管理后台 | Path of Exile 2",
  robots: { index: false, follow: false },
};

export default async function Overview() {
  const { auth, hasSession } = await adminSession();
  if (!auth)
    return (
      <main className={s.gate} lang="zh-CN">
        <section>
          <ShieldCheck size={30} aria-hidden="true" />
          <h1>管理员登录</h1>
          <AdminLogin hasSession={hasSession} />
          <a href="/">返回首页</a>
        </section>
      </main>
    );

  const { internalAdapter } = await auth.$context;
  const billing = billingConfig();
  const [registrations, memberCount, usage, budget] = await Promise.all([
    internalAdapter.countTotalUsers([{ field: "role", value: "player" }]),
    adminMemberCount(billing?.scope),
    adminUsage(),
    tokenBudget().catch(() => null),
  ]);
  const total = usage.reduce((sum, row) => sum + Number(row.total_tokens), 0);
  return (
    <AdminPage
      page="overview"
      title="管理后台"
      description="查看玩家注册、订阅和模型用量。"
      extra={
        <small>
          {process.env.DATABASE_URL ? "PostgreSQL" : "本地 SQLite"} ·{" "}
          {billing?.environment === "test"
            ? "测试支付"
            : billing
              ? "正式支付"
              : "未配置支付"}
        </small>
      }
    >
      <LegacySection />
      <div className={s.metrics}>
        <a href="/admin/users">
          <Users size={19} />
          <span>注册用户</span>
          <strong>{number.format(registrations)}</strong>
        </a>
        <a href="/admin/members">
          <CreditCard size={19} />
          <span>有效订阅会员</span>
          <strong>{number.format(memberCount)}</strong>
        </a>
        <a href="/admin/ai-usage">
          <Activity size={19} />
          <span>近 30 天 Token · 查看调用记录 →</span>
          <strong>{number.format(total)}</strong>
        </a>
      </div>

      <a
        href="/admin/budget"
        className={s.health}
        style={{ display: "block" }}
        data-warning={!budget || budget.warning || budget.pauseSales}
      >
        <strong>
          <Gauge size={17} aria-hidden /> 预算管理 ·{" "}
          {budget
            ? budget.blocked
              ? "预算已耗尽"
              : budget.pauseSales
                ? "余额偏低，暂停新订阅"
                : budget.warning
                  ? budget.level + "% 用量预警"
                  : "用量正常"
            : "读取失败"}{" "}
          →
        </strong>
        {budget && (
          <p>
            今日剩余 {number.format(Math.max(0, budget.daily - budget.today))} ·
            本月剩余 {number.format(Math.max(0, budget.monthly - budget.used))}{" "}
            Token
          </p>
        )}
      </a>
      <div className={s.shortcuts}>
        <a href="/admin/quality">
          <MessagesSquare size={20} />
          <span>
            回答质量与检索效率<small>查看回答完成率、来源覆盖和玩家反馈</small>
          </span>
        </a>
        <a href="/admin/service">
          <HeartPulse size={20} />
          <span>
            AI 服务状态<small>检查模型可用性、联网搜索和用量预警</small>
          </span>
        </a>
      </div>
    </AdminPage>
  );
}
