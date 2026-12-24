import {
  Activity,
  Gauge,
  CreditCard,
  LayoutDashboard,
  ListChecks,
  MessagesSquare,
  Users,
} from "lucide-react";
import s from "./admin.module.css";

const sections = [
  ["overview", "/admin", "管理首页", LayoutDashboard],
  ["calls", "/admin/ai-usage", "AI 调用记录", ListChecks],
  ["budget", "/admin/budget", "预算管理", Gauge],
  ["users", "/admin/users", "注册用户", Users],
  ["members", "/admin/members", "订阅会员", CreditCard],
  ["quality", "/admin/quality", "回答质量与检索效率", MessagesSquare],
  ["service", "/admin/service", "AI 服务状态", Activity],
] as const;
export type AdminSection = (typeof sections)[number][0];
export function AdminNav({ page }: { page: AdminSection }) {
  return (
    <nav aria-label="后台导航" className={s.sidebar}>
      <strong>后台导航</strong>
      {sections.map(([key, href, label, Icon]) => (
        <a
          key={key}
          href={href}
          aria-current={page === key ? "page" : undefined}
        >
          <Icon aria-hidden="true" />
          {label}
        </a>
      ))}
    </nav>
  );
}
