import { AdminPager } from "../AdminPager";
import { adminSize, playerMemberships } from "../../billing/store";
import { billingConfig } from "../../billing/waffo";
import { MembershipButton } from "../MembershipButton";
import { AdminPage, requireAdmin, date } from "../AdminPage";
import s from "../admin.module.css";

export const instant = false;
export const metadata = {
  title: "注册用户 | Path of Exile 2",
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
  const filter = [{ field: "role", value: "player" }];
  const count = await internalAdapter.countTotalUsers(filter);
  const pages = Math.max(1, Math.ceil(count / size));
  const page = Math.max(
    1,
    Math.min(pages, Math.floor(Number(params.page) || 1)),
  );
  const users = await internalAdapter.listUsers(
    size,
    (page - 1) * size,
    { field: "createdAt", direction: "desc" },
    filter,
  );
  const config = billingConfig();
  const memberships = await playerMemberships(
    config?.scope,
    users.map((user) => user.id),
  );
  return (
    <AdminPage
      page="users"
      title="注册用户"
      description="按注册时间倒序排列，日期为 UTC。"
    >
      <section className={s.panel}>
        {users.length ? (
          <div className={s.table}>
            <table>
              <thead>
                <tr>
                  <th scope="col">显示名称</th>
                  <th scope="col">邮箱</th>
                  <th scope="col">会员权益</th>
                  <th scope="col">注册日期</th>
                  <th scope="col">AI 用量</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td>{user.name}</td>
                    <td>{user.email}</td>
                    <td>
                      {memberships.has(user.id) ? (
                        <a href="/admin/members">
                          {memberships.get(user.id) === "manual"
                            ? "手动会员"
                            : "付费订阅"}
                        </a>
                      ) : (
                        <MembershipButton
                          userId={user.id}
                          name={user.name}
                          email={user.email}
                          mode={config?.environment}
                        />
                      )}
                    </td>
                    <td>{date.format(new Date(user.createdAt))}</td>
                    <td>
                      <a
                        href={
                          "/admin/ai-usage?user=" + encodeURIComponent(user.id)
                        }
                      >
                        提问明细
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className={s.empty}>暂无玩家注册。</p>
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
