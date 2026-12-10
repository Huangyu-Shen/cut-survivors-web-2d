---
title: Hero Top Layer, Damage Float Panel and Performance Monitor - Plan
type: feat
date: 2026-12-10
topic: hero-top-layer-damage-panel-perf-monitor
origin: docs/brainstorms/2026-12-10-hero-top-damage-panel-perf-monitor-requirements.md
artifact_contract: ce-unified-plan/v1
artifact_readiness: implementation-ready
product_contract_source: ce-brainstorm
execution: code
---

# 主角置顶、伤害悬浮窗与性能监测 - Plan

## Goal Capsule

- **Objective:** 战斗中玩家始终看得见自己，不暂停就知道哪张卡强、哪张卡弱；朋友说卡时能拿到可核对的数据。
- **Means:** 主角移到战场最上层；伤害记录补击杀数和获得时刻；局内悬浮窗和暂停详表共用一套统计；app 层记录帧时间并写进战报。
- **Delivery:** 两段。M1 主角置顶、伤害统计和带界面的压测，发 0.1.3；M2 性能监测，发 0.1.4。
- **Open Blockers:** 无。

## Product Contract

需求以 origin 的 R1–R15、AE1–AE5 为准，本文不改写。origin 写版本号 0.1.3；本计划分两段发布，所以第二段是 0.1.4。

### Requirements Trace

| 需求 | 单元 |
|---|---|
| R1, R2, R3 | U1 |
| R13 | U2, U9 |
| R15, R8 | U2, U5 |
| R4, R6, R7 | U3, U4 |
| R5 | U4 |
| R9, R10 | U7 |
| R11, R12 | U8 |
| R14 | U6, U9 |

## Planning Contract

### Architecture Guardrails

- 数值进 `data/*.json` 并经 `src/content` 校验；偏好默认值放 `DEFAULT_PREFS`。
- `src/game` 只加记账，不加随机数调用，不改任何分支结果，步内顺序不动。
- `tests/unit/architecture/boundaries.test.ts` 保持通过。

### Baseline Facts

- 层序是 `zones, crowd, strikes, warnings, actors, bursts, numbers`（`src/render/fx/layers.ts`）；主角是 `ACTOR_ORDER` 最后一项（`src/render/stage.ts`）。
- 伤害记录只有有效伤害、过量伤害、命中次数（`src/game/combat/record.ts`）。
- `damageEnemy` 里 `killed = dealt >= e.hp`，对已死未清理的敌人也为真。
- HUD 整体 `pointer-events: none`，只有 `.hit` 按钮接收鼠标。
- 左向指示箭头牌子落在 x 58–162、y 180–720（`src/ui/screens/hud.ts` `point()`）。
- 设置页 6 行占到 y≈808（`src/ui/screens/panels.ts`）。
- 压测页只画战场，不含界面层。
- 平衡指纹只哈希 `data/*.json`，挡不住 `src/game` 的改动。

### Key Technical Decisions

- **KTD1 主角单独置顶。** `LAYER_ORDER` 末尾加 `hero`，`ACTOR_ORDER` 去掉 `hero`。不把 `bursts`、`numbers` 挪到 `actors` 下面，那样会被首领和精英盖住。
- **KTD2 受伤和闪避数字靠抬高起点避开主角。** `hurt`、`dodge` 的生成点上移（数值进 `render_looks.json`），仍在 `numbers` 层，不另开主角之上的层。
- **KTD3 击杀只认活着打死的。** 条件是扣血前 `hp > 0` 且扣血后 `<= 0`；附着物不计；炸弹单独记。
- **KTD4 最近 30 秒放 app 层。** 每个游戏秒对累计伤害拍快照，保留 31 份；游戏时间在暂停时不走。
- **KTD5 Tab 改为切换悬浮窗。** 战斗里不再打开伤害页；详表只从暂停页和结算页进，页内用 Esc 返回。
- **KTD6 左向箭头给悬浮窗让位。** 悬浮窗可见时，箭头左半边的水平边界收到悬浮窗右缘之外；隐藏时恢复。
- **KTD7 悬浮窗低频更新固定节点。** 默认 0.25 秒一次；行节点按来源复用；底板是一个半透明 div，不用滤镜和阴影；不用 `.hit`。
- **KTD8 排名防抖。** 下一行占比超过上一行 2 个百分点才换位；详表严格按伤害排。防抖只影响行序；最强、最弱标记按当前累计伤害的真实值判定，不按行位置。
- **KTD9 帧时间用 app 时钟。** 取 `clock.now()` 差值（Pixi 的 `dt` 被截到 0.05 秒）；只有上一帧结束时处于实际游玩且页面可见，本次间隔才计入——要求上一帧结束时与本帧开始时都处于实际游玩；`blur` 和 `visibilitychange` 立即作废上一帧时间点，回来后的第一帧不计。
- **KTD10 压测挂真实界面。** 把 `game-app.ts` 里组装 HUD 数据的部分抽到 `src/app/battle-hud.ts`，游戏和压测页共用。

### Initial Values

新文件 `data/stats_view.json`：刷新间隔 0.25 秒；换位阈值 0.02；最近窗口 30 秒；最差时段窗口 10 秒；帧数文字更新 0.5 秒；卡顿阈值 30 毫秒；常见刷新率 60/75/90/120/144/165/240。

偏好默认：悬浮窗样式 `icons`，底板不透明度 0.5（可调 0.2–1，每档 0.1），性能监测关。

悬浮窗位置：x 20，y 200–766；宽约 112 / 240 / 320；行高 `min(36, 可用高度 / 行数)`。以截图为准微调。

### Risks

| 风险 | 应对 |
|---|---|
| 悬浮窗拖慢集成显卡 | 超线时先降刷新频率，再去掉底板 |
| 防抖让行序与真实排名略有出入 | 标记按真实值；阈值在数据表，可调到 0 |
| 端到端用例按文字找节点，悬浮窗造成重名 | 默认图标条没有名称；其他样式的断言限定查找范围 |
| 主角下的敌方弹丸看不见 | 需求明确要求；受击仍有红边、震屏和数字 |

## Implementation Units

### M1：主角置顶与伤害统计（0.1.3）

开工前先在干净 `main` 上跑一次 `npm run stress -- --skills` 留基线。

#### U1. 主角置顶

- **Covers:** R1–R3, AE1, AE2
- **Files:** `src/render/fx/layers.ts`、`src/render/fx/events.ts` 或 `numbers.ts`、`src/render/fx/stage.ts`（注释）、`src/render/stage.ts`、`src/devtools/fx/main.ts`、`data/render_looks.json`、`src/content/render-looks.ts`
- **Tests:** `tests/unit/render/layers.test.ts`（层序、`ACTOR_ORDER` 不含主角、受伤数字起点）、`tests/unit/render/summons.test.ts`、`tests/integration/battlefield.spec.ts`（在主角处注入冲击、升级、精英碎裂，像素仍是主角色）

#### U2. 记账与统计模型

- **Covers:** R13, R15
- **Files:** `src/game/combat/record.ts`（`kills`、`since`、`bomb.kills`，扩容同步）、`routing.ts`、`breakdown.ts`、`src/game/loot/pickups.ts`、`src/game/cards/runtime.ts`、`src/game/world/run.ts`、新 `src/app/damage-view.ts`（纯函数：合并记录与持有的攻击卡，含零伤害和已剪；30 秒快照；最强最弱；防抖）、`data/stats_view.json`、`src/content/stats-view.ts`
- **规则:** "武器"指攻击卡；最强最弱只在未剪的攻击卡之间标，少于两张只标最强；炸弹不参与。
- **Pre-step:** 改动前在干净 `main` 上用固定种子和固定输入导出击杀、金币、血量、位置和伤害数组，改后逐项比对（一次性核对，不留固定值测试）。
- **Tests:** 一击记一杀、打尸体不再记；附着物不记；炸弹击杀入 `bomb`；中途获得的卡 `since` 正确；来源超过 32 不丢；零伤害武器在列；获得不足 30 秒按实际时长算。

#### U3. 局内悬浮窗

- **Covers:** R4, R6, R7, AE3, AE4
- **Files:** 新 `src/ui/screens/damage-float.ts`、`src/ui/index.ts`、`src/ui/screens/hud.ts`（KTD6）、`src/ui/ui.css`、`src/app/game-app.ts`
- **Tests:** 三种样式行相同字段不同；多次刷新复用节点；光标在悬浮窗上按住左键主角照常走；满构筑加已剪卡加炸弹时每行都在视口内，且与时钟、商人倒计时、状态图标、血条、卡槽、左向箭头两两不相交（量包围盒）。

#### U6. 压测挂真实界面

- **Covers:** R14
- **Files:** 新 `src/app/battle-hud.ts`、`src/app/index.ts`、`src/devtools/stress/page.ts`、`tools/stress.mjs`（`--hud`）
- **Tests:** `tests/unit/tools/stress.test.ts` 参数；`tests/integration/stress.spec.ts` 挂界面时节点存在且无页面错误。
- **Note:** `--hud` 固定用数值榜样式；M1 合入前两张显卡各跑一次，作为 R14 对悬浮窗部分的验证。

#### U4. Tab、偏好与设置页

- **Covers:** R4, R5, R6
- **Files:** `src/platform/storage.ts`（`damagePanel`、`panelOpacity`、`perfMonitor` 及校验）、`src/app/game-app.ts`、`src/ui/screens/panels.ts`（两列布局，新增 `choice` 类型）、`data/ui_text.json` 中提到 Tab 的文案
- **Tests:** `tests/unit/platform/storage.test.ts` 非法值回落；`tests/integration/readability.spec.ts` 里 Tab 打开伤害页的用例改为 Tab 循环样式且不暂停、下一局沿用；设置页每个控件在视口内不重叠。
- **Note:** 性能监测开关在 U7 才出现在设置页。

#### U5. 暂停页详表

- **Covers:** R8, R15
- **Files:** `src/ui/screens/panels.ts`（纸面加宽到约 1480）、`src/app/game-app.ts`、`src/devtools/gallery/main.ts`
- **列:** 名称、等级、是否已剪、伤害、占比、过量、过量比例、命中、单次平均、击杀、获得后每秒、最近 30 秒每秒；底部合计。每页 9 行。过量比例 = 过量 /（有效 + 过量）；单次平均 = 有效 / 命中；炸弹等级显示"—"。
- **Tests:** `tests/unit/ui/damage-panel.test.ts`；端到端量列不重叠；暂停页和结算页都能打开。

### M2：性能监测（0.1.4）

#### U7. 记录器与帧数显示

- **Covers:** R9, R10, AE5
- **Files:** 新 `src/app/perf.ts`（只做聚合，不存逐帧数组）、`src/app/index.ts`（导出）、`src/devtools/stress/page.ts`、`tools/stress.mjs`、`src/app/game-app.ts`（在 `stage.onFrame` 里、冻结返回之前接入）、`src/ui/screens/hud.ts`（左上角 x≈8, y≈14）、`panels.ts` 设置开关
- **压测页:** `--hud` 时在自己的帧循环里调用同一记录器并显示左上角帧数（压测页不走游戏的 `onFrame`）。
- **口径:** 按游戏分钟归桶（平均帧数、最低 1 秒帧数、怪物峰值、层数、是否打首领）；最差时段 = 10 秒分段里最低平均帧数；刷新率取帧间隔第 5 百分位换算并标"估计"；开新局清空；中途打开记下起始时刻。
- **Tests 另加:** 切走标签页（`blur`、隐藏后长间隔）再回来，最长停顿不变。
- **Tests:** 插入长暂停后平均帧数和最长停顿不变；关着时不记；分钟归桶与首领标记；60、144 赫兹估计。

#### U8. 战报段落

- **Covers:** R11, R12
- **Files:** `src/app/report.ts`（可选 `perf`）、`src/app/game-app.ts`
- **内容:** 总体五项、逐分钟表、版本、画布分辨率、显卡名（`stage.gpu()`）、估计刷新率、起始时刻。
- **Tests:** `tests/unit/app/report.test.ts` 开与不开；端到端复制战报含性能段落。

#### U9. 实测与收尾

- **Covers:** R13, R14
- **做法:** 两张显卡各跑默认卡组和 `--skills`，开数值榜和性能监测，门槛不改，证据进 `production/qa/evidence/horde-stress/`。

## Verification Contract

每段合入前：

1. `npm run typecheck`、`npm run test` 通过（单元测试后依次 `build:single`、`build:stress`、浏览器测试，浏览器测试读的是构建产物）。
2. `npm run balance`：`summary.md` 除指纹和时间行外逐字相同。
3. 独立只读审查，无 P0/P1。
4. 截图人工看过：主角在最上层、三种悬浮窗、详表、设置页、左上角帧数。
5. M1 加跑带悬浮窗（数值榜）的两张显卡压测；M2 另加开着性能监测的 U9 压测。

## Definition of Done

- 每段：版本号、`CHANGELOG.md`、`FRIEND-GUIDE.md`（Tab、监测与复制战报）已更新；`npm run package`；打 `v<版本>` 标签并传 Release；无关的历史截图还原。

## Scope Boundaries

同 origin。另不做：悬浮窗拖动和缩放；性能数据中途落盘；按最近时间排名。

## Sources

- origin 需求文档
- `docs/solutions/logic-errors/area-c-ui-overflow-readout-and-report-invariants.md`
- `docs/plans/2026-12-10-1924-feat-heavy-build-battlefield-readability-plan.md`
