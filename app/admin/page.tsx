import { searchHealthKey, pauseSeconds } from "../billing/store";
import { headers } from "next/headers";
import { getSessionCookie } from "better-auth/cookies";
import { Activity, CreditCard, ShieldCheck, Users } from "lucide-react";
import { getAuth } from "../auth/server";
import { getAIConfig } from "../ai-config";
import { adminBillingStats, tokenBudget, chatHealth, modelTokens, qualityStats } from "../billing/store";
import { billingConfig } from "../billing/waffo";
import { AdminLogin, AdminSignOut } from "./AdminLogin";
import s from "./admin.module.css";
import { AdminNav } from "./AdminNav";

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
  arrears: "腾讯云账户欠费，推理服务被隔离（403004）",
  package: "当前服务没有可用的免费体验包（401007）",
  billing: "供应商拒绝计费请求（402），具体原因待核实",
  quota: "当前服务免费额度耗尽（401008）",
  auth: "模型鉴权失败",
  rate: "供应商限流",
  timeout: "回答超时",
  generation: "生成失败或回答中断",
};

function QualityPanel({data}:{data:Awaited<ReturnType<typeof qualityStats>>}){
  const total=(field:string)=>Number(data.summary[field]??0);
  const fmt=(field:string)=>number.format(total(field));
  const rate=(a:string,b:string)=>total(b)?(total(a)*100/total(b)).toFixed(1)+"%":"—";
  const ratio=(a:string,b:string)=>`${fmt(a)} / ${fmt(b)}`;
  const time=(field:string)=>data.summary[field]==null?"—":(total(field)/1000).toFixed(2)+" 秒";
  const cards=[
    ["公开资料检索",fmt("public_hits")+" 次命中","无匹配 "+fmt("public_empty")+" 次，独立于腾讯搜索插件"],
    ["腾讯搜索返回率",rate("hits","searches"),ratio("hits","searches")+" 次有结果"],
    ["腾讯资料采用率",rate("included","results"),ratio("included","results")+" 条通过筛选"],
    ["正文引用率",rate("cited","researched"),ratio("cited","researched")+" 条联网回答带引用"],
    ["合并成功率",rate("merged","attempted_merge"),ratio("merged","attempted_merge")+" 次合并尝试成功交付"],
    ["带引用的陈述句",rate("marked","sentences"),ratio("marked","sentences")+" 句，近似指标，含建议"],
    ["实际引用来源",fmt("used_sources")+" 条","每条回答内去重，按正文有效编号统计"],
    ["联网回答平均词元",number.format(Math.round(total("avg_web_tokens"))),"每次问答最多调用一次模型，限成功回答"],
    ["平均回答耗时",time("elapsed"),fmt("completed")+" 条成功回答"],
    ["独立检索耗时",time("search_ms"),"不含合并成功的请求和缓存命中"],
    ["一次调用完成",fmt("single_turns")+" 条","重复调用 "+fmt("repeated")+" 条，仅含新版记录"],
    ["首轮引用编号校验",fmt("passed")+" 条直接通过","修复或部分通过 "+fmt("corrected")+" · 失败 "+fmt("invalid")+" · 未执行 "+fmt("skipped")],
    ["联网与回答合并词元",fmt("combined_tokens"),"合并请求单独计量，不重复计算"],
    ["平均安全审核耗时",time("scan_ms"),"含输入和输出审核"],
    ["审核未通过或异常",rate("failed","attempts"),ratio("failed","attempts")+" 次问答"],
    ["玩家标记有帮助",rate("helpful","completed"),ratio("helpful","completed")+" 条成功回答"],
    ["复用公开资料",fmt("cached")+" 次","另有 "+fmt("wiki")+" 条百科补充资料"],
    ["其他检索词元",fmt("search_tokens"),"含未成功交付的检索请求"],
    ["生成与工具调用词元",fmt("answer_tokens"),"不含推荐问题和图片识别"],
  ];
  return <>
    <p>最近 30 天（UTC）· 仅统计启用后进入模型流程的问答。采用表示资料已筛入，引用表示正文带有通过关联检查的编号，不代表已核实每个结论。未评价不等于差评。</p>
    <dl className={s.quality}>{cards.map(([name,value,detail])=>
      <div key={name}><dt>{name}</dt><dd>{value}</dd><small>{detail}</small></div>)}</dl>
    <details><summary>最近 7 个活跃日 · 问答用量与成本估算</summary>
      <p>按已回报 Token 计算，未回报的请求不计入均值。可用 AI_COST_PER_MILLION 设置每百万 Token 的综合单价，仅供估算。</p>
      {data.trend.map(row=>{
        const reported=Number(row.turns)-Number(row.missing);
        const price=Number(process.env.AI_COST_PER_MILLION);
        return <p key={row.day}>{new Date(Number(row.day)*86400000).toISOString().slice(0,10)} · {row.turns} 次 · 总量 {row.tokens} · 失败消耗 {row.lost} · 未回报 {row.missing} · 平均 {reported?number.format(Math.round(Number(row.tokens)/reported)):"—"} Token
          {price>0 && reported>0 && <> · 估算每次 {(price*Number(row.tokens)/reported/1e6).toFixed(5)}</>}</p>;
      })}
    </details>
    <p>合并成功率、陈述句、实际引用来源和联网回答平均词元仅统计新版记录。引用编号校验只检查编号与返回链接的对应关系，不能证明结论正确。</p>
    {([["检索结果排除原因",data.rejected],["合并未完成原因",data.fallback]] as const).map(([title,rows])=>
      rows.length>0 && <p key={title}><strong>{title}</strong>　{rows.map(([key,n])=>
        (({other_domain_or_path:"域名或路径不符",unconfirmed_topic:"主题不符",wrong_game:"其他游戏版本",
          wrong_patch:"补丁不符",duplicate:"重复来源",missing_or_short_text:"缺少有效原文",instruction_like:"可疑指令",
          commercial:"交易广告",unsafe_url:"不安全链接",insecure_http:"非加密链接",invalid_url:"无效链接",missing_url:"缺少链接",
          no_usable_sources:"无可用资料",incomplete:"回答未完成",invalid_draft:"初稿不完整",
          missing_diagnostic:"缺少排查步骤",unknown_or_ambiguous_index:"引用编号异常",unsupported_citation:"引文关联不足",
          missing_evidence:"正文缺少依据",invalid_marker:"引用格式异常",pending_tool:"工具调用未完成",invalid_format:"正文格式异常",foreign_body:"旧版语言限制",empty_body:"缺少回答正文",empty_draft:"模型返回空文本",oversized_draft:"回答过长",truncated:"生成达到长度上限",missing_finish:"缺少结束状态",unexpected_finish:"异常结束状态",missing_choice:"未返回候选回答",missing_stream:"缺少响应流",incomplete_stream:"响应流中断",invalid_response:"响应解析失败",safety_scan:"安全审核未通过或异常",provider_refusal:"模型拒答",client_closed:"客户端断开",budget:"用量保护",generation:"模型生成异常",quota:"额度不足",rate:"请求限流",auth:"鉴权失败",package:"套餐异常",billing:"计费异常",arrears:"欠费",timeout:"超时",internal:"检索流程异常",network:"网络异常",answer_or_citation_check:"回答校验失败"} as Record<string,string>)[key]||"其他异常")+" × "+n
      ).join("　")}</p>)}
    {!!data.sites.length && <>
      <h3>常用来源</h3>
      <ul className={s.bars}>{data.sites.map(([host,count])=>
        <li key={host}><span>{host}</span><meter aria-label={host} min={0} max={Math.max(1,total("researched"))} value={count}/><strong>{count} 条回答</strong></li>)}</ul>
    </>}
  </>;
}
async function ServiceHealth() {
  const { chatModel, chatEnabled } = getAIConfig();
  if (!chatEnabled || !chatModel)
    return <p className={s.error}>未配置可用模型，暂停正式新订阅。</p>;
  const result = await Promise.all([
    chatHealth(chatModel),
    modelTokens(chatModel),tokenBudget(),chatHealth(searchHealthKey(chatModel)),
  ]).catch(() => null);
  if (!result)
    return <p className={s.error}>暂时无法读取模型监控数据，请检查数据库。</p>;
  const [health, tokens,budget,pluginHealth] = result;
  const pluginPause=pauseSeconds(pluginHealth);
  const threshold = Number(
    process.env.AI_TOKEN_WARNING_THRESHOLD ??
      (chatModel === "hy4" ? 800000 : 0),
  );
  const showWarning = threshold > 0 && tokens >= threshold;
  const timestamp = (value: string | number) =>
    new Date(Number(value)).toISOString().slice(0, 19).replace("T", " ") +
    " UTC";
  const paused = !!pluginPause || budget.pauseSales || health?.blocked || !Number(health?.last_success);
  return (
    <div className={s.health} data-warning={!!paused || showWarning || budget.warning || !!pluginPause}>
      {pluginPause>0 && <p role="alert">联网搜索插件额度不足，Lite 暂停约 {Math.ceil(pluginPause/60)} 分钟。后续提问使用独立检索和模型，若模型单独返回额度错误将暂停生成。</p>}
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
      <p>全站 UTC 预算（含在途和未回报预留） · 今日 {number.format(budget.today)} / {number.format(budget.daily)} · 本月 {number.format(budget.used)} / {number.format(budget.monthly)}</p>
      {(budget.warning || budget.pauseSales) && <strong role="alert">{budget.blocked?"预算耗尽，已暂停调用及新订阅":budget.pauseSales?"可用预算不足 12,000 Token，暂停新订阅":"已达到预算的 80%"}</strong>}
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
  const [users, registrations, stats, quality] = await Promise.all([
    internalAdapter.listUsers(
      50,
      0,
      { field: "createdAt", direction: "desc" },
      playerFilter,
    ),
    internalAdapter.countTotalUsers(playerFilter),
    adminBillingStats(billing?.scope),
    qualityStats().catch(()=>null),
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
      <div className={s.workspace}>
      <AdminNav page="overview" />
      <div className={s.content}>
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
        <a href="/admin/ai-usage">
          <Activity size={19} />
          <span>近 30 天 Token · 查看调用记录 →</span>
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
                  <th scope="col">AI 用量</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td>{user.name}</td>
                    <td>{user.email}</td>
                    <td>{date.format(new Date(user.createdAt))}</td>
                    <td><a href={"/admin/ai-usage?user=" + encodeURIComponent(user.id)}>提问明细</a></td>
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
      <section id="quality" className={s.panel}>
        <h2>回答质量与检索效率</h2>
        {!quality ? <p>暂时无法读取统计数据。</p> : !Number(quality.summary.attempts) ?
          <p>暂无数据。启用统计后的模型问答会显示在这里。</p> :
          <QualityPanel data={quality}/>}
      </section>
      <section id="usage" className={s.panel}>
        <h2>AI 服务状态</h2>
        <div className={s.tabs}><a href="/admin/ai-usage">查看逐条调用记录 →</a></div>
        <ServiceHealth />
        <details>
          <summary>历史用量汇总（按天）</summary>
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
        </details>
      </section>
      </div>
      </div>
    </main>
  );
}
