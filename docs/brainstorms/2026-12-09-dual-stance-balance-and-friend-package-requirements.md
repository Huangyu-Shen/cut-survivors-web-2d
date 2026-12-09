---
title: Dual-Stance Full-Card Balance Calibration and Friend Single-File Packaging - Requirements
type: feat
date: 2026-12-09
topic: dual-stance-balance-and-friend-package
artifact_type: requirements
source_skill: ce-brainstorm
status: confirmed
---

# Dual-Stance Full-Card Balance Calibration and Friend Single-File Packaging - Requirements

## Goal Capsule

- **Objective:** 朋友双击收到的单个离线 HTML 文件即可流畅游玩完整三层双姿态对局，体验“爽感偏中、后段有压迫感、BOSS 战有来有回、商店与剪卡有真实取舍”的平衡节奏，并在结算后顺畅复制中文战报回传反馈。
- **Means:** 在已合入 Area A–D 的干净主干（`4913249`）上按两段串行交付 Area E——M1 升级 headless 平衡模拟并建立覆盖双姿态、六流派、商店与剪卡的自动化硬门槛，以此驱动角色基础面板、全 87 卡、刷怪/狂暴曲线、商店经济与三位 BOSS 的数据校准；M2 补齐 `file://` 离线单文件端到端验收、同步文档与朋友试玩说明、复跑全量门禁与 Mac 2000 怪压测确认零回退，并产出候选单文件朋友包交付 Huangyu 亲自试玩一局确认手感后定稿。
- **Product Authority:** 本需求文档仅覆盖 **Area E：双姿态全卡平衡校准与发给朋友的单文件最终打包**。*How This Work Fits Together* 中其余区域（A–D 已合入，试玩后长期扩展项为后续候选区）不属本次活跃范围。
- **Open Blockers:** 无。

---

## Product Contract

### Summary

本需求完成发给朋友首版正式试玩包前的最后收官：对齐“御剑者 · 追锋 / 连射”双姿态强度并校准全 87 张卡牌、商店经济、狂暴曲线与三位 BOSS 数值，将 `npm run balance` 升级为覆盖双姿态、六流派、商店与剪卡的自动化硬门槛；随后补齐 `file://` 离线单文件验收、同步文档并编写简短朋友试玩反馈说明，复跑全量门禁与 Mac 压测确认零回退，产出候选单文件 HTML 供 Huangyu 亲自上手试玩一局确认手感后正式发包。

### Problem Frame

截至主干 `4913249`，Area A–D 已完成全部 87 张卡牌机制、三位 BOSS 与 7 套剪牌原型、完整扩展界面（含悬停实数、伤害构成、持久化图鉴、低打断指引与一键复制中文战报）以及 2000 怪合批渲染和 11 种召唤专属剪纸视觉。然而在发给朋友正式试玩前，平衡性验证与发包收口仍存在四处明显缺口。

第一，双姿态存在明显的基础面板失衡：`data/characters.json` 中 `sword-precision`（追锋）生命为 200，而 `sword-barrage`（连射）生命仅 90，基础生存差距超过一倍。第二，现有自动化平衡校验覆盖严重不足：`tests/balance/bot.ts` 与 `tests/balance/sweep.test.ts` 默认只跑 `sword-precision` 单姿态、既不访问商店也不执行剪卡，且仅断言第 1 层站桩必败，没有通关率、BOSS 战时长或整局节奏硬门槛；最新平衡证据快照（`production/qa/evidence/balance/report.json`）显示 6 个种子全败且第 1 层 BOSS 耗时波动高达 54–173.5 秒。第三，朋友首轮试玩反馈中标记为“待定数值”的核心节奏与经济张力仍未完成全链路闭环校准（F01–F09、F12、F14），包括狂暴血伤仅在目标怪量推满 2000 后才开始增长、BOSS 战伴生小怪上限高达 200、商店刷新价在 40 金封顶等与设计目标存在偏差的当前参数。第四，虽然 `tools/package.mjs` 与既有离线集成测试已具备单文件构建、零外网请求启动、剪贴板失败回退与图鉴持久化的基础验证，但缺少双姿态离线端到端验收闭环、`README.md` 仍停留在 `2026-12-07` 的过时进度描述，也缺少一份可直接随单文件包发给朋友的简短中文试玩与反馈指引。

### Key Decisions

- **Area E 严格聚焦平衡校准与发包闭环，不扩新功能** (session-settled: user-directed — chosen over 顺手重做音效/视觉尾账或跳过深度平衡直接发包: 在 Area A–D 功能与视觉均已齐备的前提下守住收官范围，把精力全部投入数值手感与离线发包质量) Governs R1, R2, R3, R4, R8, R9, R11.
- **平衡体感目标定为“爽感偏中、后段有压迫感”** (session-settled: user-directed — chosen over 偏硬核高翻车率或偏轻松纯观光: 让朋友前两层能顺畅体会构筑爽感同时禁绝站桩挂机，第 3 层与狂暴给足走位压迫，BOSS 战保持 60–90 秒有来有回) Governs R2, R3, R4, R6.
- **双姿态强度对齐并以全链路自动化硬门槛把关** (session-settled: user-directed — chosen over 保留连射极端脆皮设定或仅靠手工抽测: 消除 200 血与 90 血的不合理生存断层，并用覆盖双姿态、六流派、商店与剪卡的可复现指标防止后续改动导致平衡回退) Governs R1, R5, R6, R7.
- **保持单 HTML 文件直发，附简短中文试玩反馈说明并沿用当前版本号加时间戳** (session-settled: user-approved — chosen over 打 zip 分发包或强制升级语义版本号: 降低朋友打开门槛，依托既有 `release/CutSurvivor-v0.1.0-YYYYMMDD-HHMM.html` 命名与标题/战报版本标签完成版本追踪) Governs R8, R9, R11.
- **自动化全绿后先出候选单文件包，衔接 Huangyu 亲自试玩一局确认手感再定稿** (session-settled: user-directed — chosen over 机器人全绿即盲目定稿发包: 用真人实机一局弥补机器人走位与拿卡习惯偏差，无偏差直接发出、有偏差定向精修一轮) Governs R10, R11, R12.

<!-- ce-section: work-relationships -->
### How This Work Fits Together

本需求文档独占 **Area E：双姿态全卡平衡校准与发给朋友的单文件最终打包**。下方外围拆分代表当前对各区域的衔接理解，并非已承诺的固定路线图，后续计划可随时调整、拆分、合并或取消候选项。

- **Area A — 完整战斗牌库闭环**（已在主干 `04a3399` 完成，见 `docs/plans/2026-12-07-0220-feat-complete-combat-card-pool-plan.md`）
  - `Enables` Area E 对全部 87 张卡牌、六大流派与 6 攻 6 辅槽位上限的全量数值审计与平衡校准。
- **Area B — 三位 BOSS 本体与 7 套 BOSS 剪牌原型**（已在主干 `79d8d08` 完成，见 `docs/plans/2026-12-07-1538-feat-boss-encounters-and-cut-prototypes-plan.md`）
  - `Enables` Area E 对三位 BOSS 战时长（60–90 秒）、无预警秒杀底线及剪卡收益/代价张力的完整模拟与校准。
- **Area C — 完整扩展界面与对局可读性**（已在主干 `9460ba3` 完成，见 `docs/plans/2026-12-08-1703-feat-extended-ui-and-run-readability-plan.md`）
  - `Enables` Area E 发给朋友后的一键复制中文战报（含 `file://` 离线回退框）、伤害构成复盘与持久化图鉴体验。
- **Area D — 11 种召唤专属剪纸视觉与 2000 怪合批渲染 / Mac 流畅度压测**（已在主干 `4913249` 完成，见 `docs/plans/2026-12-09-1135-feat-summon-visuals-and-horde-batching-plan.md`）
  - `Enables` Area E 最终发包前在 Mac 上复跑真实主战场 2000 怪压测，确保数值校准与怪潮曲线调整不引入任何帧率回退。
- **试玩后长期扩展候选（难度分级 F13、主动禁卡与套装 F39、特殊事件 F41、剑阵师/机关师等新角色）**
  - `Depends on` Area E 朋友首轮正式试玩回收真实战报与体感反馈后再决定立项顺序，均不属本次活跃范围。

### Requirements

**双姿态与全 87 卡平衡校准（M1）**

- R1. 校准 `御剑者 · 追锋` 与 `御剑者 · 连射` 的基础面板与起手武器强度，缩小当前 200 血与 90 血之间不合理的生存断层，同时保持两种姿态各自的战斗特色与辨识度。
- R2. 对全部 87 张卡牌（含 1–5 级成长曲线）及六大流派主副组合开展全量强度审计与数值校准，修正极端碾压卡与明显无效/过弱卡，确保任意主流派配合随机副流派均具备合理通关能力。
- R3. 校准三层刷怪曲线、普通怪与精英血量/伤害、以及层狂暴的触发时机与随时间增长斜率（避免狂暴血伤过度滞后于层计时），实现前两层熟练构筑稳过但严禁第 1 层站桩挂机、第 3 层与狂暴提供明确走位压迫感、完整通关时长落在 20–25 分钟区间。
- R4. 校准三位 BOSS 的基础血量、等级修正曲线、伴生小怪上限以及商店购买涨价/刷新递增和剪卡奖励，使单场 BOSS 战时长稳定在约 60–90 秒且无无预警秒杀，同时消除中后期金币泛滥扫货并让剪卡具备真实的清槽与资源决策分量。

**全链路自动化平衡硬门槛（M1）**

- R5. 升级 headless 平衡模拟工具（`npm run balance`），使其覆盖双姿态（`追锋` 与 `连射`）、商店访问与购买/刷新、主动剪卡决策以及六大流派组合采样，并在固定种子集上输出结构化平衡报告（含通关率、每层/BOSS 耗时、经济与剪卡统计及单卡伤害分布）。
- R6. 在 `npm run balance` 中建立可复现的自动化通过硬门槛：强制断言第 1 层站桩必败、双姿态均达到健康且接近的通关率区间、BOSS 战时长与整局时长落在目标区间、且不存在明显失控或零有效产出的异常卡牌。
- R7. 全部平衡调整必须严格遵循数据驱动与仓内架构红线，仅通过既有数据 JSON 配置表落地，严禁在 `src/game/` 引入硬编码玩法常量，严禁改动冻结的 87 张卡牌身份名册（`data/card_roster.json`）或破坏单帧五阶段循环。

**离线单文件验收、文档收口与候选发包（M2）**

- R8. 在既有 `file://` 单文件零外网请求启动、剪贴板失败回退与图鉴持久化测试基础上，补齐离线单文件环境下双姿态开局进入主战场、核心对局交互与本地偏好/图鉴持久化的端到端验收，确保朋友离线双击单文件无障碍运行。
- R9. 将 `README.md` 中过时的 `2026-12-07` 现状描述同步更新至 Area A–E 完整交付状态，并新增一份简短自然、可直接随单文件包发给朋友的中文试玩与反馈说明（涵盖打开方式、双姿态与剪卡简介、以及如何一键复制中文战报回传）。
- R10. 在完成全部平衡校准与文档收口后，复跑全量自动化门禁（`typecheck`、`test:unit`、`npm run balance`、`build:single`、`test:e2e`）及 Mac 实机 2000 怪主战场压测（`npm run stress`），确认平衡数值调整未引入功能故障或帧率回退。
- R11. 沿用既有单文件构建与版本命名规范（保留 `0.1.0` 版本号并以构建时间戳区分），执行 `npm run package` 生成候选单文件包 `release/CutSurvivor-v*.html` 并附带最新平衡汇总报告，交付 Huangyu 亲自上手试玩一局确认手感；若无明显体感偏差则直接定稿发给朋友，若有偏差则执行一轮定向数值精修后重新验收发包。
- R12. 交付严格按 2 个独立全绿并经 Claude Code 唯一独立只读 `ce-code-review` 的串行里程碑推进：M1 交付全链路平衡模拟升级、双姿态与全 87 卡/经济/狂暴/BOSS 数值校准及自动化硬门槛达标证据；M2 交付 `file://` 离线验收补全、文档与朋友试玩说明收口、全量门禁与 Mac 压测零回退验证以及候选单文件朋友包。

```mermaid
flowchart LR
  M1Sim["M1: 升级平衡模拟 (双姿态 / 六流派 / 商店 / 剪卡)"] --> M1Tune["M1: 校准双姿态面板、87 卡、经济、狂暴与 BOSS"]
  M1Tune --> M1Gate["M1: 自动化平衡硬门槛全绿 + 独立审查合入"]
  M1Gate --> M2Verify["M2: 补齐 file:// 离线验收 + 同步 README 与试玩说明"]
  M2Verify --> M2Pkg["M2: 全量门禁 + Mac 压测零回退 + 候选单文件包"]
  M2Pkg --> HumanCheck["Huangyu 真人试玩一局确认手感"]
  HumanCheck -->|无偏差| Ship["直接定稿发给朋友"]
  HumanCheck -->|有微调| Retune["一轮定向数值精修后重新发包"]
```

### Key Flows

- F1. 双姿态与全卡自动化平衡校准流（M1）
  - **Trigger:** 开发或调参后运行 `npm run balance` 评估双姿态与全流派在固定种子集上的整局表现。
  - **Steps:** 模拟机器人分别以 `追锋` 与 `连射` 姿态启动多组种子对局 → 局内按正常构筑策略升级选卡、在商人出现时购买/刷新、按策略执行剪卡并及时进门挑战三层 BOSS → 汇总通关率、各层时长、BOSS 战耗时、站桩败北校验与单卡伤害分布并输出报告 → 断言全部平衡硬门槛通过。
  - **Outcome:** 任何破坏双姿态平衡、导致站桩挂机、1 秒秒 BOSS 或整局时长失控的数值修改在合入主干前即被拦截。
  - **Covered by:** R1, R2, R3, R4, R5, R6, R7

- F2. 朋友离线双击单文件试玩与反馈流（M2）
  - **Trigger:** 朋友在无本地服务器的个人电脑上直接双击收到的 `CutSurvivor-v*.html` 文件，参照简短中文试玩说明开局游玩。
  - **Steps:** 浏览器通过 `file://` 离线加载单文件且产生零外网请求 → 朋友任选 `追锋` 或 `连射` 姿态进入三层对局，体验平衡后的怪潮压力、商店取舍、剪卡与三位 BOSS 战 → 结算后点击“一键复制战报”（若离线剪贴板受限则自动弹出已全选回退文本框）→ 复制中文战报发回给 Huangyu；重新打开单文件时图鉴解锁与设置偏好仍保留。
  - **Outcome:** 朋友零配置开玩、获得完整三层体验，并将结构化中文战报顺利回传用于下一阶段迭代。
  - **Covered by:** R8, R9, R11

- F3. 候选发包与真人手感确认流（M2）
  - **Trigger:** M2 离线验收、文档更新、全量门禁与 Mac 2000 怪压测全部通过后，执行 `npm run package`。
  - **Steps:** 打包脚本按序跑完类型检查、单元测试、单文件构建、压测构建与浏览器 E2E，并生成带版本号与时间戳的 `release/CutSurvivor-v*.html` 候选包 → 随附当次平衡汇总报告交付 Huangyu 亲自上手试玩一局 → Huangyu 确认手感无偏差则直接发给朋友；若发现与机器人偏差的体感细节则定向精修数值并重跑门禁出最终包。
  - **Outcome:** 兼顾自动化硬证据与真人最终手感把关，确保发给朋友的版本既稳又好玩。
  - **Covered by:** R10, R11, R12

### Acceptance Examples

- AE1. 双姿态强度对齐与第 1 层站桩必败
  - **Covers:** R1, R3, R5, R6
  - **Given:** 使用校准后的双姿态面板、怪潮与卡牌数据运行 `npm run balance`。
  - **When:** 分别执行第 1 层站桩测试与双姿态（`追锋` / `连射`）多组固定种子完整模拟。
  - **Then:** 两种姿态的第 1 层站桩测试均在第 1 层阵亡；正常走位与构筑模拟下，两种姿态均达到健康且接近的通关率区间，不存在其中一种姿态因基础血量过低频繁暴毙的情况。

- AE2. BOSS 战时长与整局节奏处于目标区间
  - **Covers:** R3, R4, R6
  - **Given:** 模拟机器人携带商店购物与剪卡策略完成三层对局。
  - **When:** 统计通关与高进度对局的每场 BOSS 战耗时与三层总耗时。
  - **Then:** 单场 BOSS 战耗时集中在约 60–90 秒区间（杜绝 1 秒瞬间秒杀与超长刮痧），整局通关总耗时集中在约 20–25 分钟区间，且第 3 层与狂暴阶段对走位产生实质压迫。

- AE3. 商店经济与剪卡决策张力成立
  - **Covers:** R4, R5
  - **Given:** 模拟对局中多次触发商人到访与每层剪卡机会（3/2/1 次）。
  - **When:** 检查对局中后期的金币结余、商店购买/刷新成本曲线与剪卡后槽位/精华收益。
  - **Then:** 商店购买与刷新价格随使用次数明显递增，玩家无法靠溢出金币无脑扫空商店，剪卡成为释放槽位与获取同系精华的有效决策。

- AE4. `file://` 离线单文件双姿态开局与战报回退验收
  - **Covers:** R8, R9
  - **Given:** 通过 `npm run build:single` 产出的 `dist-single/index.html` 直接以 `file://` 协议在浏览器中打开。
  - **When:** 分别选择 `追锋` 与 `连射` 开局进入战斗，并验证零外网请求、本地存储持久化及剪贴板受限时的战报回退框。
  - **Then:** 两种姿态均能正常启动与运行，全程零外部网络请求，设置与图鉴进度跨刷新持久化生效，且一键复制战报在剪贴板被拒时稳定弹出可复制回退框。

- AE5. 全量门禁、Mac 压测零回退与候选包交付
  - **Covers:** R7, R10, R11, R12
  - **Given:** M1 与 M2 全部改动合入并保持 `data/card_roster.json` 与 `src/game/` 架构边界零违规。
  - **When:** 依次执行全量自动化门禁、`npm run stress`（Mac 实机 2000 怪压测）与 `npm run package`。
  - **Then:** 全部测试与架构守卫全绿，Mac 压测继续满足既定流畅度门槛，并在 `release/` 下生成带 `v0.1.0` 与时间戳的候选单文件 HTML 及对应平衡汇总报告供 Huangyu 试玩定稿。

### Scope Boundaries

- **明确不包含：**
  - 新增任何玩法系统、新卡牌、新 BOSS 机制、新角色（如剑阵师、机关师）或难度分级（F13）、玩家主动禁卡与套装效果（F39）、特殊事件（F41）。
  - 任何新增音效、打击感重做、领域视觉叠层重构或 UI 改版。
  - 修改已冻结的 87 张卡牌身份名册（`data/card_roster.json`）或破坏 `src/game/` 零硬编码与单帧五阶段循环契约。
  - 打包为 zip 压缩包或引入外部托管部署（仅保留本地单 HTML 文件直发）。

### Dependencies / Assumptions

- **上游依赖：** 依赖已合入 `main`（`4913249`）的 Area A–D 全部玩法、界面、合批渲染与 Mac 压测基础设施。
- **关键假设：**
  - 自动化平衡模拟机器人即使升级支持商店与剪卡，其微操走位与真人仍有差异；因此以自动化硬门槛兜底宏观区间，再由 Huangyu 亲自上手试玩候选单文件包完成最终手感拍板。
  - 发包版本号暂维持 `package.json` 的 `0.1.0` 并通过 `VITE_BUILD_LABEL` 与文件名时间戳区分；若 Huangyu 试玩后决定升号（如 `0.2.0`），可在定稿发包前一行更新。

### Sources / Research

- `docs/brainstorms/2026-12-06-demo-feedback-organized.md`（首轮朋友试玩 41 条反馈，重点涵盖待校准项 F01–F09、F12、F14）
- `docs/brainstorms/not-old-not-new/numeric-baseline-2026-12-06.md`（目标等级曲线、BOSS 60–90 秒与整局 20–25 分钟设计基线）
- `data/characters.json`（当前 `sword-precision` 200 血 vs `sword-barrage` 90 血面板）
- `data/constants.json`、`data/layers.json`、`data/enemies.json`、`data/bosses.json`（当前经济、狂暴、刷怪、BOSS 伴生小怪与数值配置）
- `src/game/layers/spawner.ts`（当前狂暴血伤在 `targetCount >= targetCap` 后启动的逻辑）
- `tests/balance/bot.ts`、`tests/balance/sweep.test.ts`、`production/qa/evidence/balance/report.json`（现有单姿态平衡脚本与 6 局全败快照）
- `tools/package.mjs`、`vite.config.ts`、`package.json`（现有单文件打包流水线与 `v0.1.0` 版本标签机制）
- `tests/integration/boot.spec.ts`、`tests/integration/readability.spec.ts`（现有 `file://` 离线启动、剪贴板回退与图鉴持久化测试）
- `README.md`（需同步更新的 `2026-12-07` 过时现状说明）
