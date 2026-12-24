import { AdminPager } from "../AdminPager";
import { MembershipButton } from "../MembershipButton";
import { adminSize } from "../../billing/store";
import { AdminPage, requireAdmin, date } from "../AdminPage";
import s from "../admin.module.css";

import { billingConfig } from "../../billing/waffo";
import { adminMembers } from "../../billing/store";
const subscriptionStatus = new Map([
  ["manual", "手动开通"],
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
  searchParams: Promise<{ page?: string; size?: string }>;
}) {
  const auth = await requireAdmin();
  const params = await searchParams;
  const size = adminSize(params.size);

  const { internalAdapter } = await auth.$context;
  const config = billingConfig();
  const { members, count, page, pages } = await adminMembers(
    config?.scope,
    Number(params.page),
    size,
  );
  const memberIds = members.map(({ user_id }) => user_id);
  const memberProfiles = memberIds.length
    ? await internalAdapter.listUsers(memberIds.length, 0, undefined, [
        { field: "id", operator: "in", value: memberIds },
      ])
    : [];
  const names = new Map(memberProfiles.map((user) => [user.id, user]));

  return (
    <AdminPage
      page="members"
      extra={
        <a href="/admin/users" className={s.grantButton}>
          选择用户开通会员
        </a>
      }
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
                  <th scope="col">来源 / 订单号</th>
                  <th scope="col">订阅状态</th>
                  <th scope="col">权益有效期至（UTC）</th>
                  <th scope="col">操作</th>
                </tr>
              </thead>
              <tbody>
                {members.map((member) => {
                  const user = names.get(member.user_id);
                  return (
                    <tr key={member.user_id}>
                      <td>
                        {user?.name || member.user_id}
                        <br />
                        <small>{user?.email}</small>
                      </td>
                      <td>
                        {member.order_id && <>Waffo · {member.order_id}</>}
                        {member.manual_id && <div>管理员授权</div>}
                      </td>
                      <td>
                        <span className={s.status}>
                          {subscriptionStatus.get(member.state) ?? "未知状态"}
                        </span>
                      </td>
                      <td>
                        {date.format(Number(member.expires_at))}
                        {member.manual_end && member.order_id && (
                          <div>
                            手动权益至 {date.format(Number(member.manual_end))}
                          </div>
                        )}
                      </td>
                      <td>
                        {member.manual_id && user ? (
                          <MembershipButton
                            userId={user.id}
                            email={user.email}
                            name={user.name}
                            mode={config?.environment}
                            grantId={member.manual_id}
                          />
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className={s.empty}>当前环境暂无有效订阅。</p>
        )}
        <AdminPager
          page={page}
          pages={pages}
          size={size}
          count={count}
          unit="人"
        />
      </section>
    </AdminPage>
  );
}
