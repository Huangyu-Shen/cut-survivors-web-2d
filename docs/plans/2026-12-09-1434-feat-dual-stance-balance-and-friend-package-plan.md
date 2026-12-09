---
title: Dual-Stance Full-Card Balance Calibration and Friend Single-File Packaging - Plan
type: feat
date: 2026-12-09
topic: dual-stance-balance-and-friend-package
origin: docs/brainstorms/2026-12-09-dual-stance-balance-and-friend-package-requirements.md
artifact_contract: ce-unified-plan/v1
artifact_readiness: implementation-ready
product_contract_source: ce-brainstorm
execution: code
---

# Dual-Stance Full-Card Balance Calibration and Friend Single-File Packaging - Plan

## Goal Capsule

- **Objective:** 朋友双击收到的单个离线 HTML 即可流畅玩完三层双姿态对局，节奏“爽感偏中、后段有压迫感、BOSS 战有来有回、商店与剪卡有真实取舍”，结算后能一键复制中文战报回传。
- **Means:** 在干净主干（`4913249`）上分两段串行交付 Area E。**M1**：把 headless 平衡机器人升级为“双姿态 × 六流派 × 商店 × 剪卡 × 87 卡审计”的全链路模拟，先写硬门槛看红灯，再只通过数据 JSON 校准角色面板、经济、狂暴、怪潮/精英/BOSS 与异常单卡，直到门槛全绿。**M2**：补 `file://` 离线双姿态 E2E，同步 `README.md` 并写朋友试玩说明，复跑全量门禁与 Mac 2000 怪压测，产出 `release/CutSurvivor-v0.1.0-*.html` 候选包，交 Huangyu 真人试玩一局定稿（无偏差直接发；有偏差一轮定向精修）。
- **Product Authority:** `origin` 只覆盖 **Area E**。新玩法、新卡/BOSS/角色、难度分级、音效/视觉/UI 改版、zip 分发均不在范围。
- **Open Blockers:** 无。
- **Execution profile:**
  - 本计划由 Claude Code 作为 `ce-plan` 产出，**不触碰** `src/`、`data/`、`tests/`、`tools/`、`README.md` 与上游需求文档。
  - **M1 / M2**：由唯一编码 Agent 按 `ce-work` 实现。M1 从干净 `main` 切 `feat/e-m1-balance`；M2 从 M1 合入后的 `main` 切 `feat/e-m2-friend-package`。每个里程碑本地门禁全绿后停下汇报，等待 Claude Code 唯一只读 `ce-code-review`（`--permission-mode plan --disallowedTools "Write,Edit,NotebookEdit"`）。
  - 不自行合并、不推送、无用户指令不 `git commit`、不提前做后续里程碑。
- **开工前置:** `origin` 与本计划须先进入 `main`（规划时 `origin` 仍是未跟踪文件，提交时机由 Huangyu 决定）。
- **Stop conditions（出现即停下呈报）:**
  - 需要改 `data/card_roster.json`（冻结的 87 张身份名册）、新增卡/机制，或打乱 `stepRun` 五阶段顺序。
  - 数据层面穷尽（面板/经济/狂暴/怪潮/BOSS/单卡）后门槛仍无法同时达成，需要放宽 `origin` 的目标区间（60–90 秒、20–25 分钟）。
  - U1 测得单局模拟耗时过大，导致门槛矩阵无法在 balance 配置的超时内跑完且并行拆分也无效（见 RK1）。
  - 校准需要降低 `rage.targetCap`（2000）或 `maxEnemyShots`，会削弱 Area D 压测口径（见 KTD6）。
  - M2 压测相对 Area D 记录（60.0 fps、0 卡顿）出现回退。
  - 同一里程碑审查两轮仍未收敛。

---

## Product Contract

### Summary

对齐“追锋 / 连射”双姿态强度，校准全 87 卡、商店经济、狂暴曲线与三位 BOSS，并把 `npm run balance` 升级为覆盖双姿态、六流派、商店与剪卡的自动化硬门槛（M1）；随后补 `file://` 离线双姿态验收、同步文档并写朋友试玩说明、复跑全量门禁与 Mac 压测、产出候选单文件包交 Huangyu 真人确认（M2）。

### 需求承接（精炼，原文以 `origin` 为准）

| 里程碑 | 需求 | 本计划落点 |
| :--- | :--- | :--- |
| M1 | R1 双姿态面板对齐且保持特色 | U5、U6；KTD3 |
| M1 | R2 87 卡 + 六流派强度审计与校准 | U3、U6；KTD4 |
| M1 | R3 刷怪/精英/狂暴曲线，站桩必败，20–25 分钟 | U5、U6；KTD5、KTD6 |
| M1 | R4 BOSS 60–90 秒、无预警秒杀、商店涨价/刷新、剪卡分量 | U2、U6；KTD7、KTD8 |
| M1 | R5 机器人覆盖双姿态/商店/剪卡/六流派并输出结构化报告 | U1–U4；KTD1、KTD2 |
| M1 | R6 可复现硬门槛 | U1（先写红灯）、U4；KTD9 |
| M1 | R7 只走数据 JSON、零 `src/game/` 硬编码、名册与五阶段循环不动 | 全部单元；架构红线 |
| M2 | R8 `file://` 离线双姿态 E2E | U8；KTD11 |
| M2 | R9 `README.md` 同步 + 朋友试玩说明 | U9；KTD12 |
| M2 | R10 全量门禁 + Mac 2000 怪压测零回退 | U11 |
| M2 | R11 候选单文件包 + 平衡汇总，Huangyu 定稿 | U10、U12；KTD13 |
| 两段 | R12 串行里程碑 + 唯一独立只读审查 | Execution profile |

验收示例 AE1–AE5 在 *Verification Contract* 中逐条映射。

<!-- ce-section: work-relationships -->
### How This Work Fits Together

- Area A–D 已合入：87 卡与六流派、三 BOSS 与 7 套剪牌原型、扩展界面与战报、2000 怪合批与 Mac 压测。Area E 只在其上校准与发包。
- Area D 的压测页通过 `src/app/run-config.ts` 的 `buildRunConfig` 与 `timeAtTargetCap` 读 `data/layers.json`。本计划改狂暴数据会改变压测“满场起点”，但不改压测管线（KTD6）。
- 试玩后长期扩展（难度分级、禁卡/套装、特殊事件、新角色）依赖本区域朋友首轮战报，不属本次范围。

### Scope Boundaries

- **Deferred / Outside:** 新玩法、新卡、新 BOSS 机制、新角色、难度分级（F13）、禁卡与套装（F39）、特殊事件（F41）、音效/打击感/领域视觉/UI 改版、zip 与外部托管、`data/card_roster.json` 任何改动。
- **本计划额外划出:** 旧 `Horde` 演示管线退役（Area D 已划出，仍待 Huangyu 拍板）。

### Outstanding Questions

- **Resolve Before Planning:** 无。
- **Deferred to Implementation（有判定方法，不阻塞）:**
  1. “六大流派”的精确集合以 `SCHOOLS`（`src/content/cards.ts`）导出为准。`data/` 下有 `cards_precision / barrage / melee / element / guard / summon / functional` 七份卡表，`functional` 是否为独立流派需 U3 先核实，再定采样矩阵。
  2. 各项门槛的具体数值区间（KTD9 给初始提案），在 U1 测出当前基线后、**调参开始前**固定，调参过程不得为过门槛而放宽。
  3. 升级选卡的重掷价格计数器（`game-app.ts` 局部 `rerolls`）是否每级重置，U2 按真实代码对齐。

### Sources / Research

- `docs/brainstorms/2026-12-09-dual-stance-balance-and-friend-package-requirements.md`（`origin`）
- `docs/plans/2026-12-09-1135-feat-summon-visuals-and-horde-batching-plan.md`（计划结构与 Area D 压测基线）
- `docs/solutions/logic-errors/area-d-batched-horde-macos-fullscreen-and-summon-visual-invariants.md`（Mac 60 fps 基线、软件渲染拒收、全屏获取）
- `docs/solutions/logic-errors/area-c-ui-overflow-readout-and-report-invariants.md`、`boss-cut-executor-and-unbounded-arena-invariants.md`、`combat-stop-distance-and-center-query-geometry.md`、`developer-experience/headless-installed-chrome-clips-pixi-text-2026-12-06.md`
- 源码：`src/game/layers/spawner.ts`、`src/game/loot/merchant.ts`、`src/game/cut/cut.ts`、`src/game/cards/{posture,index,runtime}.ts`、`src/game/world/run.ts`、`src/app/{game-app,run-config}.ts`、`tests/balance/*`、`tools/package.mjs`
- 数据：`data/{characters,constants,layers,enemies,bosses,card_roster,cards_*}.json`

---

## Planning Contract

**Product Contract preservation:** Product Contract unchanged（见 `origin`）。本计划只新增 `docs/plans/` 下本文件。

### 架构红线（全程适用）

1. **严禁 `src/game/` 硬编码玩法值。** 所有数值走 `data/*.json` 或 content 导出表；需要新参数时先加数据字段与 `src/content/` 解析，再由 app 层注入（`tests/unit/tools/no-hardcoded-constants.test.ts` 与架构边界守卫不得放宽）。
2. **冻结名册。** `data/card_roster.json` 一字不动；卡的 `cards_*.json` 里只改数值，不增删卡、不改 `id/school/slot`。
3. **单帧五阶段顺序不动**（spawn → move → produce → consume → cleanup+record）。
4. **平衡工具不进生产包。** `tests/balance/` 与 `tools/` 内的新代码不被 `src/` 引用。
5. **DRY。** 模拟机器人与真实 App 用同一份 `buildRunConfig` 与同一批商店/剪卡原语，不在测试里复制第二份规则（KTD1、KTD2）。
6. **改全。** 改面板/价格/文案数字前先列全同类位置并事后 `grep` 旧值（见 U6 清单）。

### Baseline Facts（规划时读码所得）

**角色与姿态**

- BF1. `data/characters.json`：`sword-precision`（追锋）`maxHp 200 / speed 200 / armor 0 / w_homing`；`sword-barrage`（连射）`maxHp 90 / speed 205 / armor 0 / w_volley`。两条 `lines` 文案里写死“生命 200 · 移速 200”“生命 90 · 移速 205”，与数值是两份独立字符串，改数值时极易漏改。
- BF2. 姿态特性在 `src/game/cards/posture.ts` 与 `src/game/cards/index.ts`：追锋 `zhuiFengPref` 对精英/BOSS/远程给 **`-500`** 的优先分；连射 `lianSheTrait` 以 **`streak >= 3`、`count + 1`** 实现“3 连发无受击则下一发 +1”。**这些数字目前是 `src/game/` 里的字面量，违反“严禁硬编码”**。`boot.spec.ts` 已按 `characters.json` 动态校验两姿态起始血量与移速。

**平衡机器人（`tests/balance/*`）**

- BF3. `playRun` 默认只取 `CHARACTERS[0]`（追锋），自己手搓一份 `createRun` 配置，**漏掉了 `merchantPlan`**，因此模拟里**商人从不出现**；`run.merchantPlan` 为 `null` 时 `stepMerchant` 不会被调用。`pickOffer` 只做“升级 > 攻击 > 辅助”的贪心，**从不剪卡、从不买卖**。流派采样、单卡统计均不存在。
- BF4. `sweep.test.ts`：站桩只测追锋 3 个种子（断言败北且停在第 1 层）；“报告”测试只写 `production/qa/evidence/balance/report.json` 并断言条数，**没有任何通关率、时长、BOSS 耗时断言**。`vitest.balance.config.ts` 超时 1_800_000 ms，单 worker 内串行。
- BF5. 现有快照 6 个种子**全败**：4 个第 1 层死亡（t≈405–577 秒），2 个第 2 层死亡（t≈1397、1527 秒），第 1 层 BOSS 耗时 54 / 87.6 / 173.5 秒。种子 2 显示 `bossSeconds=[54]` 却标 `diedIn: "field"`：`playRun` 在“BOSS 阶段结束”时清空 `bossStart`，败北使阶段离开 `boss` 后就被记成野外死亡——**疑似机器人自身的死因误标**，U1 须核实并修正。

**狂暴与刷怪（`spawner.ts`、`data/layers.json`）**

- BF6. 三层的 `rage` 完全相同：`targetIncrement 120 / targetInterval 20 / targetCap 2000 / hpPerMinute 0.12 / damagePerMinute 0.06 / miniEliteInterval 90`。第 1 层曲线末点 `[420, 800]`，传送门 `appearAt 360`（第 2 层 390）。
- BF7. `rageMultipliers` 的血伤成长**只在 `targetCount` 推满 `targetCap` 之后才开始**：第 1 层 `tAtCap = 420 + ceil((2000-800)/120)×20 = 620 秒`，即传送门出现后约 260 秒才开始加血伤。曲线末点 420 之后虽进入 `isFrenzied`，但每只怪的血伤在 620 前恒为 ×1。这就是 `origin` 所说“狂暴血伤过度滞后”。`timeAtTargetCap` 与 `rageMultipliers` 共用同一计算，压测页依赖前者。
- BF8. 层倍率：`hpMultiplier 1 / 2 / 3.2`，`damageMultiplier 1 / 1.25 / 1.45`；`maxEnemyShots 150`；精英 `hunter@180`、`warden@300`；`hordeWaves` 120s×24、240s×36。

**经济、商店、剪卡（`merchant.ts`、`cut.ts`、`data/constants.json`、`game-app.ts`）**

- BF9. `refresh_prices = [20, 30, 40]`，`refreshPrice` 对超出下标**取末项封顶 40**；升级选卡里的“重掷”与商人的“刷新货架”共用这张表，但计数器不同（`game-app.ts` 局部 `rerolls` vs `merchant.refreshCount`）。
- BF10. 商人：`visits [75, 210, 330]`（层内时间）、`stay 45`、`notice 10`、`distance 300`、`purchase_premium 1.25`、新卡底价 60、升级底价 40、回血 30（回 25 点）。价格 = `round(base × 1.25^同组购买次数)`，组键为 `slot:school`，回血另计；跨商人累计不归零。货架 = 书中随机洗牌后的 2 张新卡 + 1 张升级（槽满则 3 张升级），`stepMerchant` 在 BOSS 阶段让他离场并记为错过。
- BF11. 剪卡发生在**升级选卡界面**：每层配额 `cuts_per_layer [3, 2, 1]` 累计 3 / 5 / 6；一次剪卡**消耗该次升级的选择**（`handledLevel += 1` 且不 `applyOffer`）。剪已持有卡零收益（腾槽位），剪未持有卡得 `unowned_gold 25 + unowned_essence 10`；剪卡有 `cutsHistory` 遥测。BOSS 吸收被剪卡（`max_cuts_in_boss 6`）。
- BF12. 掉金来源：`goldChance 0.08 / goldAmount 3 / goldGuaranteed 5`，`tank / charger / warden` `goldAlways`，BOSS 赏金 `bounty_base 45`（早期倍率 2.0）。升级经验 `xp.base 64 × 1.15^n`，有 `xp_time` 按时间的倍率。

**BOSS（`data/bosses.json`、`constants.json`）**

- BF13. 三 BOSS：`hunter` 6500 血、参考等级 10、护甲 3；`prism` 12000、15；`core` 19000。三者 `enemyCapFactor 0.5`、`enemyCapMax 200`（`origin` 所说“伴生小怪上限 200”）。`boss_scaling` 锚点 `[-10→0.65, 0→1, 8→1.56]` 并以 `above_ref_per_level 0.07` 外推，即 BOSS 实际血量随**玩家等级相对参考等级**浮动，所以 BOSS 战时长同时取决于升级节奏与构筑，不能只调 BOSS 血量。
- BF14. 临界阶段（`critical.threshold 0.5`）与招式预警（`warning 0.75–0.85` 秒）在数据里；`MIN_WARNING` 由 content 导出并有单元守卫。

**打包（`tools/package.mjs`、`package.json`）**

- BF15. `npm run package` 的步骤固定为 `typecheck → test:unit → build:single → build:stress → test:browser`，只复制 `dist-single/index.html` 到 `release/CutSurvivor-v<version>-<YYYYMMDD>-<HHMM>.html`。**不含 `npm run balance` 与 `npm run stress`**，也不复制任何随附文件；`buildName` 与 `packageGame` 由 `tests/unit/tools/package.test.ts` 用注入测试。
- BF16. `README.md` 第 22 行“现状（2026-12-07）”仍说“召唤、反击、经济卡还在做”“六个流派全部做完才发给朋友”，与 Area A–D 已完成的事实不符；第 24 行指向的 `2026-12-06-2200-feat-finish-friend-build-plan.md` 已过时。
- BF17. 离线/持久化现有覆盖：`boot.spec.ts` 已测 `file://` 零外网请求（`@boot`）、两姿态起始面板、真实标题→姿态→键盘开局；`readability.spec.ts` 已测剪贴板被拒回退框、授权复制、图鉴持久化、设置持久化。**缺口**：没有一条在同一用例里串起“双姿态各自开局 → 核心交互 → 刷新后偏好/图鉴仍在”的离线闭环，也没有用 `file://` 跑到商人/升级选卡/剪卡的核心流程。
- BF18. `docs/CLAUDE.md` 与 `docs-structure.test.ts`：`docs/` 根只允许保留指定文件；朋友说明不能放 `docs/` 根，也不能放 `docs/brainstorms/`（只放需求）。本计划文件命名、`origin`、`implementation-ready` 均已满足该守卫。

### Key Technical Decisions

- **KTD1 机器人与真实 App 共用同一份运行配置。** `playRun` 改为调用 `src/app/run-config.ts` 的 `buildRunConfig`（含 `merchantPlan`），删除手写 `createRun` 配置块。这直接修掉“模拟里没有商人”的偏差（BF3），并让后续新增的 `Run` 选项不再静默漂移。*Rationale:* 重复配置是漂移源；`origin` 的“商店访问与购买”无此修复无法成立。*Check:* 若 `tests/` 引用 `src/app/` 被边界守卫禁止，则在 `src/content/` 提供等价导出，而非复制配置。
- **KTD2 商店/剪卡决策共用 `src/game` 原语，货架构建抽成一处。** 机器人只调 `buildShelf / cardPrice / buyCard / refreshShelf / buyHeal / healPrice / refreshPrice / sealOwnedCard / sealUnownedCard / remainingCuts / alreadySealed`，与 `game-app.ts` 同源。货架“洗牌后取书”目前只写在 `game-app.ts` 里（BF10），U2 把它抽成 `src/game/loot/merchant.ts` 的一个无数值、行为中性的函数（沿用 `run.rng` 的相同取用顺序），App 与机器人都调它。这是“第二次出现才抽取”的合法时机。*Rationale:* 否则机器人的货架与真人货架分布会悄悄不同。
- **KTD3 姿态强度分两层校准：先面板，再特性参数，且特性参数必须进数据。** 第一层只改 `characters.json` 的 `maxHp / speed / armor`（及起手武器等级曲线所在 `cards_*.json` 数值）。若面板调整仍无法让双姿态通关率落入接近区间，才动第二层：把 BF2 的字面量迁到 `characters.json` 的 `traitTuning`（如 `zhuifeng.threatBonus / threatKinds`、`lianshe.streak / extraShots`），由 `src/content/characters.ts` 解析并注入 `TRAIT_BEHAVIOURS`。*Rationale:* 这些字面量本就违反红线，迁移是行为中性的先决条件，也给 R1 多一个“保持特色”的旋钮；条件触发避免无谓大动。*Guard:* 迁移单元自带“数据值等于旧字面量时行为逐位一致”的单元测试。
- **KTD4 87 卡审计用“探针 + 全局采样”两路，不靠人读 JSON。**
  - **探针（逐卡）：** 固定种子、固定第 1 层前 N 秒、固定基线英雄（含起手武器）+ 仅追加被测卡，分别测 Lv1–Lv5：攻击卡读 `damageBreakdown(run)` 的该卡伤害，辅助/召唤/经济卡读与“无该卡”对照局的差值（伤害、受伤、击杀、金币、剩余血量，取对应维度）。
  - **采样（整局）：** 在六流派采样的整局里累计每卡 `damageBreakdown` 与出现次数，得到“单卡伤害分布”。
  - **判定规则（数值在 `tests/balance/gates.ts`，KTD9）：** 攻击卡零产出 → 失败；同流派内同等级产出高于该流派中位数 `K` 倍 → 碾压；等级成长不单调（L5 低于 L1）→ 失败；有明确条件的卡（触发/反击/经济）走**显式豁免表**，每项带原因字符串且总数有上限，防止豁免泛滥。
- **KTD5 站桩与第 1 层压迫用“不可挂机”硬断言，而非调高怪伤。** 先测出基线，再仅通过 `layers.json` 曲线/`spawnRate`、`enemies.json` 数值与 `hordeWaves` 调整；站桩断言覆盖**两姿态 × 3 种子**，要求第 1 层阵亡且存活时间不超过设定上限（避免“慢慢死”也算过）。
- **KTD6 狂暴先走纯数据，不够再加数据字段。**
  - 首选：保持 `targetCap 2000` 不变（Area D 压测口径），提高 `targetIncrement`（如 120 → 数百）、缩短 `targetInterval`，让 `tAtCap`（BF7）提前到传送门开启后不久，血伤成长随之提前；再调 `hpPerMinute / damagePerMinute` 斜率；`miniEliteInterval` 同属数据。
  - 备选（仅当纯数据无法同时满足“前两层稳过”和“第 3 层压迫”）：在 `layers.json` 的 `rage` 下新增可选数据字段（如 `scaleFrom`：`cap` 或 `frenzy`，缺省保持现行 `cap`），由 `src/content/` 解析进 `Layer`，`rageMultipliers` 只读该字段。该改动必须带 `tests/unit/game/spawner.test.ts` 新用例（缺省行为逐位不变 + 新字段生效 + `timeAtTargetCap` 仍与 `rageMultipliers` 一致）。
  - 任何情况下不降 `targetCap`、不降 `maxEnemyShots`。
- **KTD7 BOSS 战时长靠“等级-血量-输出”联合校准，不只调 BOSS 血量。** BF13 说明 BOSS 实际血量随玩家等级浮动，故校准顺序：先让升级节奏/构筑稳定（经验曲线与卡强度），再调 `bosses.json` 的 `hp`、`boss_scaling` 锚点与 `above_ref_per_level`，最后调 `enemyCapFactor / enemyCapMax`（200 → 更低，数值待测）。门槛测的是**机器人实测时长的分位数**，不是单一种子。
- **KTD8 经济校准以“刷新价单调递增 + 扫货受限 + 剪卡有分量”三个可测量为准。**
  - 刷新价：把 `refresh_prices` 扩成足够长且严格递增（BF9 的末项封顶 40 就是缺口），并加单元测试断言严格递增与最大价高于典型层金币收入的一个比例。
  - 扫货：`purchase_premium`、各底价、`goldChance/goldAmount/goldGuaranteed`、BOSS 赏金与剪卡金币 25 联合调节，目标是中后期每次到访“买得起 1–2 件而非全买”，层末结余有上限（KTD9 的 G5）。
  - 剪卡：量化“腾槽位 + 精华 + 25 金币”相对“放弃一次升级选择”的得失，用有剪卡 vs 从不剪卡的同种子对照局验证剪卡不是负收益也不是必选项。
- **KTD9 硬门槛集中在 `tests/balance/gates.ts`，先写、先红、再调。**
  初始提案（U1 测得基线后固定，不得为过关而事后放宽；区间含义需在 `gates.ts` 注释里写明）：

  | 门槛 | 内容（初始提案） |
  | :--- | :--- |
  | G1 | 两姿态 × 3 种子站桩均在第 1 层阵亡，且存活时间 ≤ 上限 |
  | G2 | 每姿态通关率落在 [0.55, 0.95]，两姿态差 ≤ 0.15；第 1、2 层通过率 ≥ 0.9；败局中第 3 层或狂暴阶段占多数 |
  | G3 | 每位 BOSS 战耗时中位数 ∈ [60, 90] 秒，P90 ≤ 120 秒，最小值 ≥ 30 秒；BOSS 阶段单步最大掉血 ≤ 最大生命的某比例且来源在预警之后 |
  | G4 | 通关局总时长中位数 ∈ [1200, 1500] 秒，P10/P90 在 [1020, 1680] 内 |
  | G5 | 每次商人到访平均购买件数 ≤ 上限；各层结束与局末结余金币 ≤ 一次新卡价的若干倍；刷新价严格递增 |
  | G6 | 每局剪卡次数 ≥ 配额的某比例；有剪卡对从不剪卡的通关率不退步超过容差；剪卡遥测与 `cutsHistory` 条数一致 |
  | G7 | 87 卡逐一通过探针规则（零产出/碾压/非单调/豁免表上限） |
  | G8 | 同一种子同一配置跑两次，报告中除时间戳外逐位相同 |

  *Rationale:* 机器人走位弱于真人，因此下限给宽、上限防“白送”；最终手感由 Huangyu 真人一局拍板（R11）。
- **KTD10 速度预算：并行拆分文件 + 先测后定矩阵。** `vitest.balance.config.ts` 默认单文件串行；把门槛拆成 `sweep.stance.test.ts`（站桩 + 双姿态主扫）、`sweep.schools.test.ts`（六流派采样）、`audit.cards.test.ts`（87 卡探针）、`report.test.ts`（汇总 + 断言），让 Vitest 的多 worker 并行。矩阵大小由 U1 实测单局耗时决定（初始提案：2 姿态 × 6 流派 × 3 种子 = 36 局 + 87 卡 × 5 级探针 + 对照局），不用环境变量切换“快慢模式”，保证结果可复现（G8）。
- **KTD11 离线验收用真实 `file://` 的 `dist-single/index.html`，沿用既有 Playwright 驱动，不新增服务。** 新用例集中在 `tests/integration/offline.spec.ts`，复用 `boot.spec.ts` 的 `open / choose / settleInterface` 约定（必要时抽到共享 helper，避免第三份拷贝）。
- **KTD12 朋友说明放仓库根目录 `FRIEND-GUIDE.md`（中文、短、克制），打包时随包复制。** 不放 `docs/` 根（BF18）。文案先给 Huangyu 过目再落盘，不堆解释性文字。
- **KTD13 候选包与平衡汇总绑定指纹。** 平衡测试把 `data/*.json` 的内容指纹写进 `production/qa/evidence/balance/summary.md` 与 `report.json`；`npm run package` 在复制前校验当前 `data/` 指纹与汇总一致，否则拒绝出包。这样“出包的数据 = 平衡全绿时的数据”由脚本硬拦，而不靠人记得先跑 balance（`npm run package` 本身不跑 balance，BF15）。指纹工具放 `tools/balance-fingerprint.mjs`，balance 测试与 `package.mjs` 共用。
- **KTD14 版本号保持 `0.1.0`**，只以文件名与标题时间戳区分；若 Huangyu 试玩后要升号，一行改 `package.json`。

### Invariants

- I1. `data/card_roster.json` 字节不变；`cards_*.json` 里卡的 id/school/slot 不变。
- I2. `src/game/` 不新增数字字面量玩法值；`no-hardcoded-constants` 与架构边界守卫全绿且不放宽。
- I3. 默认（缺省字段）行为在任何新增数据字段下逐位不变。
- I4. 同一种子同一数据下，机器人结果可复现（G8）。
- I5. `characters.json` 的 `lines` 里的生命/移速数字与同条目 `maxHp/speed` 一致（U5 加单元测试硬拦）。
- I6. `npm run stress` 的管线、判定阈值（59 fps、0 卡顿等）与 Area D 完全一致；Mac 压测结果不回退。
- I7. 离线包零外网请求。

### Risks and Mitigations

- **RK1 模拟耗时过大。** 单局最长可达数十分钟模拟时间，2000 怪场面下 36 局 + 探针可能超时。*缓解:* U1 先实测；拆分文件并行（KTD10）；探针用短窗口；仍不够则触发 Stop condition 呈报，而不是砍矩阵。
- **RK2 机器人走位弱导致整体偏难、误导调参。** *缓解:* 门槛下限给宽；机器人加入“进商人范围”“进传送门”的稳健逻辑；以真人一局为最终拍板（M2）。避免用“把怪调弱到机器人能过”掩盖机器人缺陷：每次调参需同时看分层死亡位置与 BOSS 耗时。
- **RK3 单变量连锁调参失控。** *缓解:* 校准按固定顺序（面板 → 曲线 → 经济 → BOSS → 异常卡）逐轮只动一类，每轮保存 `report` 快照到 `production/qa/evidence/balance/rounds/`，在汇报里用表列出每轮改动与指标变化。
- **RK4 迁移姿态特性字面量引入行为漂移。** *缓解:* KTD3 的“逐位一致”单元测试；迁移与调参分提交。
- **RK5 文案与数据两份数字漂移（BF1）。** *缓解:* I5 的单元测试；改全 grep 清单。
- **RK6 数据改动破坏 Area D 压测口径。** *缓解:* 红线“不降 `targetCap/maxEnemyShots`”；U11 复跑压测。
- **RK7 离线偏好/图鉴测试依赖 `localStorage` 与 `file://` 的浏览器差异。** *缓解:* 沿用既有 `addInitScript` 清理模式，测试只在同一 context 内跨刷新断言。
- **RK8 `package` 新增指纹校验后，开发中途误拦。** *缓解:* 拦截信息写明“先跑 `npm run balance`”；单元测试覆盖拒绝与放行两分支。

---

## Implementation Units

> 每个单元内的“测试”均为必须项。凡改玩法数据的单元，除 `npm run balance` 外必须保持 `npm run typecheck` 与 `npm run test:unit` 全绿。

### M1 — 双姿态与全 87 卡平衡校准 + 全链路自动化平衡硬门槛

#### U1. 机器人对齐真实配置、修正自身偏差，并先写硬门槛看红灯

- **Goal:** 让模拟与真实游戏同口径，并在动任何数据之前把门槛写好、测出当前基线。
- **Files:**
  - 修改 `tests/balance/bot.ts`
  - 新建 `tests/balance/gates.ts`
  - 新建 `tests/balance/baseline.test.ts`（一次性基线采集，U6 开始前归档）
  - 修改 `tests/balance/sweep.test.ts`（拆分见 U4）
  - 新建 `production/qa/evidence/balance/baseline-pre-tune.json`（由 U1 运行写出）
- **Behaviour:**
  - `playRun` 用 `buildRunConfig`（KTD1），新增选项 `character`（姿态 id）、`mainSchool`、`cutPolicy`（`'smart' | 'never'`）、`shopPolicy`、`limit`、`stationary`。
  - 修正 BF5 的死因误标：在每步前记录 `phase`，败北当步按“步前阶段”归因，`bossSeconds` 只统计真正结束或败北时的时长，并增加 `diedFloor / diedPhase`。
  - `BotReport` 升级为 v2（含 `stance`、`mainSchool`、`seed`、各层用时、BOSS 耗时、金币曲线、商店/剪卡事件、单卡伤害）。字段在 U4 固化。
  - `gates.ts` 写入 KTD9 的 G1–G8 初始提案常量与判定纯函数（输入 v2 报告，输出 `{id, pass, value, bound}`），常量旁注明含义。
  - 用当前未调参数据跑一遍基线：两姿态 × 若干种子，保存快照并**预期多数门槛为红**。
  - 实测单局耗时，写入汇报并据此固定矩阵规模（RK1）。
- **Tests / Verification:**
  - `tests/unit/` 新增对 `gates.ts` 判定纯函数的单元测试（人造报告覆盖通过/越界/缺数据）。
  - 单元测试断言 `playRun` 的 `run.merchantPlan` 非空，防止配置再次漂移（可用 `tests/balance` 外的最小夹具验证 `buildRunConfig` 含 `merchantPlan`）。
  - 基线快照存在，且种子 2 类型的“BOSS 内败北”被正确标为 `boss`。
- **Execution note:** 先测试后实现；本单元结束时门槛为红是预期状态，需在汇报里列出红灯清单作为调参起点。

#### U2. 商店与剪卡策略，货架构建抽成共享函数

- **Goal:** 机器人在局中真实使用商店（购买/刷新/回血）与剪卡，行为与 App 同源。
- **Files:**
  - 修改 `src/game/loot/merchant.ts`（新增行为中性的货架取书函数，如 `shelfBook`，沿用 `run.rng` 的原取用顺序）
  - 修改 `src/game/loot/index.ts`、`src/game/index.ts`（导出）
  - 修改 `src/app/game-app.ts`（商店循环改用该函数）
  - 修改 `tests/balance/bot.ts`（商店与剪卡策略）
  - 新建 `tests/unit/game/merchant-shelf.test.ts`
- **Behaviour:**
  - 商人处于 `present` 时，机器人朝其走并在 `field.merchant_reach` 内触发购物：优先升级已持有主流派卡，其次补缺槽位新卡，生命低于阈值时回血；有余金时按 `refreshPrice` 刷新至多 `shopPolicy` 限定次数。阈值与上限属于**机器人策略参数**，放 `tests/balance/gates.ts` 旁的 `policy.ts`，不进 `src/`。
  - 升级选卡时按 `cutPolicy`：`smart` 在有剩余剪刀且候选里存在“非主流派、未持有、不在已剪集”的卡时剪之（`sealUnownedCard`），槽位已满且必须腾位时 `sealOwnedCard`；`never` 完全不剪，用于 G6 对照。
  - 剪卡后按真实规则 `handledLevel += 1` 且不 `applyOffer`（BF11）。
  - 对齐升级重掷：按 `game-app.ts` 的 `rerolls` 实际语义（Outstanding Question 3）使用 `REFRESH_PRICES`。
- **Tests / Verification:**
  - `merchant-shelf.test.ts`：同种子下抽取后的货架与改造前逐位一致（用改造前的内联洗牌复刻作对照夹具），槽满/未满两分支。
  - 现有 `tests/unit/game/merchant.test.ts`、`cut.test.ts`、`economy.test.ts` 全绿。
  - 小型机器人冒烟：一局内至少发生一次购买和一次剪卡，`cutsHistory` 与机器人事件计数一致。
  - `npm run test:e2e` 中商店相关用例全绿（因 `game-app.ts` 被改动）。

#### U3. 六流派主副组合采样与 87 卡探针

- **Goal:** 覆盖六大流派主副组合与全 87 卡 Lv1–Lv5 的单卡强度证据。
- **Files:**
  - 修改 `tests/balance/bot.ts`（`mainSchool` 主流派偏好 + 种子派生的副流派）
  - 新建 `tests/balance/probe.ts`（逐卡探针）
  - 新建 `tests/balance/audit.cards.test.ts`
  - 新建 `tests/balance/sweep.schools.test.ts`
- **Behaviour:**
  - 先核实“六大流派”集合（Outstanding Question 1）。主流派偏好通过 `pickOffer` 的加权实现，副流派由 `seed` 确定性派生，保证可复现。
  - 探针按 KTD4：每卡 × Lv1–Lv5，固定种子、固定窗口、固定基线英雄；攻击卡读 `damageBreakdown`，非攻击卡读对照局差值。
  - 输出每卡 `{id, school, level, metric, value, share}` 与异常标记（零产出/碾压/非单调/已豁免）。
- **Tests / Verification:**
  - 探针纯函数（对照差值、同流派中位数、非单调检测）有单元测试，人造数据覆盖三类异常与豁免上限。
  - 87 张卡全部出现在探针输出里（数量 = 名册条数），缺一即失败。
  - 采样矩阵种子与流派组合可复现（同输入两次相同）。

#### U4. 结构化报告、汇总与硬门槛断言

- **Goal:** 一条 `npm run balance` 产出可复现的结构化报告、中文汇总，并以 G1–G8 断言。
- **Files:**
  - 新建 `tests/balance/report.ts`（报告 v2 schema、汇总生成）
  - 新建 `tests/balance/report.test.ts`（汇总 + 门槛断言，依赖前序测试写出的分片结果）
  - 修改 `tests/balance/sweep.test.ts` → 拆为 `sweep.stance.test.ts`（站桩 + 双姿态主扫）
  - 修改 `vitest.balance.config.ts`（多文件并行，保持超时）
  - 新建 `tools/balance-fingerprint.mjs`（`data/*.json` 内容指纹）
  - 写出 `production/qa/evidence/balance/{report.json, summary.md}`
- **Behaviour:**
  - `report.json`：`schemaVersion`、`fingerprint`、`gates[]`、`stances{…}`、`schools{…}`、`bosses{…}`、`economy{…}`、`cuts{…}`、`cards[]`、`runs[]`；时间戳单独字段，不参与 G8 比较。
  - `summary.md`：中文简短，结论先行（门槛全绿/红灯清单）、两姿态通关率、各层与 BOSS 耗时、整局时长、经济与剪卡要点、异常卡名单。
  - 分片结果由各测试文件写到 `production/qa/evidence/balance/parts/`，`report.test.ts` 汇总，避免跨 worker 共享内存。
  - 任何门槛失败时断言信息逐条列出 `id / 实测 / 界限`。
- **Tests / Verification:**
  - 报告 schema 与汇总生成的纯函数单元测试（含 G8 的“忽略时间戳后逐位相同”比较函数）。
  - 指纹工具单元测试：改任意 `data/*.json` 一字节指纹即变。
  - U4 完成时门槛仍可为红，但**报告与汇总必须完整产出**；这是 U6 的调参仪表盘。

#### U5. 数据驱动补丁：姿态特性参数与狂暴起算（按 KTD3、KTD6 条件触发）+ 文案一致性硬拦

- **Goal:** 为校准准备合规的数据旋钮，并拦住面板与文案不一致。
- **Files:**
  - 修改 `data/characters.json`（新增 `traitTuning`，值先等于旧字面量）
  - 修改 `src/content/characters.ts`（解析 `traitTuning`）、`src/game/cards/posture.ts`、`src/game/cards/index.ts`（改为读注入参数）
  - 视需要修改 `data/layers.json` 的 `rage`（新增可选 `scaleFrom`）、`src/content/` 的 `Layer` 解析、`src/game/layers/spawner.ts`（`rageMultipliers` 只读该字段）
  - 新建 `tests/unit/content/characters-consistency.test.ts`；修改 `tests/unit/game/spawner.test.ts`；新建/修改姿态特性相关单元测试（含“参数等于旧字面量时行为一致”）
- **Behaviour:**
  - **姿态特性参数化**：无条件执行（它修正既有红线违规，也是 R1 的旋钮）；值保持旧行为（`-500`、`3`、`+1`）。
  - **狂暴 `scaleFrom`**：**仅当** U6 第 2 轮仍证明纯数据无法同时达成 G2 与“第 3 层压迫”时才实现；缺省 `cap`，行为不变（I3）。未触发则本条标记“未需要”并在汇报里说明。
  - 一致性测试：`lines` 中“生命 N”“移速 N”必须等于同条目 `maxHp/speed`（I5）。
- **Tests / Verification:**
  - `no-hardcoded-constants`、架构边界守卫全绿；对 `posture.ts` 新增“无数字字面量”静态断言（沿用现有守卫扩一个符号清单项）。
  - 旧行为回归：默认 `traitTuning` 下 `tests/unit/game/cards/` 与整局 E2E 不变。
  - 若实现 `scaleFrom`：`timeAtTargetCap` 与 `rageMultipliers` 一致性用例通过。

#### U6. 数据校准迭代（面板 → 狂暴/怪潮 → 经济 → BOSS → 异常卡）

- **Goal:** 在 U1–U5 的仪表盘上，仅通过数据 JSON 把全部门槛调绿。
- **Files（只改数据，每轮保存快照到 `production/qa/evidence/balance/rounds/`）:**
  - 第 1 轮 面板：`data/characters.json`（`maxHp/speed/armor`，以及 `lines` 文案同步）
  - 第 2 轮 怪潮与狂暴：`data/layers.json`（`curve / spawnRate / hordeWaves / elites / rage / maxEnemyShots 不降`）、`data/enemies.json`（普通怪与精英血伤）、`data/combat_horde.json`（若与刷怪相关，先核实）
  - 第 3 轮 经济：`data/constants.json`（`refresh_prices` 延长为严格递增、`merchant.*`、`loot.*`、`cut.*`、`xp*`）
  - 第 4 轮 BOSS：`data/bosses.json`（`hp / enemyCapFactor / enemyCapMax / contactDamage / hazardDamage`）、`data/constants.json` 的 `boss_scaling`
  - 第 5 轮 异常卡：`data/cards_precision|barrage|melee|element|guard|summon|functional.json` 数值字段
  - 改全清单：数字改动后 `grep` 旧值于 `data/ui_text.json`、`data/characters.json` 的 `lines`、`tests/`、`docs/`、`README.md`，不留旧说法
- **Behaviour / Order:**
  1. 先让两姿态在第 1、2 层稳过（G2 的层通过率），把连射面板拉近追锋并保留各自特色（连射仍更脆、追锋仍更稳，差距显著缩小）。
  2. 再调怪潮与狂暴：站桩必败（G1）、第 3 层/狂暴压迫（G2 败局分布）、整局时长（G4）。
  3. 再调经济与商店：G5、G6。
  4. 再调 BOSS 时长（G3），最后清理探针异常卡（G7）。
  5. 每轮结束跑全量 `npm run balance`，对比上一轮快照，回退或继续。不得为过门槛改 `gates.ts` 的区间（KTD9）；若判断区间本身不合理，停下呈报（Stop conditions）。
- **Tests / Verification:**
  - 每轮 `npm run typecheck`、`npm run test:unit` 绿；`data/` 相关内容测试（`tests/unit/content/*`）绿。
  - 终轮 `npm run balance` 全部 G1–G8 为绿，并保存终态快照；汇报含每轮改动与指标对照表。
  - `git diff` 审核：`data/card_roster.json` 无改动，`src/` 仅含 U2、U5 范围内的改动。

#### U7. M1 收尾：全量本地门禁与审查交接

- **Goal:** M1 作为独立可合入里程碑停下，交唯一独立审查。
- **Verification:** `npm run typecheck`、`npm run test:unit`、`npm run balance`、`npm run build:single`、`npm run test:e2e` 全绿；贴出报告摘要、G1–G8 实测值、每轮调参表、基线 vs 终态对照。
- **Handoff:** 汇报 Stop conditions 是否触发、`scaleFrom` 是否实现、豁免表条目与原因；等待 Claude Code 只读 `ce-code-review`。

### M2 — `file://` 离线验收、文档收口、全量门禁与候选发包

#### U8. `file://` 离线双姿态开局与核心流程 E2E

- **Goal:** 补齐 BF17 的缺口。
- **Files:**
  - 新建 `tests/integration/offline.spec.ts`
  - 视需要把 `boot.spec.ts` 里的 `open / choose / settleInterface` 抽到 `tests/integration/helpers.ts` 并让两处共用（避免第三份拷贝）
- **Behaviour（均对 `dist-single/index.html` 的 `file://` 地址）:**
  - 对 `characters.json` 里每个姿态：标题 → 选姿态 → 进主战场，起始面板等于 `characters.json`（沿用动态读取，不写死 200/90），监听请求，断言零外网（I7）。
  - 核心交互：移动、暂停/继续、一次升级选卡，用 `window.game` 钩子推进到升级与商人/剪卡界面（若推进成本高，使用既有 `?scene=` 或种子化脚本入口，与现有用例同法）。
  - 持久化：同一浏览器上下文内设置一个偏好、解锁一条图鉴后刷新，两者保留；清理用 `addInitScript` 的既有模式。
  - 剪贴板被拒时战报回退框仍出现（可复用 `readability.spec.ts` 的结算夹具思路，不复制整段）。
- **Tests / Verification:** `npm run test:e2e` 全绿；用例对改动后的平衡数据不脆（不断言具体血量/时长数字）。

#### U9. `README.md` 同步与朋友试玩说明

- **Goal:** 文档与事实一致，朋友拿到包就知道怎么玩、怎么反馈。
- **Files:**
  - 修改 `README.md`：把第 22 行的“现状（2026-12-07）”改为 Area A–E 的当前状态（日期 `2026-12-09`），移除“召唤、反击、经济卡还在做”“六个流派全部做完才发给朋友”等过时说法，更新第 24 行的指向；其余章节按改动前旧说法 `grep` 复查
  - 新建 `FRIEND-GUIDE.md`（仓库根目录，KTD12）
- **Content:**
  - `FRIEND-GUIDE.md` 只写：怎么打开（双击 HTML，用常见浏览器，无需联网）、两种姿态一句话介绍、剪卡一句话介绍、怎么在结算页一键复制中文战报并发回；若剪贴板受限，复制弹出框里的文字；口吻自然克制，不堆解释。
  - **文案先在汇报里给出草稿，经 Huangyu 过目后再定稿。**
- **Tests / Verification:**
  - `tests/unit/tools/docs-structure.test.ts` 保持全绿（说明文件不在 `docs/` 根）。
  - `grep -n "2026-12-07\|还在做\|才发给朋友\|finish-friend-build" README.md` 无残留。
  - 说明里提到的界面文字（如“一键复制战报”按钮）与 `data/ui_text.json` 实际文案一致（人工比对并在汇报里列出对应键）。

#### U10. 打包脚本：随附汇总与说明，校验平衡指纹

- **Goal:** 候选包与平衡证据绑定，朋友包附带说明（KTD13）。
- **Files:**
  - 修改 `tools/package.mjs`（`packageGame` 增加注入的 `verifyBalance` 与 `copyExtras`）
  - 修改 `tests/unit/tools/package.test.ts`
  - 复用 `tools/balance-fingerprint.mjs`
- **Behaviour:**
  - 复制 HTML 之前：读取 `production/qa/evidence/balance/summary.md` 的指纹，与当前 `data/` 指纹比较；缺失或不一致则 `ok: false`，失败信息指向“先跑 `npm run balance`”。
  - 成功后把 `summary.md` 与 `FRIEND-GUIDE.md` 复制到 `release/` 下，命名与 HTML 同前缀（如 `CutSurvivor-v0.1.0-YYYYMMDD-HHMM.balance.md`、`….说明.md`）。
  - 保持步骤顺序与 `buildName` 行为不变；不把 `balance` 加入 `STEPS`（耗时长，由指纹校验兜底）。
- **Tests / Verification:** 注入式单元测试覆盖：指纹一致放行并复制三份文件、指纹缺失拒绝、指纹不一致拒绝、任一既有步骤失败仍不复制、`buildName` 既有断言不变。

#### U11. 全量门禁与 Mac 2000 怪压测零回退

- **Goal:** 证明校准没有引入功能故障或帧率回退（R10）。
- **Steps:** `npm run typecheck` → `npm run test:unit` → `npm run balance` → `npm run build:single` → `npm run test:e2e` → 在 Mac 上 `npm run stress`（真实主战场、全屏、非软件渲染，沿用 Area D 的判定）。
- **Verification:**
  - 压测 JSON 与截图存入 `production/qa/evidence/horde-stress/`，对照 Area D 记录（60.0 fps、0.00% 慢帧、0 卡顿、最长帧 ≤ 约 18–19 ms、`overflow 0`、`leaks 0`）；任一项回退即触发 Stop condition。
  - 满场起点因 `rage` 数据变化会变，需在汇报里说明新 `timeAtTargetCap`，不视为回退。
  - `data/card_roster.json` 与架构守卫零违规的 `git diff` 证据。

#### U12. 候选单文件包与真人试玩衔接

- **Goal:** 产出候选包并把最终手感拍板交给 Huangyu。
- **Steps:**
  1. 确认工作区为 M1 + M2 全部合入后的干净状态、`balance` 全绿且指纹与当前 `data/` 一致。
  2. `npm run package`，得到 `release/CutSurvivor-v0.1.0-YYYYMMDD-HHMM.html` 及同前缀的平衡汇总与朋友说明。
  3. 汇报给 Huangyu：文件路径、标题版本标签、平衡汇总要点，并请其**亲自玩一局**，重点看：连射是否仍有特色、前两层是否顺畅、第 3 层/狂暴是否压迫、BOSS 战节奏、商店是否有取舍、剪卡是否值得、战报复制是否顺畅。
- **Decision branch:**
  - **无偏差：** 直接定稿，把该 HTML（与说明）发给朋友，不再重打包。
  - **有偏差：** 只做**一轮**定向数值精修（仍只改数据，沿用 U6 的轮次快照），重新跑 `balance`、全量门禁、压测，再 `npm run package` 出最终包；第二轮仍有偏差则按 Stop conditions 呈报，由 Huangyu 决定。
- **Verification:** 包内版本标签与文件名一致；`release/` 里的 HTML 即 `dist-single/index.html` 被浏览器测试打开过的那一份（沿用既有保证）。

---

## Verification Contract

| 验收示例 | 证据 |
| :--- | :--- |
| AE1 双姿态强度对齐、站桩必败 | G1、G2 通过；`report.json` 中两姿态通关率与差值；站桩 6 局（2 姿态 × 3 种子）第 1 层阵亡 |
| AE2 BOSS 60–90 秒、整局 20–25 分钟 | G3、G4 通过；每 BOSS 耗时分位数；败局分层分布显示第 3 层/狂暴压迫 |
| AE3 商店与剪卡张力 | G5、G6 通过；刷新价严格递增的单元测试；有剪卡 vs 从不剪卡对照 |
| AE4 `file://` 离线双姿态与回退 | `offline.spec.ts` 全绿；零外网请求；跨刷新持久化；剪贴板被拒的回退框 |
| AE5 全量门禁、Mac 压测、候选包 | U11 全部命令绿 + 压测证据；`release/` 出现候选 HTML、平衡汇总、朋友说明；`git diff` 证明名册与架构边界零违规 |
| R7 数据驱动红线 | `no-hardcoded-constants` + 架构边界守卫全绿且未放宽；姿态特性参数化测试 |
| R12 串行里程碑 | M1、M2 各自本地全绿并经 Claude Code 只读 `ce-code-review`；阻断级（P0/P1，附 `file:line` 触发路径）全部清零 |

**里程碑出口命令（每个里程碑都要在汇报里贴真实输出摘要）：**

```text
npm run typecheck
npm run test:unit
npm run balance          # M1、M2 均需
npm run build:single
npm run test:e2e
npm run stress           # 仅 M2（Mac 实机）
npm run package          # 仅 M2 的 U12
```

## Definition of Done

**M1 完成：**
- [ ] 机器人使用 `buildRunConfig`，模拟中商人会到访；商店与剪卡决策走共享原语；货架构建只有一处实现。
- [ ] `tests/balance/` 覆盖双姿态、六流派采样、商店、剪卡与 87 卡探针；输出 `report.json` v2 与中文 `summary.md`，含数据指纹。
- [ ] G1–G8 全绿且区间未被事后放宽；终态快照与每轮调参表已留存。
- [ ] 姿态特性字面量已迁入数据；`characters.json` 文案与数值一致有单元测试硬拦；`scaleFrom` 仅在必要时实现并有测试。
- [ ] `data/card_roster.json` 无改动；`src/game/` 零新增硬编码；五阶段顺序与全部守卫未放宽。
- [ ] `typecheck / test:unit / balance / build:single / test:e2e` 全绿，并经 Claude Code 唯一只读审查，阻断级清零。

**M2 完成：**
- [ ] `offline.spec.ts` 通过，覆盖双姿态离线开局、核心交互、跨刷新持久化与剪贴板回退。
- [ ] `README.md` 与事实一致，旧说法无残留；`FRIEND-GUIDE.md` 经 Huangyu 过目。
- [ ] `package.mjs` 校验平衡指纹并随附汇总与说明，单元测试覆盖放行与拒绝。
- [ ] 全量门禁与 Mac 2000 怪压测零回退，证据入 `production/qa/evidence/`。
- [ ] `release/` 下产出 `CutSurvivor-v0.1.0-*.html` 候选包及随附文件，并经 Claude Code 唯一只读审查，阻断级清零。
- [ ] 已交 Huangyu 真人试玩一局；无偏差即定稿，有偏差已完成唯一一轮定向精修并重新验收。

**收官后（不属本计划写入范围，仅提示）：** 按 `ce-compound` 把本区域的非显然经验（如“机器人缺 `merchantPlan` 导致商店从未被模拟”“狂暴血伤起算点滞后”“姿态特性字面量违反红线”“指纹绑定出包”）沉淀到 `docs/solutions/`。
