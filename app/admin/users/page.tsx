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
  searchParams: Promise<{ page?: string }>;
}) {
  const auth = await requireAdmin();

  const { internalAdapter } = await auth.$context;
  const filter = [{ field: "role", value: "player" }];
  const count = await internalAdapter.countTotalUsers(filter);
  const pages = Math.max(1, Math.ceil(count / 50));
  const page = Math.max(
    1,
    Math.min(pages, Math.floor(Number((await searchParams).page) || 1)),
  );
  const users = await internalAdapter.listUsers(
    50,
    (page - 1) * 50,
    { field: "createdAt", direction: "desc" },
    filter,
  );
  return (
    <AdminPage
      page="users"
      title="注册用户"
      description="按注册时间倒序排列，每页 50 位玩家，日期为 UTC。"
    >
      <section className={s.panel}>
        {users.length ? (
          <div className={s.table}>
            <table>
              <thead>
                <tr>
                  <th scope="col">显示名称</th>
                  <th scope="col">邮箱</th>
                  <th scope="col">注册日期</th>
                  <th scope="col">AI 用量</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td>{user.name}</td>
                    <td>{user.email}</td>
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
        <nav className={s.pager} aria-label="列表分页">
          {page > 1 && <a href={"?page=" + (page - 1)}>上一页</a>}第 {page} /{" "}
          {pages} 页 · 共 {count} 人
          {page < pages && <a href={"?page=" + (page + 1)}>下一页</a>}
        </nav>
      </section>
    </AdminPage>
  );
}
