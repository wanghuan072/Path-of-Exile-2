import { AdminPage, requireAdmin, number } from "../AdminPage";
import s from "../admin.module.css";
import { qualityStats } from "../../billing/store";
function QualityPanel({
  data,
}: {
  data: Awaited<ReturnType<typeof qualityStats>>;
}) {
  const total = (field: string) => Number(data.summary[field] ?? 0);
  const fmt = (field: string) => number.format(total(field));
  const rate = (a: string, b: string) =>
    total(b) ? ((total(a) * 100) / total(b)).toFixed(1) + "%" : "—";
  const ratio = (a: string, b: string) => `${fmt(a)} / ${fmt(b)}`;
  const time = (field: string) =>
    data.summary[field] == null
      ? "—"
      : (total(field) / 1000).toFixed(2) + " 秒";
  const cards = [
    [
      "公开资料检索",
      fmt("public_hits") + " 次命中",
      "无匹配 " + fmt("public_empty") + " 次，独立于腾讯搜索插件",
    ],
    [
      "腾讯搜索返回率",
      rate("hits", "searches"),
      ratio("hits", "searches") + " 次有结果",
    ],
    [
      "腾讯资料采用率",
      rate("included", "results"),
      ratio("included", "results") + " 条通过筛选",
    ],
    [
      "正文引用率",
      rate("cited", "researched"),
      ratio("cited", "researched") + " 条联网回答带引用",
    ],
    [
      "合并成功率",
      rate("merged", "attempted_merge"),
      ratio("merged", "attempted_merge") + " 次合并尝试成功交付",
    ],
    [
      "带引用的陈述句",
      rate("marked", "sentences"),
      ratio("marked", "sentences") + " 句，近似指标，含建议",
    ],
    [
      "实际引用来源",
      fmt("used_sources") + " 条",
      "每条回答内去重，按正文有效编号统计",
    ],
    [
      "联网回答平均词元",
      number.format(Math.round(total("avg_web_tokens"))),
      "每次问答最多调用一次模型，限成功回答",
    ],
    ["平均回答耗时", time("elapsed"), fmt("completed") + " 条成功回答"],
    ["独立检索耗时", time("search_ms"), "不含合并成功的请求和缓存命中"],
    [
      "一次调用完成",
      fmt("single_turns") + " 条",
      "重复调用 " + fmt("repeated") + " 条，仅含新版记录",
    ],
    [
      "首轮引用编号校验",
      fmt("passed") + " 条直接通过",
      "修复或部分通过 " +
        fmt("corrected") +
        " · 失败 " +
        fmt("invalid") +
        " · 未执行 " +
        fmt("skipped"),
    ],
    [
      "联网与回答合并词元",
      fmt("combined_tokens"),
      "合并请求单独计量，不重复计算",
    ],
    ["平均安全审核耗时", time("scan_ms"), "含输入和输出审核"],
    [
      "审核未通过或异常",
      rate("failed", "attempts"),
      ratio("failed", "attempts") + " 次问答",
    ],
    [
      "玩家标记有用",
      rate("helpful", "completed"),
      ratio("helpful", "completed") + " 条成功回答",
    ],
    [
      "玩家标记无用",
      rate("unhelpful", "completed"),
      ratio("unhelpful", "completed") + " 条成功回答",
    ],
    [
      "复用公开资料",
      fmt("cached") + " 次",
      "另有 " + fmt("wiki") + " 条百科补充资料",
    ],
    ["其他检索词元", fmt("search_tokens"), "含未成功交付的检索请求"],
    ["生成与工具调用词元", fmt("answer_tokens"), "包含图片问答，不含单独提取属性"],
  ];
  return (
    <>
      <p>
        最近 30 天（UTC）·
        仅统计启用后进入模型流程的问答。采用表示资料已筛入，引用表示正文带有通过关联检查的编号，不代表已核实每个结论。未评价不等于差评。
      </p>
      <dl className={s.quality}>
        {cards.map(([name, value, detail]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
            <small>{detail}</small>
          </div>
        ))}
      </dl>
      <details>
        <summary>最近 7 个活跃日 · 问答用量与成本估算</summary>
        <p>
          按已回报 Token 计算，未回报的请求不计入均值。可用 AI_COST_PER_MILLION
          设置每百万 Token 的综合单价，仅供估算。
        </p>
        {data.trend.map((row) => {
          const reported = Number(row.turns) - Number(row.missing);
          const price = Number(process.env.AI_COST_PER_MILLION);
          return (
            <p key={row.day}>
              {new Date(Number(row.day) * 86400000).toISOString().slice(0, 10)}{" "}
              · {row.turns} 次 · 总量 {row.tokens} · 失败消耗 {row.lost} ·
              未回报 {row.missing} · 平均{" "}
              {reported
                ? number.format(Math.round(Number(row.tokens) / reported))
                : "—"}{" "}
              Token
              {price > 0 && reported > 0 && (
                <>
                  {" "}
                  · 估算每次{" "}
                  {((price * Number(row.tokens)) / reported / 1e6).toFixed(5)}
                </>
              )}
            </p>
          );
        })}
      </details>
      <p>
        合并成功率、陈述句、实际引用来源和联网回答平均词元仅统计新版记录。引用编号校验只检查编号与返回链接的对应关系，不能证明结论正确。
      </p>
      {(
        [
          ["检索结果排除原因", data.rejected],
          ["合并未完成原因", data.fallback],
        ] as const
      ).map(
        ([title, rows]) =>
          rows.length > 0 && (
            <p key={title}>
              <strong>{title}</strong>　
              {rows
                .map(
                  ([key, n]) =>
                    ((
                      ({
                        other_domain_or_path: "域名或路径不符",
                        unconfirmed_topic: "主题不符",
                        wrong_game: "其他游戏版本",
                        wrong_patch: "补丁不符",
                        duplicate: "重复来源",
                        missing_or_short_text: "缺少有效原文",
                        instruction_like: "可疑指令",
                        commercial: "交易广告",
                        unsafe_url: "不安全链接",
                        insecure_http: "非加密链接",
                        invalid_url: "无效链接",
                        missing_url: "缺少链接",
                        no_usable_sources: "无可用资料",
                        incomplete: "回答未完成",
                        invalid_draft: "初稿不完整",
                        missing_diagnostic: "缺少排查步骤",
                        unknown_or_ambiguous_index: "引用编号异常",
                        unsupported_citation: "引文关联不足",
                        missing_evidence: "正文缺少依据",
                        invalid_marker: "引用格式异常",
                        pending_tool: "工具调用未完成",
                        invalid_format: "正文格式异常",
                        foreign_body: "旧版语言限制",
                        empty_body: "缺少回答正文",
                        empty_draft: "模型返回空文本",
                        oversized_draft: "回答过长",
                        truncated: "生成达到长度上限",
                        missing_finish: "缺少结束状态",
                        unexpected_finish: "异常结束状态",
                        missing_choice: "未返回候选回答",
                        missing_stream: "缺少响应流",
                        incomplete_stream: "响应流中断",
                        invalid_response: "响应解析失败",
                        safety_scan: "安全审核未通过或异常",
                        provider_refusal: "模型拒答",
                        client_closed: "客户端断开",
                        budget: "用量保护",
                        generation: "模型生成异常",
                        quota: "额度不足",
                        rate: "请求限流",
                        auth: "鉴权失败",
                        package: "套餐异常",
                        billing: "计费异常",
                        arrears: "欠费",
                        timeout: "超时",
                        internal: "检索流程异常",
                        network: "网络异常",
                        answer_or_citation_check: "回答校验失败",
                      }) as Record<string, string>
                    )[key] || "其他异常") +
                    " × " +
                    n,
                )
                .join("　")}
            </p>
          ),
      )}
      {!!data.sites.length && (
        <>
          <h2>常用来源</h2>
          <ul className={s.bars}>
            {data.sites.map(([host, count]) => (
              <li key={host}>
                <span>{host}</span>
                <meter
                  aria-label={host}
                  min={0}
                  max={Math.max(1, total("researched"))}
                  value={count}
                />
                <strong>{count} 条回答</strong>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

export const instant = false;
export const metadata = {
  title: "回答质量与检索效率 | Path of Exile 2",
  robots: { index: false, follow: false },
};
export default async function Page() {
  await requireAdmin();
  const quality = await qualityStats().catch(() => null);
  return (
    <AdminPage
      page="quality"
      title="回答质量与检索效率"
      description="查看近 30 天的回答表现、检索结果与玩家反馈。"
    >
      <section className={s.panel}>
        {!quality ? (
          <p>暂时无法读取统计数据。</p>
        ) : !Number(quality.summary.attempts) ? (
          <p>暂无数据。启用统计后的模型问答会显示在这里。</p>
        ) : (
          <QualityPanel data={quality} />
        )}
      </section>
    </AdminPage>
  );
}
