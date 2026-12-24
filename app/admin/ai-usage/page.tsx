import { AdminPager } from "../AdminPager";
import { requireAdmin } from "../AdminPage";
import { ArrowLeft, RefreshCw, ThumbsDown, ThumbsUp } from "lucide-react";

import { adminSize, anonymousTurns, requestLedger } from "../../billing/store";
import { AdminSignOut } from "../AdminLogin";
import s from "../admin.module.css";
import { AdminNav } from "../AdminNav";
import u from "./usage.module.css";

export const instant = false;
export const metadata = {
  title: "AI 调用记录 | Path of Exile 2",
  robots: { index: false, follow: false },
};
const labels = { success: "成功", failed: "失败", blocked: "已拦截" };
function Rating({value}: {value:number|null}) {
  if (value == null || value === 0) return <small>{value == null ? "未记录" : "未评价"}</small>;
  const Icon = value === 1 ? ThumbsUp : ThumbsDown;
  return <span className={value === 1 ? u.success : u.failed}>
    <Icon size={14} aria-hidden="true" /> {value === 1 ? "有用" : "无用"}
  </span>;
}
const reasons: Record<string, string> = {
  legacy_single_account: "历史补录",
  provider_cooldown: "服务暂停",
  trial_limit: "免费次数用尽",
  budget: "预算限制",
  timeout: "超时",
  client_closed: "客户端断开",
  network: "网络异常",
  quota: "额度不足",
  safety_scan: "审核异常",
  provider_refusal: "拒绝生成",
  answer_or_citation_check: "回答校验失败",
  rate: "调用限流",
  auth: "鉴权失败",
  internal: "内部错误",
};
const date = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Shanghai",
  dateStyle: "short",
  timeStyle: "medium",
});
const num = (x: string | number | null) =>
  x == null ? "—" : Number(x).toLocaleString("zh-CN");
const money = (v: string | number | null) =>
  v == null
    ? "—"
    : "¥" +
      (Number(v) / 1e8).toLocaleString("zh-CN", {
        minimumFractionDigits: 4,
        maximumFractionDigits: 8,
      });

export default async function Usage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const auth = await requireAdmin();
  const params = await searchParams;
  const read = (k: string) =>
    typeof params[k] === "string" ? params[k].trim().slice(0, 128) : "";
  const user = read("user"),
    model = read("model"),
    result = read("result"),
    day = read("day");
  const size = adminSize(read("size"));
  const { stats, rows, models, page, pages } = await requestLedger({
    user,
    model,
    result,
    day,
    page: Number(read("page")),
    size,
  });
  const ids = [...new Set(rows.map((r) => r.user_id))];
  const { internalAdapter } = await auth.$context;
  const users = ids.length
    ? await internalAdapter.listUsers(ids.length, 0, undefined, [
        { field: "id", operator: "in", value: ids },
      ])
    : [];
  const profiles = new Map(users.map((p) => [p.id, p]));
  const link = (n: number, id = user) =>
    "/admin/ai-usage?" +
    new URLSearchParams({
      view: "calls",
      page: String(n),
      size: String(size),
      user: id,
      model,
      result,
      day,
    });
  const count = Number(stats.requests);
  const archive = read("view") === "anonymous";
  const history = archive
    ? await anonymousTurns(Number(read("p")), size)
    : null;
  const historyHref = (p: number) =>
    "/admin/ai-usage?view=anonymous&size=" + size + "&p=" + p;
  return (
    <main className={s.dashboard + " " + u.wrap} lang="zh-CN">
      <header className={s.header}>
        <a className={u.back} href="/admin">
          <ArrowLeft size={17} />
          管理后台
        </a>
        <AdminSignOut />
      </header>
      <div className={s.workspace}>
        <AdminNav page="calls" />
        <div className={s.content}>
          <div className={s.hero}>
            <div>
              <h1>AI 调用记录</h1>
              <p>
                {history
                  ? "匿名问答按 UTC 日期排列 · 近 30 天"
                  : "每次请求单独一行，最新记录在前 · 近 30 天 · 北京时间"}
              </p>
            </div>
            <a
              className={u.back}
              href={history ? historyHref(history.page) : link(page)}
            >
              <RefreshCw size={15} />
              刷新记录
            </a>
          </div>
          <nav className={s.tabs + " " + u.views} aria-label="记录类型">
            <a
              href={"/admin/ai-usage?view=calls&size=" + size}
              aria-current={!history ? "page" : undefined}
            >
              逐次调用明细
            </a>
            <a
              href={historyHref(1)}
              aria-current={history ? "page" : undefined}
            >
              匿名问答记录
            </a>
          </nav>
          {history ? (
            <section className={s.panel}>
              <h2>匿名问答记录 · {num(history.count)} 条</h2>
              {!count && (
                <p>
                  当前环境还没有新版调用明细。新请求结束后，点击“刷新记录”查看。
                </p>
              )}
              <p>
                每行对应一次问答，同日记录无先后顺序。旧版未保存逐条账户、具体时间、模型和费用。新版问答也会出现在这里，请勿与调用明细重复计数。
              </p>
              <div
                className={s.table + " " + u.grid}
                role="region"
                aria-label="匿名问答记录"
                tabIndex={0}
              >
                <table>
                  <thead>
                    <tr>
                      {[
                        "日期（UTC）",
                        "结果",
                        "玩家反馈",
                        "模型调用次数",
                        "总 Token",
                        "返回资料",
                        "引用数",
                        "耗时",
                      ].map((h) => (
                        <th scope="col" key={h}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {history.rows.map((r, i) => (
                      <tr key={i}>
                        <td>
                          {new Date(Number(r.day) * 86400000)
                            .toISOString()
                            .slice(0, 10)}
                        </td>
                        <td>
                          <span className={r.completed ? u.success : u.failed}>
                            {r.completed ? "成功" : "未完成"}
                          </span>
                          {r.fallback && (
                            <small>{reasons[r.fallback] || r.fallback}</small>
                          )}
                        </td>
                        <td>{r.completed ? <Rating value={r.helpful} /> : "—"}</td>
                        <td>{num(r.model_calls)}</td>
                        <td>{Number(r.tokens) > 0 ? num(r.tokens) : "—"}</td>
                        <td>{num(r.returned)}</td>
                        <td>{num(r.cited)}</td>
                        <td>{(r.elapsed / 1000).toFixed(2)} 秒</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <AdminPager
                page={history.page}
                pages={history.pages}
                size={size}
                count={history.count}
                filters={{ view: "anonymous" }}
                pageKey="p"
              />
            </section>
          ) : (
            <>
              <section className={s.panel}>
                <form
                  className={u.filters}
                  action="/admin/ai-usage"
                  method="get"
                  key={link(page)}
                >
                  <input type="hidden" name="size" value={size} />
                  <input type="hidden" name="view" value="calls" />
                  <label>
                    账户 ID
                    <input
                      name="user"
                      defaultValue={user}
                      placeholder="可点击表中账户筛选"
                      maxLength={128}
                    />
                  </label>
                  <label>
                    提问日期
                    <input type="date" name="day" defaultValue={day} />
                  </label>
                  <label>
                    模型
                    <select name="model" defaultValue={model}>
                      <option value="">全部模型</option>
                      {models.map(
                        (m) =>
                          m.model && <option key={m.model}>{m.model}</option>,
                      )}
                    </select>
                  </label>
                  <label>
                    结果
                    <select name="result" defaultValue={result}>
                      <option value="">全部结果</option>
                      {Object.entries(labels).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button type="submit">筛选</button>
                  <a href={"/admin/ai-usage?view=calls&size=" + size}>重置</a>
                </form>
                <div
                  className={s.table + " " + u.grid}
                  tabIndex={0}
                  role="region"
                  aria-label="请求记录，可横向滚动"
                >
                  <table>
                    <thead>
                      <tr>
                        {[
                          "提问时间",
                          "账户",
                          "玩家反馈",
                          "模型 / 类型",
                          "预估费用（元）",
                          "输入 Token",
                          "缓存命中",
                          "输出 Token",
                          "总 Token",
                          "结果",
                          "网站 / 模型 HTTP",
                          "耗时",
                          "记录编号",
                        ].map((t) => (
                          <th key={t}>{t}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => {
                        const p = profiles.get(r.user_id);
                        const [d, t] = date
                          .format(Number(r.created_ms))
                          .split(" ");
                        return (
                          <tr key={r.id}>
                            <td>
                              {t}
                              <small>{d}</small>
                            </td>
                            <td>
                              <a href={link(1, r.user_id)} title={r.user_id}>
                                {(p &&
                                  "username" in p &&
                                  typeof p.username === "string" &&
                                  p.username) ||
                                  p?.name ||
                                  p?.email ||
                                  r.user_id}
                              </a>
                              {p && <small>{p.email}</small>}
                              {r.reason === "legacy_single_account" && (
                                <small>按当日唯一账户匹配</small>
                              )}
                            </td>
                            <td>{(r.kind==="chat" || r.rating!=null) && r.result==="success" ? <Rating value={r.rating} /> : "—"}</td>
                            <td>
                              {r.model || "—"}
                              <small>
                                {r.kind === "chat" ? "对话" : "图片识别"}
                                {!r.calls && " · 未调用模型"}
                              </small>
                            </td>
                            <td>
                              {money(r.cost_units)}
                              {r.cost_units != null &&
                                r.calls > 0 &&
                                r.cached_tokens == null && (
                                  <small>按未命中估算</small>
                                )}
                            </td>
                            <td>{num(r.input_tokens)}</td>
                            <td>{num(r.cached_tokens)}</td>
                            <td>{num(r.output_tokens)}</td>
                            <td>{num(r.total_tokens)}</td>
                            <td>
                              <span className={u[r.result]}>
                                {labels[r.result]}
                              </span>
                              {r.reason && (
                                <small>{reasons[r.reason] || r.reason}</small>
                              )}
                            </td>
                            <td>
                              {r.site_status} / {r.provider_status || "—"}
                            </td>
                            <td>{(r.elapsed_ms / 1000).toFixed(2)} 秒</td>
                            <td title={r.id}>
                              <code>{r.id.slice(0, 8)}</code>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {!count && (
                  <p className={u.empty}>
                    {user || model || day || result
                      ? "没有符合筛选条件的记录。"
                      : "当前环境尚无新版明细。可切换到匿名问答记录查看历史数据。"}
                  </p>
                )}
                <AdminPager
                  page={page}
                  pages={pages}
                  count={count}
                  size={size}
                  filters={{ view: "calls", user, model, result, day }}
                />
              </section>
              <div className={u.note}>
                {rows.some((r) => r.reason === "legacy_single_account") && (
                  <p>
                    历史补录使用开发日志中的输入、输出和状态码。账户与模型按当日唯一计量记录匹配，提问时间由审核时间推算。仅补录有逐次用量的请求。
                  </p>
                )}
                网站 HTTP 200
                表示连接成功，最终是否生成请看“结果”。“—”表示未上报或无法估算。缓存命中已包含在输入中。
                <br />
                按腾讯云广州区 Hy4 Flash、Hy4
                请求时的模型单价估算。未上报缓存时按普通输入计算，不扣除免费额度，不含联网搜索等费用，以腾讯云账单为准。
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
