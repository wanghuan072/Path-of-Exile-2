import fs from "node:fs";
import sharp from "sharp";
import assert from "node:assert/strict";
const rows = JSON.parse(fs.readFileSync("proof/screens.json"));
assert.equal(rows.length, 58);
const paths = rows.filter((x) => x[0] === 1440);
const links = paths
  .map(
    ([, i, url]) =>
      "| " +
      url +
      " | [桌面](" +
      1440 +
      "-" +
      i +
      ".png) | [手机](390-" +
      i +
      ".png) |",
  )
  .join("\n");
for (const [w, i, , status, scroll, h] of rows) {
  assert.equal(w, scroll);
  assert.equal(h, 1);
  assert.equal(status, 200);
  assert.equal(
    (await sharp("proof/" + w + "-" + i + ".png").metadata()).width,
    w,
  );
}
fs.writeFileSync(
  "proof/REPORT.md",
  `# 验收报告 · 2026-12-16

[本地截图画廊](gallery.html) · [1024 首页](1024-0.png) · [768 首页](768-0.png)

本机 Chrome，已有 localhost:3000，视口高 900px。逐页加载、等待字体和首屏交互脚本，截取完整页面。隐藏 Next.js 开发浮标。28 个代表性 URL 各测 1440 和 390 宽度，另测 1024 和 768 首页。58 次结果均为 HTTP 200、唯一 H1、文档宽度未超过视口。没有遍历 6484 个独立详情。

| 页面 | 1440px | 390px |
|---|---|---|
${links}

## 对照结果

首页用独立无字插画，保留两行标题、工具区、六入口、双栏和页脚。初访为空会话，只有点击 View example 才显示样例。未配置账号时无登录入口。手机标题下移，避免压住人物面部。职业增加独立群像和升华背景，资料行对齐，手机属性表固定字段列，天赋局部视图扩大取景。

图 01–04 只列 4 份编辑提纲。保留开荒和早期地图阶段，未验证终局与路径。图 05–06 用真实坐标、边和 Gathering Winds 验收，几何符号替代未授权图集，不显示虚构分配。图 07–09 采用类别标识，Goldrim 未显示示例头盔、属性、基底和掉落。原创画面、密度、表格和筛选器与设计稿有差异，并非像素级还原。

## 功能与异常

- [浏览器与接口记录](qa.log) 覆盖无密钥 503、错误参数 400、缺少比较对象和跨快照 422、未授权账号 403、未知条目 404、V7 损坏与正常格式、无搜索结果与精确命中、站点地图。两个宽度都完成首页聚焦、刷新保留、展开退出、新聊天、缺项提示、输入两件装备、进入构筑、切换阶段、打开上下文抽屉、进入整树和后退。各观察到 7 次文档请求。
- [测试记录](test.log) 覆盖官方 V7 向量、合成清洗自测、戒指差值、实体引用、隔离的模型协议与错误图像测试。真实快照做过 reviewed → verified → reviewed → verified 切换，最后导入 local-v3。离线异常测试见 tools/import-test.mjs。生产构建见 [build.log](build.log)。
- 未实测真实模型、真实 OCR、网络超时全链、账号授权、游戏内导入、读屏器、真机软键盘和非空交易历史。没有广告或统计集成。没有验证所有详情的按钮和异常组合。
`,
);
fs.writeFileSync(
  "proof/gallery.html",
  '<!doctype html><meta charset=utf-8><title>Exile AI · QA</title><style>body{background:#101315;color:#e2c58a;margin:3%;font:18px Georgia}div{display:grid;grid-template-columns:4fr 1fr;gap:2%}img{width:100%}a{color:inherit}h2{border-top:1px solid #705b3b;padding-top:20px}</style><h1>Exile AI · 1440 / 390</h1><a href="1024-0.png">1024</a> · <a href="768-0.png">768</a>' +
    paths
      .map(
        ([, i, url]) =>
          "<h2>" +
          url +
          "</h2><div>" +
          [1440, 390]
            .map(
              (w) =>
                '<a href="' +
                w +
                "-" +
                i +
                '.png"><img loading="lazy" src="' +
                w +
                "-" +
                i +
                '.png"></a>',
            )
            .join("") +
          "</div>",
      )
      .join(""),
);
const assets = [];
for (const file of fs.readdirSync("public/images")) {
  const { width, height } = await sharp("public/images/" + file).metadata();
  assets.push({
    file,
    width,
    height,
    source: "Built-in imagegen",
    use: "Original atmosphere or branding only",
    alt: file.split(".")[0].replaceAll("-", " "),
    focus: file === "hero.webp" ? [0.82, 0.32] : [0.5, 0.4],
  });
}
fs.writeFileSync("proof/assets.json", JSON.stringify(assets, null, 2));
console.log("PASS", rows.length, "screens", assets.length, "assets");
