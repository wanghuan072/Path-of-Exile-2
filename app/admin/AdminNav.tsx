import {
  Activity,
  CreditCard,
  LayoutDashboard,
  ListChecks,
  MessagesSquare,
  Users,
} from "lucide-react";
import s from "./admin.module.css";

export function AdminNav({ page }: { page: "overview" | "calls" }) {
  const home = page === "overview" ? "" : "/admin";
  return (
    <nav aria-label="后台导航" className={s.sidebar}>
      <strong>后台导航</strong>
      <a href="/admin" aria-current={page === "overview" ? "page" : undefined}>
        <LayoutDashboard />
        管理首页
      </a>
      <a
        href="/admin/ai-usage"
        aria-current={page === "calls" ? "page" : undefined}
      >
        <ListChecks />
        AI 调用记录
      </a>
      <a href={home + "#users"}>
        <Users />
        注册用户
      </a>
      <a href={home + "#members"}>
        <CreditCard />
        订阅会员
      </a>
      <a href={home + "#quality"}>
        <MessagesSquare />
        回答质量
      </a>
      <a href={home + "#usage"}>
        <Activity />
        服务状态
      </a>
    </nav>
  );
}
