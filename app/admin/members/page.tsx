import { AdminPage, requireAdmin, date } from "../AdminPage";
import s from "../admin.module.css";

import { billingConfig } from "../../billing/waffo";
import { adminMembers } from "../../billing/store";
const subscriptionStatus = new Map([
  ["active", "生效中"],
  ["canceling", "已取消续订"],
  ["past_due", "续费逾期"],
  ["ended", "已结束"],
]);

export const instant = false;
export const metadata = {
  title: "订阅会员 | Path of Exile 2",
  robots: { index: false, follow: false },
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const auth = await requireAdmin();

  const { internalAdapter } = await auth.$context;
  const { members, count, page, pages } = await adminMembers(
    billingConfig()?.scope,
    Number((await searchParams).page),
  );
  const memberIds = members.map(({ user_id }) => user_id);
  const memberProfiles = memberIds.length
    ? await internalAdapter.listUsers(memberIds.length, 0, undefined, [
        { field: "id", operator: "in", value: memberIds },
      ])
    : [];
  const names = new Map(
    memberProfiles.map((user) => [user.id, user.name || user.email]),
  );

  return (
    <AdminPage
      page="members"
      title="订阅会员"
      description="仅显示当前环境中权益仍有效的会员，按到期时间倒序排列。"
    >
      <section className={s.panel}>
        {members.length ? (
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
                {members.map((member) => (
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
        <nav className={s.pager} aria-label="列表分页">
          {page > 1 && <a href={"?page=" + (page - 1)}>上一页</a>}第 {page} /{" "}
          {pages} 页 · 共 {count} 人
          {page < pages && <a href={"?page=" + (page + 1)}>下一页</a>}
        </nav>
      </section>
    </AdminPage>
  );
}
