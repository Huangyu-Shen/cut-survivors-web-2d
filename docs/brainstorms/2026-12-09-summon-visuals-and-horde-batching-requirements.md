---
title: Summon Paper-Cut Visuals and 2000-Enemy Batched Rendering - Requirements
type: feat
date: 2026-12-09
topic: summon-visuals-and-horde-batching
artifact_type: requirements
source_skill: ce-brainstorm
status: confirmed
---

# Summon Paper-Cut Visuals and 2000-Enemy Batched Rendering - Requirements

## Goal Capsule

- **Objective:** 玩家在高达 2000 只普通怪同屏的后期狂暴战场上依然获得稳定流畅的帧率与清晰的主次层次，并能一眼分辨全部 11 种我方召唤物与敌方剪牌召唤的剪纸造型和关键行为状态。
- **Means:** 在已合入 Area A–C 的干净主干（`9460ba3`）上按“底座先行、视觉压轴”两段串行交付 Area D——M1 先将真实主战场高频实体切入合批图集渲染、同步落实普通怪压淡与受击闪白，并将 `npm run stress` 适配 Mac（Apple Silicon）直测主战场渲染管线达标；M2 由用户明确授权的 **Claude Code** 操刀 11 种召唤专属多层剪纸视觉、机制状态反馈与敌方剪牌异色变体，配独立只读审查并在压淡怪潮下复跑 Mac 压测确认零帧率回退。
- **Product Authority:** 本需求文档仅覆盖 **Area D：11 种召唤专属剪纸视觉与 2000 怪合批渲染 / Mac 流畅度压测**。*How This Work Fits Together* 中其余区域（A–C 已合入，E 为后续候选区）不属本次活跃范围。
- **Open Blockers:** 无。

---

## Product Contract

### Summary

本需求把真实主战场的高频实体（普通怪、掉落物、敌弹等）接通合批图集渲染并落实怪潮美术基线（普通怪压淡与锐利受击闪白），将压测脚本适配至 Mac（M1）且直接压测真实主战场渲染管线以验证 2000 怪同屏流畅达标；随后在已达标的压淡怪潮底座上，为全部 11 种召唤物补齐专属多层剪纸造型、机制状态表现与敌方剪牌红纸变体，并复跑压测确保视觉升级不引入帧率回退。

### Problem Frame

截至主干 `9460ba3`，Area A–C 已闭环 87 张卡牌玩法、三位 BOSS 与 7 套剪牌原型以及全套扩展界面，但战场底层渲染与召唤物视觉仍存在三处明显短板。

第一，三层狂暴规则已将同屏普通怪目标上限设为 2000 只，但真实主战场仍为每只普通怪维护一对独立精灵、为每个掉落物维护独立图形容器、为每颗敌弹维护独立精灵；既有的粒子合批图集仅接在独立压测演示页中，主战场仅复用了纸面底纹，尚未享受合批收益。第二，主战场普通怪目前仍以高饱和红/橙/酒红绘制且受击时仅半透明变淡，未落实怪潮压淡与受击闪白规范，高密度怪潮下会与主角、召唤物、精英、BOSS 及危险预警抢视觉重心；同时既有压测命令行写死了 Windows 双显卡与 PowerShell 电源查询，无法在 Mac 上直接验证真实主战场性能。第三，11 张召唤卡（以及 6 张可被 BOSS/精英剪出的敌方召唤变体）在主战场中全部哈希撞车到 8 种通用平铺多边形，忽视了冲锋、跳跃高度、分裂缩小、体量差异等既有状态数据，玩家难以一眼认出场上召唤物归属与状态。

### Key Decisions

- **Area D 覆盖双核心并顺手收口普通怪压淡与受击闪白** (session-settled: user-directed — chosen over 仅做双核心或连带重做领域叠加与召唤弹道: 借主战场切合批图集的契机一次落实怪潮美术基线，同时把领域堆叠与召唤弹道重绘排除在外以控制改动面) Governs R1, R2, R3, R6.
- **合批与 Mac 压测直测真实主战场渲染管线** (session-settled: user-directed — chosen over 仅适配独立压测页或只做手工帧率抽检: 确保 Mac M1 上测得的 2000 怪流畅度直接代表玩家真实对局表现，并兼容既有 Windows 压测配置) Governs R1, R4, R5.
- **11 种召唤采用“专属多层剪纸造型 + 机制状态反馈 + 敌方剪牌变体”全规格** (session-settled: user-approved — chosen over 静态剪影或仅做我方召唤: 充分发挥剪纸辨识度并让跳跃、冲锋、分裂、自爆及敌我归属在千怪潮中一眼可读) Governs R6, R7, R8, R9.
- **采用“底座先行 → 视觉压轴”两段串行交付并明确 M2 交由 Claude Code 操刀** (session-settled: user-directed — chosen over 先画召唤再做合批: M1 先由国模实现合批底座与 Mac 压测并由 Claude 审查，M2 由用户明确授权 Claude 专注实现 11 种召唤剪纸美术并配独立只读复核，确保在最终压淡怪潮画面下一次校准对比度与性能) Governs R10, R11, R12.

<!-- ce-section: work-relationships -->
### How This Work Fits Together

本需求文档独占 **Area D：11 种召唤专属剪纸视觉与 2000 怪合批渲染 / Mac 流畅度压测**。下方外围拆分代表当前对各区域的衔接理解，并非已承诺的固定路线图，后续计划可随时调整、拆分、合并或取消候选项。

- **Area A — 完整战斗牌库闭环**（已在主干 `04a3399` 完成，见 `docs/plans/2026-12-07-0220-feat-complete-combat-card-pool-plan.md`）
  - `Enables` Area D 所需的全部 11 张召唤卡定义、行为原型与运行时状态字段（朝向、半径、阶段、跳跃高度、分裂状态）。
- **Area B — 三位 BOSS 本体与 7 套 BOSS 剪牌原型**（已在主干 `79d8d08` 完成，见 `docs/plans/2026-12-07-1538-feat-boss-encounters-and-cut-prototypes-plan.md`）
  - `Enables` Area D 中 6 种 BOSS/精英剪牌敌方召唤变体（`fromCut`）的真实对战场景与视觉区分。
- **Area C — 完整扩展界面与对局可读性**（已在主干 `9460ba3` 完成，见 `docs/plans/2026-12-08-1703-feat-extended-ui-and-run-readability-plan.md`）
  - `Shares` 已接入主战场的震屏（`screenShake`）与伤害数字（`damageNumbers`）渲染开关，Area D 的合批改造与压测须持续尊重这两个开关。
- **Area E — 双姿态全卡平衡校准与发给朋友的单文件最终打包**
  - `Depends on` Area A–D 全部合入；Area D 验证通过的 2000 怪流畅度与完整召唤视觉是 Area E 最终对外发包的前置质量门槛。

### Requirements

**主战场高频实体合批渲染与怪潮美术基线（M1）**

- R1. 真实主战场须将高频重复实体（普通怪、掉落物、敌弹）切换为基于预烘焙图集的合批粒子渲染，替代当前逐实体的独立精灵/图形容器池，并在不破坏现有图层绘制顺序的前提下支持高达 2000 只普通怪同屏稳定绘制。
- R2. 主战场普通怪接入合批图集时须同步落实怪潮美术基线：普通怪体型适度收束且采用压淡的红/橙/酒红纸色并保留手剪边与薄阴影，受击时呈现锐利闪白而非半透明变淡，使主角、召唤物、精英、BOSS 与预警在千怪潮中保持一眼可辨的高对比度。
- R3. 合批改造后的主战场须继续严格尊重 Area C 已接线的震屏（`screenShake`）与伤害数字（`damageNumbers`）开关，且保持 1600×900 逻辑舞台、现有 11 色纸片色板、既有实体层序与单帧五阶段循环契约不变。

**Mac 流畅度压测与真实管线验收（M1 + M2 复跑）**

- R4. `npm run stress` 压测入口须升级为直接驱动真实主战场渲染管线（而非脱离主战场的独立演示管线），在 2000 只普通怪并叠加精英、弹幕、掉落、预警、纸屑与伤害数字的满载场景下持续采样并输出结构化压测报告与实机截图证据。
- R5. 压测工具须原生支持 macOS（Apple Silicon M1 等单统一显卡环境）自动采集渲染器信息与运行环境，不再因缺少 Windows 双显卡参数或 PowerShell 电源查询而报错中断，同时保留对既有 Windows 压测配置的兼容；压测验收沿用既定门槛（预热 5 秒、采样 60 秒、最低帧率 ≥ 59fps、超过 20ms 慢帧占比 ≤ 1%、超过 30ms 卡顿 ≤ 3 次、单帧最长 ≤ 50ms）。

**11 种召唤专属剪纸视觉与机制状态表现（M2）**

- R6. 全部 11 张召唤卡（无人机 `w_drone`、炮台 `w_turret`、冲锋牛 `s_bull`、战地鸭 `s_duck`、分裂萤 `s_firefly`、灵植 `s_mistletoe`、小鬼 `s_imp`（含被动“剩饭”生成的同款小鬼）、跳跃兔 `s_hopper`、寒冰猪 `s_boar`、英灵 `s_hero`、三首犬 `s_cerberus`）均须拥有互不碰撞的专属多层剪纸造型，严守现有 11 色纸片色板、手剪毛边与投影语言，在千怪潮中 1 眼可辨。
- R7. 召唤视觉须消费规则层已暴露的实例状态与体量差异，呈现与机制一致的关键状态反馈——包括但不限于跳跃兔离地高度与地面投影分离、冲锋牛蓄力/冲锋前倾态、分裂萤分裂后的小体型区分、小鬼自爆冲锋警示感、英灵与三首犬的大型体量辨识度、以及固定部署类与移动追击类的姿态差异。
- R8. BOSS 与精英通过剪牌生成的敌方召唤物（覆盖具备召唤剪牌原型的 6 种召唤卡）须复用对应召唤的专属剪纸轮廓，并切换为敌方高辨识红纸/剪痕样式，确保玩家在混战中瞬间区分敌我召唤而不与我方鼠尾草绿系召唤混淆。
- R9. 召唤专属剪纸渲染须复用预烘焙或低开销对象池策略，不得在每帧重建矢量几何或拖累 2000 怪主战场帧率；开发期画廊/预览页须同步支持集中检视全部 11 种召唤（含我方与敌方变体）以方便视觉验收。

**分阶段交付与协作治理约束**

- R10. 交付严格按 2 个独立全绿的串行里程碑推进：M1 交付主战场高频实体合批渲染、普通怪压淡与受击闪白、以及适配 Mac 直测主战场的 `npm run stress` 压测达标证据；M2 交付 11 种召唤专属剪纸视觉、机制状态反馈与敌方剪牌变体，并在 M2 完成后于同一台 Mac 复跑 2000 怪压测确认零帧率回退。
- R11. 按用户明确授权的分工执行：M1 由第三方开发 AI 实现并由 Claude Code 执行唯一独立只读 `ce-code-review`；M2 由 Claude Code 专注实现 11 种召唤专属剪纸视觉，并由独立只读复核（绝不自审）配合全量自动化门禁与实机截图完成验收。
- R12. 全部改动严禁在 `src/game/` 引入硬编码玩法常量或跨层导入 PixiJS，严禁改动冻结的 87 张卡牌名册身份（`data/card_roster.json`），且所有新增渲染映射须数据/语义驱动而非散落脆弱魔数。

```mermaid
flowchart LR
  M1Batch["M1: 主战场高频实体合批图集 (普通怪 / 掉落 / 敌弹)"] --> M1Look["M1: 普通怪压淡 + 锐利受击闪白"]
  M1Look --> M1Stress["M1: Mac 压测直测主战场 (2000 怪 >= 59fps)"]
  M1Stress --> M2Summon["M2 (Claude): 11 种召唤专属多层剪纸 + 状态反馈 + 敌方红纸变体"]
  M2Summon --> M2Verify["M2: 独立只读复核 + 召唤预览验收 + Mac 复跑压测零回退"]
```

### Key Flows

- F1. 后期千怪潮主战场高帧率作战流
  - **Trigger:** 玩家推进至中后期高密度怪潮或触发层狂暴，同屏普通怪攀升至数百乃至 2000 只，同时伴随大量掉落物、敌弹、精英与预警。
  - **Steps:** 主战场通过合批图集统一绘制普通怪、掉落物与敌弹 → 普通怪以压淡纸色呈现，受击瞬间切至锐利闪白帧 → 精英、BOSS、危险预警与主角保持鲜明纸色与厚阴影压在怪潮之上 → 玩家切换设置中的震屏或伤害数字开关时即时生效。
  - **Outcome:** 即使在 2000 怪满载狂暴下，画面依然流畅且主次分明，玩家能迅速读出危险预警与走位缝隙。
  - **Covered by:** R1, R2, R3

- F2. Mac 实机主战场 2000 怪压测验收流
  - **Trigger:** 开发者在 Mac（M1）上执行 `npm run stress` 验证主战场渲染性能（M1 首次验收及 M2 召唤视觉合入后复跑）。
  - **Steps:** 压测脚本识别当前 macOS 环境与 GPU 渲染器 → 启动真实主战场渲染管线并注入 2000 普通怪及配套精英、弹幕、掉落、预警、纸屑与伤害数字负载 → 完成 5 秒预热与 60 秒连续采样 → 自动判定帧率、慢帧占比、卡顿次数与最长帧并保存报告与截图证据。
  - **Outcome:** 获得可复现、可归档的 Mac 真实主战场流畅度硬证据，任何渲染回退在合入主干前即被拦截。
  - **Covered by:** R4, R5, R10

- F3. 11 种召唤登场、机制表现与敌我识别流
  - **Trigger:** 玩家在战斗中部署任意召唤卡（或被动“剩饭”触发小鬼），或 BOSS/精英通过剪牌召唤出敌方版本召唤物。
  - **Steps:** 渲染层根据召唤种类与敌我归属从对象池取出对应专属多层剪纸造型 → 我方召唤采用鼠尾草绿系纸艺，敌方剪牌召唤复用同轮廓并切换高辨识红纸/剪痕样式 → 每帧响应实例朝向、体量与状态字段呈现跳跃离地投影、冲锋前倾、分裂缩小或自爆警示等动态表现。
  - **Outcome:** 玩家无需悬停查字即可一眼认出场上每只召唤物是谁、属于敌我哪一方、当前处于什么机制状态。
  - **Covered by:** R6, R7, R8, R9

### Acceptance Examples

- AE1. 主战场 2000 怪合批渲染与层序保持
  - **Covers:** R1, R3
  - **Given:** 主战场进入高密度测试场景，同屏存在 2000 只普通怪、若干精英、BOSS、召唤物、掉落物、敌弹与地面预警。
  - **When:** 连续运行主循环绘制并在设置中分别开关震屏与伤害数字。
  - **Then:** 普通怪、掉落物与敌弹均通过合批粒子层稳定绘制且无可见精灵泄漏；精英、BOSS、传送门、预警与主角图层优先级保持不变；震屏与伤害数字开关即时生效。

- AE2. 普通怪压淡与受击闪白可读性
  - **Covers:** R2
  - **Given:** 主战场存在多类普通怪、1 只精英与地面危险预警，玩家攻击命中其中一批普通怪。
  - **When:** 观察命中瞬间与常态下的普通怪画面对比。
  - **Then:** 常态普通怪呈现压淡纸色与收束体型，明显退居视觉次级层；受击瞬间呈现锐利闪白而非半透明变淡；精英、预警与主角保持鲜明对比度。

- AE3. Mac 实机 `npm run stress` 压测通过并留档
  - **Covers:** R4, R5, R10
  - **Given:** 在 Mac（M1）环境下执行 `npm run stress`，驱动真实主战场渲染管线的 2000 怪满载负载。
  - **When:** 跑完 5 秒预热与 60 秒正式采样。
  - **Then:** 命令行正常识别 macOS 环境不因 Windows 专属检测报错，输出结构化 JSON 报告与实机截图，且满足最低帧率 ≥ 59fps、慢帧占比 ≤ 1%、大卡顿 ≤ 3 次、最长帧 ≤ 50ms。

- AE4. 11 种召唤专属剪纸造型互不碰撞
  - **Covers:** R6, R9
  - **Given:** 在战斗场景或召唤预览画廊中同时展示全部 11 种召唤卡（含被动“剩饭”生成的小鬼）。
  - **When:** 逐一比对每种召唤的静态剪纸轮廓与色彩层次。
  - **Then:** 11 种召唤拥有 11 套互不重复、符合现有 11 色纸片风的专属多层剪纸造型，不再出现 8 种通用多边形哈希撞车。

- AE5. 召唤机制状态反馈实时可见
  - **Covers:** R7
  - **Given:** 场上同时存在处于跳跃态的跳跃兔、冲锋态的冲锋牛、已分裂的分裂萤、自爆冲刺的小鬼以及英灵/三首犬。
  - **When:** 步进战斗并观察各召唤的实时动画表现。
  - **Then:** 跳跃兔离地升高时地面投影清晰分离，冲锋牛呈现明确冲锋姿态，分裂后的小萤体型明显小于本体，小鬼冲锋具警示反馈，英灵与三首犬体量显著大于小型召唤。

- AE6. 敌方剪牌召唤异色区分与 M2 压测零回退
  - **Covers:** R8, R9, R10
  - **Given:** BOSS 或精英通过剪牌生成敌方版本的召唤物（如敌方炮台、无人机、三首犬），且场上同时存在我方同种召唤物。
  - **When:** 在战斗中同屏对比敌我同种召唤，并在 M2 完成后于 Mac 复跑 `npm run stress`。
  - **Then:** 敌方召唤复用对应专属轮廓但以鲜明敌方红纸/剪痕样式一眼区分于我方召唤；M2 复跑 Mac 2000 怪压测继续满足全部流畅度门槛无帧率回退。

### Success Criteria

- M1 与 M2 各自独立全绿通过类型检查、单元测试、层边界检查、单文件构建及对应视觉/E2E 验证，并按分工通过独立代码审查（M1 由 Claude 审查，M2 由独立只读复核）。
- Mac（M1）实机运行 `npm run stress`（直测真实主战场渲染管线）在 M1 完工与 M2 完工两次均稳定达到 2000 怪同屏 ≥ 59fps、慢帧占比 ≤ 1%、大卡顿 ≤ 3 次、最长帧 ≤ 50ms，并留存报告与截图证据。
- 全部 11 种召唤（我方 + 6 种敌方剪牌变体）在压淡千怪潮与预览页中经人工截图目视验收，无轮廓撞车、无色板越界、无敌我混淆。

### Scope Boundaries

- **Deferred for later:** Area E（双姿态全卡平衡校准、数值调优与发给朋友的单文件最终打包），详见 *How This Work Fits Together*；己方领域高密度叠加视觉封顶、纸墙阻挡耐久裂纹特效、以及召唤弹道/脉冲独立重绘均暂不纳入 Area D。
- **Outside this requirements scope:** 新增超出 11 种召唤卡的新卡牌、改写召唤或敌人的战斗规则数值、引入独立于现有 11 色体系的新色板、以及改动冻结的 87 张卡牌名册身份（`data/card_roster.json`）。

### Dependencies / Assumptions

- **主干前置依赖:** 基于已完成 Area A–C 的干净主干 `9460ba3`，复用既有 `src/render/horde/` 粒子容器与图集基础设施、`src/game/world/contracts.ts` 中 `SummonInstance` 已暴露的全部状态字段（`kind`、`radius`、`facing`、`fromCut`、`phase`、`hopZ`、`splitDone`）、`data/devtools_stress.json` 压测参数与判定器，以及 `Stage.configure({ screenShake, damageNumbers })` 开关接线。
- **已核实代码现状:** 经本次实时核查，`src/render/stage.ts` 当前仍用独立 `Sprite` 对绘制普通怪、用 `Thing` 容器绘制掉落物、用独立 `Sprite` 绘制敌弹（主战场仅通过 `src/render/fx/stage.ts` 复用了 `horde/paper.ts` 底纹）；`tools/stress.mjs` 当前写死了 Windows `intel`/`nvidia` 显卡参数与 `powershell` 电源检测；`data/layers.json` 三层狂暴上限均已配置为 `2000`；`data/cards_summon.json` 共有 11 张 `template: "summon"` 召唤卡（其中 6 张具备 `boss.prototype: "summon"`）外加 1 张生成小鬼的被动卡 `p_leftover`。
- **默认假设:** Mac 实机压测默认在用户本机 Apple Silicon（M1）插电状态下运行，并以 Chrome/Chromium 硬件加速 WebGL 渲染路径作为验收基准；若无头模式触发既知 PixiJS 文本裁切问题（见 `docs/solutions/developer-experience/headless-installed-chrome-clips-pixi-text-2026-12-06.md`），视觉截图验收沿用有头或 Playwright 既定合规路径。

### Outstanding Questions

- **Resolve Before Planning:** 无。
- **Deferred to Planning:**
  - 主战场普通怪合批图集如何覆盖全部 9 种普通敌人的轮廓、体型比例、朝向离散档位与闪白帧排布（含单图集尺寸与显存预算）。
  - 掉落物与敌弹合批复用同一图集或拆分图集层的具体组织方式，以及 `createStage` 与 `npm run stress` 共享真实主战场管线的入口设计。
  - `tools/stress.mjs` 在 macOS 与 Windows 双平台下的 CLI 参数、自动探测逻辑与证据命名约定。
  - M2 中 11 种召唤物各自的剪纸构件层级、预烘焙纹理/动画驱动方式以及开发期召唤预览页（如 `gallery` / `fx` 入口）的排布。
  - M1 与 M2 各自的实现单元（Implementation Units）拆分与自动化回归测试清单。

### Sources / Research

- `docs/plans/2026-12-05-2227-feat-horde-art-direction-plan.md`（R1–R13 怪潮美术压淡、受击闪白、预烘焙图集与离散朝向规范）
- `docs/plans/2026-12-06-0020-feat-horde-stress-sample-plan.md`（2000 怪压测负载、60 秒采样与 ≥59fps 验收门槛基线）
- `docs/brainstorms/2026-12-06-demo-feedback-organized.md`（F03、F21–F29 出怪量与战场可读性朋友试玩反馈）
- `docs/brainstorms/2026-12-08-extended-ui-and-run-readability-requirements.md`（Area A–E 全局关系、Area C 开关契约与 Area D 边界）
- `data/cards_summon.json`、`data/enemies.json`、`data/layers.json`、`data/devtools_stress.json`、`data/constants.json`（11 种召唤定义、9 种普通怪、2000 狂暴上限与压测配置）
- `src/render/stage.ts`、`src/render/looks.ts`、`src/render/fx/things.ts`、`src/render/fx/stage.ts`（当前主战场渲染管线与 8 形状撞车召唤绘制现状）
- `src/render/horde/particles.ts`、`src/render/horde/atlas.ts`、`src/render/horde/stage.ts`、`src/devtools/stress/page.ts`、`src/devtools/stress/judge.ts`、`tools/stress.mjs`（现有粒子合批图集与 Windows 压测工具现状）
- `src/game/world/contracts.ts`、`src/game/summons/archetypes.ts`、`src/game/boss/cutexec.ts`（`SummonInstance` 运行时字段与敌方剪牌召唤现状）
- `docs/solutions/developer-experience/headless-installed-chrome-clips-pixi-text-2026-12-06.md`（Chrome 无头文本裁切已知坑点）
