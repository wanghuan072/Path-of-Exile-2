# 来源与审核记录 · 2026-12-16

当前 local-v3 适配器按 PoE2、英文导入。技术读取数和本站索引数分别列示。下表不证明拥有商用权。未完成人工逐条内容与许可复核，生产批准数为 0。

| 来源 | 观察及处理 |
|---|---|
| [GGG 政策](https://www.pathofexile.com/developer/docs) 与 [数据导出](https://www.pathofexile.com/developer/docs/data) | 无本产品获批 OAuth 客户端。角色、联盟榜单、账户仓库未调用。 |
| [官方树](https://github.com/grindinggear/poe2-skilltree-export/blob/73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18/data.json) | 按 commit 从 GitHub contents API 读取。5593 个键中排除 root，5592 节点，1355 个有内容的独立页。使用导出 x/y、in/out、classStartIndex 和 ascendancyId。图集权利未核，程序绘制几何节点。V7 校验格式不保证加点合法。未发现 Acrobatics。 |
| [RePoE 二代目录](https://repoe-fork.github.io/poe2/) | 两次确认导出号 1.0.0.4.3。与游戏 patch 的关系未核实。目录源文件及 HTTP 头见 raw/base，快照文件 SHA-256、字段和空值抽样见 raw/local-v3/manifest.json。GitHub raw 请求连接中断后改用 GGG 同一 commit 的 GitHub API，RePoE 采用压缩 min 文件。以清单为准。 |
| characters、ascendancies | 12 职业、37 升华记录，与官方树、角色 metadata_id 和起始属性交叉校验，展示 10 个有匹配升华的职业。独立可玩状态未在客户端验证。 |
| skill_gems、skills | 1492 宝石、9963 技能，保留 667 主动或精魂和 717 辅助。过滤 Playtest、未确认技能和特殊来源。支持文字、静态效果、已知等级消耗和部分原始倍率。推荐关系不能证明兼容。 |
| base_items、item_classes、uniques | 5921 基底、124 类、517 独特身份。2042 条装备含 517 个独特身份，另有 379 条通货。基底筛选 Four 子集，内容覆盖不完整。Goldrim 没有用图稿补属性。 |
| mods、mods_by_base | 18697 词缀、85 个分类键。1301 条有基底候选关系的前后缀。值为 raw，未对全量处理器、条件和权重核验。 |
| world_areas、[PoE2 Wiki 历史版本](https://www.poe2wiki.net/wiki/The_Bloated_Miller?oldid=135292) | 558 区域，只将 Riverbank 候选和 Wiki 贡献者的历史记录人工核对，用作者自己的文字概述一条 Boss 资料。无批量 Wiki 导入。保留归属与修订链接，重用许可待审。 |
| [GGG 历史汇总](https://web.poecdn.com/api/currency-exchange/poe2) | 起始响应及后续一小时 markets 都为空，游标推进至 1733518800。历史表实际非空响应尚未测试。 |
| [1.0.0 迁移公告](https://www.pathofexile.com/forum/view-thread/4023062)、[0.5.5h](https://www.pathofexile.com/forum/view-thread/4016665)、[0.5.5f](https://www.pathofexile.com/forum/view-thread/4012719) | 官方论坛人工摘要 3 条。新版论坛落地页未提取完整变更。没有推算构筑受影响百分比。 |
| 构筑与攻略 | 4 份编辑构筑提纲、5 篇短指南，来源链接到相应实体依据。阶段建议未经游戏内实测。无 DPS、排行、价格、自动分配或 .build 导出。 |
| 其他 | PoE2DB、poe.ninja、pobb.in 未核实授权或数据，未接入。未读取游戏客户端。 |

原始 index 有匿名 report，world_areas 的 Conquerors_Village_Defence2 名称为空。原脚本直接读取时分别报 invalid path 和 review schema。data/audit 是去除上述两条后的诊断副本，原工具和原始输入未改。清洗脚本不采集目录统计，隔离缺名区域与 NULL。quarantine.jsonl 含过滤范围外条目，不等于错误总数。

游戏图像引用 3800 个，路径精确候选 3717，未匹配 83，全部未核权，实际复制 0 个。public/images 为内置 imagegen 制作的原创氛围插图及标识，提示见 ../proof/art.md、../proof/brand.md，切图脚本为 tools/art.mjs 与 tools/brand.mjs。物品、宝石及天赋用类别图形或文字，不宣称是官方图标。
