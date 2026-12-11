---
title: v0.1.7 反馈响应平衡包 - Plan
type: feat
date: 2026-12-11
topic: v0-1-7-feedback-response
origin: docs/brainstorms/2026-12-11-v0-1-7-feedback-response-requirements.md
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-brainstorm
artifact_readiness: implementation-ready
execution: code
---

# v0.1.7 反馈响应平衡包 - Plan

## Goal Capsule

- **Objective:** 一局从头到尾，玩家始终有值得花掉的钱、满级弱卡有回报、boss 与精英战存在翻车风险、战报把每只精英的结局写全、后期怪潮不卡。
- **Means:** 商人侧购买力锚定定价 + 付费删卡 + 结余转分（KTD1、KTD2、KTD4），弱卡填谷（U6），boss/精英既有招式强化（U7），精英结局记账（KTD3），怪潮热点逐项消除（KTD7）。
- **Authority:** 产品行为以 `docs/brainstorms/2026-12-11-v0-1-7-feedback-response-requirements.md` 的 R1–R12 为准；实现机制以本计划的 KTD 为准；两者冲突时 R 优先，单元与 AE 只引用不改写。
- **Execution Profile:** 4 个里程碑（PR1 经济 / PR2 记录 / PR3 平衡 / PR4 性能）、8 个单元。每段从最新干净 `main` 切特性分支实现，本地门禁全绿即停等独立审查；上一段未合入不领下一段。
- **Stop Conditions:** 门禁红、或某个数值档位必须越出 R1 的 2–4 分钟区间才能成立时，停下汇报；不自行放宽区间、不改 R 文本。
- **Finishing:** 由第三方开发 AI 按里程碑实现，独立只读 `ce-code-review` 0 阻断后合入本地 `main`。

---

## Product Contract

### Summary

响应 v0.1.7 试玩战报与口头反馈「经济膨胀来了」，做一轮整体平衡包：商人卡价锚定购买力并新增付费删卡、结余金币转分数，弱卡（抹除、光环优先）填谷但不削超模，boss/精英靠招式机制收紧威胁，精英「放弃」补记结局事件，后期怪潮卡顿清零。

### Problem Frame

试玩者一局 32:24 通关（15,048 杀、Lv28），第 25 分钟起金币失去意义：总收入 22,708 金、结余 7,249（32%）闲置，t=833 一次清空货架 4 张卡；一张卡的实价从开局约 9 分钟收入滑到后期约 2.7 分钟收入，购买决策退化成扫货。

同一局全程承伤只有 2,015（血上限 330，最低血线 98），三场 boss 战合计打出 520 伤害；满级投资也出现无回报：抹除 Lv5 只占 4.4% 伤害。数据侧有两个洞：精英出现 8 次、击杀 6 次，boss 开战会把未击杀精英静默清除且不进战报；换层事件顺序不一致。性能上 27–31 分钟怪潮（怪物 130–189）出现 16 次超过 30 毫秒的停顿。经济修复此前在饥荒与膨胀之间来回过冲，这轮改用购买力区间锚定，避免第三次过冲。

### Key Decisions

- **经济目标定为「宽裕但有追求」。** (session-settled: user-directed — chosen over 紧张取舍型、宽裕爽感型: 后期仍有购买决策但不压低试错空间) Governs R1–R4, R12。
- **sink 集中在商人，不做战前消耗品新系统。** (session-settled: user-directed — chosen over 消耗品备战、最小闭环: 复用商人流程，追求感来自取舍决策而不是分数数字) Governs R2, R3。
- **填谷不削峰。** (session-settled: user-directed — chosen over 削峰+填谷、只定性验收: 构筑 carry 卡独大是合理奖励，问题只在满级弱卡无回报) Governs R5, R6。
- **威胁收紧走 boss/精英招式机制强化。** (session-settled: user-directed — chosen over 纯数值上调、推迟下轮: boss 战合计 520 承伤的根子是招式没有存在感) Governs R7, R8。
- **威胁强化的形态是强化既有招式，不新增招式。** (session-settled: user-directed — chosen over 新增招式、只调伤害系数: 每个 boss 改 1–2 处机制向参数，精英同理，复用已有预警与判定管线) Governs R7, R8。
- **剪卡机制照 round-two 设计不动，只加删卡。** (session-settled: user-directed — chosen over 剪卡收费化、奖励换非经济加成: 不推翻当天刚定的剪卡奖励方向) Governs R2, R3。
- **验收信号锁定五条基线。** (session-settled: user-approved — 五条信号全部认可，作为下轮试玩对表基准) 见 Success Criteria。

### How This Work Fits Together

本文档覆盖 v0.1.7 反馈的五簇问题，合成一轮整体平衡包。

- 上游需求 `docs/brainstorms/2026-12-11-v0-1-7-playtest-round-two-requirements.md`：「金币整体放大」是本轮经济膨胀的直接上游。**Shares** 数值基础；精英修复与本轮 R9 互补。
- U9 双显卡压测（`docs/plans/2026-12-11-0225-feat-hero-top-damage-panel-perf-monitor-plan.md` 收尾实测）：**Depends on** R11 的卡顿修复，**推迟到** V0.2.0。
- 上游 R10–R11 数值曲线跑分校准：**Shares** 本轮验收数值口径，**Can proceed independently of** 本文档其余部分。

### Requirements

**经济（商人与购买力）**

- R1. 卡牌购买力全期锚定：任意时点一张卡的价格约等于当时 2–4 分钟的收入。
- R2. 商人新增付费删卡服务：付金币从牌组永久移除一张卡（起手武器与剪卡封存的卡不在候选内），价格高于单卡购买价并遵守 R1 的锚定。
- R3. 已有付费服务（重掷、货架刷新）只改价格不挪位置：重掷留在升级选卡页、货架刷新留在商人，重新定价进入 R1 区间，后期不再出现一次清空货架的扫货。
- R4. 局末结余金币按比例转为结算分数展示。
- R12. 经济组承诺把局末结余压到验收表经济信号的水平（结余占比），手段在 R1–R3 内由 Planning 选择。

**卡牌**

- R5. 弱卡填谷：任何卡拉到满级后在局内有可感知的存在感，优先处理抹除、光环；用数值或小幅机制调整，不改卡牌身份。
- R6. 不削峰：追踪剑、专精、火系不做强度下调。

**威胁**

- R7. boss 招式机制强化使 boss 战具有翻车风险，只上调数值不算达标。
- R8. 精英威胁上调到有翻车风险，小怪承伤曲线保持现状。

**记录**

- R9. 精英结局必有记录：每只出现的精英在战报里有结局事件（击杀或放弃），boss 开战清除、进传送门放弃、对局结束时仍存活三条触发都要记。
- R10. 换层事件顺序固定：「首领倒下」先于「进入下一层」。

**性能**

- R11. 后期怪潮段（27–31 分钟、怪物 130–189 的场景）不出现超过 30 毫秒的停顿。

### Key Flows

- F1. 商人消费流
  - **Trigger:** 玩家进入商人。
  - **Steps:** 看货架 → 买卡 / 删卡（选中后展示价格与永久移除后果，确认才成交、默认可取消）/ 刷新货架；任一笔价格都落在 R1 区间内。重掷仍在升级选卡页（R3）。
  - **Covers:** R1, R2, R3
- F2. 精英结局流
  - **Trigger:** 精英出现。
  - **Steps:** 被击杀记「击杀精英」；被放弃时记「精英放弃」——boss 开战清场、进传送门、对局结束三条触发都要写进战报。
  - **Covers:** R9
- F3. 结余转化流
  - **Trigger:** 对局结算（胜利或失败）。
  - **Steps:** 结余金币按比例折算成分数，写进结算页与剪贴板战报。
  - **Covers:** R4

### Acceptance Examples

- AE1.
  - **Covers** R1, R3.
  - **Given** 开局（约 50 金/分钟）、中段（约 800 金/分钟）、第 25 分钟（约 1000 金/分钟）三个时点。
  - **When** 玩家查看商人货架。
  - **Then** 三个时点的单卡价格都折合 2–4 分钟收入，且货架不能被一次扫空。
- AE2.
  - **Covers** R9.
  - **Given** boss 开战时场上还有一只未击杀精英。
  - **When** boss 战开始。
  - **Then** 战报出现该精英的放弃结局事件。
- AE3.
  - **Covers** R2.
  - **Given** 玩家牌组已成型、金币有结余。
  - **When** 玩家在商人处选中一张候选卡，经确认后付费删卡。
  - **Then** 牌组移除一张卡、金币按 R1 区间扣费，删卡后货架与牌组状态一致。

### Success Criteria

下轮试玩对表，五条全达标才算这轮响应完成。

| 信号 | 目标 | v0.1.7 基线 |
| --- | --- | --- |
| 经济（R1, R4, R12） | 购买力全期落在 2–4 分钟区间；局末结余 ≤ 总收入 15% | 一张卡 9 分钟→2.7 分钟收入；结余 32% |
| 卡牌（R5） | 伤害类 Lv5 卡伤害占比 ≥ 5%，非伤害类按身份指标（KTD6） | 抹除 Lv5 占 4.4% |
| 威胁（R7, R8） | boss/精英承伤占比 ≥ 35%；逐场 boss 战内最低血线跌破 25%；精英战有独立承伤或濒危信号 | 承伤占比 26%；boss 战内最低约 31.5% |
| 记录（R9, R10） | 每只精英出现必有结局记录；换层事件顺序一致 | 出现 8 / 击杀 6 |
| 性能（R11） | 27–31 分钟怪潮段内 >30 毫秒停顿 = 0（同环境 Apple M5 / 60Hz） | 16 次 |

### Scope Boundaries

- 不削峰：追踪剑、专精、火系不动（R6）。
- 小怪承伤曲线不动（R8）。
- 剪卡机制与奖励体系（含剪卡金币奖励）不动。
- 性能只修后期怪潮卡顿；U9 双显卡压测推迟到 V0.2.0。
- 新卡、新流派、剪卡玩法扩展不在本轮。
- 数据图表时间线不加精英标记（本计划默认不做，见 Open Questions）。
- 若商人侧一轮做不完，取舍顺序：删卡 > 重定价 > 结余转化。

### Assumptions

- 单局战报（种子 1、单人）的信号足以定方向；所有数值档位标注「跑分校准」，以 `npm run balance` 与下轮试玩为准。
- 结余转分数所需的分数系统当前不存在，R4 需要新增展示层（KTD4）。
- 经济、卡牌、威胁数值分别在 `data/constants.json`、`data/cards_*.json`、`data/layers.json`、`data/bosses.json`。
- 与上游 round-two 需求共存；其精英修复若先落地，R9 仍保留 boss 开战、传送门、对局结束三条记账路径。

### Open Questions

- 数据图表的时间线是否加精英标记：**不阻塞**，本轮不做，留待下轮反馈决定。
- 删卡与转分的具体数值档位：**不阻塞**，KTD2/KTD4 给机制与起步值，跑分校准。

---

## Planning Contract

### Key Technical Decisions

- KTD1. 定价锚定用**基准收入曲率归一化**，不用实测入账。新增 `data/constants.json` 的 `merchant.income_reference`（t 秒 → 金/分钟，起步 `[[0,60],[180,400],[450,800],[1500,1000]]`，跑分校准），把 `priceScale(run)`（`src/game/loot/merchant.ts:53-55`）从「每分钟 +8%」改成「`incomeRateAt(run.t) / incomeRateAt(0)`」，并删除 `merchant.price_per_minute` 与 `src/content/constants.ts` 的 `pricePerMinute`，让收入曲线成为**唯一**时间缩放口径：`cardPrice`（`merchant.ts:58-68`）、`refreshPrice`（`:77-79`）、`healPrice`（`:82-84`）、升级页重掷（`src/app/game-app.ts:614`）、平衡侧 `visitScales`（`tests/balance/report.ts:230-233`）全部改读同一条曲线。基础价按「目标分钟数 × 开局收入率」重定，不新增第二套定价公式。理由：锚定实测入账会让贪婪（`goldBonus`，`run.ts:478-484`）被定价吸收，玩家点贪婪等于白点；锚纯预算曲线（`loot.income_by_time`）又与赏金、剪卡直接入账脱节，且开局实测只有约 50 金/分钟，与曲线 250 差 5 倍。按基准曲率定价后，贪婪变成实打实的折扣，R1 的三个时点由构造满足。
- KTD2. 删卡的原子操作放在 `src/game/loot/merchant.ts`，与 `buyCard` / `buyHeal` 同形；「永久移除」需要**独立排除集** `run.cards.deleted`，绝不复用 `run.cards.sealed`。复用 `sealed` 会连带抬 boss 血量（`src/game/boss/fight.ts:248`）、生成剪卡招式轨（`:255`）、减少剩余剪刀（`src/game/cut/cut.ts:51`），直接违反「剪卡不动」；只从 `owned`/`cardStates` 移除又会让 `buildOfferPool`（`src/game/cards/pool.ts:43` 是现有唯一排除通道）把卡当新卡重新发出。新增 `deletePrice`、`buyDelete`、`canDelete`、`removeCard`：价格 = `delete_base_price`（3 分钟收入档）× `priceScale` × `deletePremium^min(deletes, premium_cap_count)`，使任意次删卡都不越过 R1 的 4 分钟上限，且始终高于封顶后的单卡价（2.6 × 1.32 ≈ 3.4 分钟）；候选排除 `run.startingWeapon` 与 `run.cards.sealed`；删卡计入独立的 `deletes` 计数，不计入 `cardPurchases`、也不计入 G5 的每次到访购买数。删除后调用 `refreshRunStats`（`src/game/world/run.ts:429`）重建派生值，再 `restockShelf`（`merchant.ts:154-167`）刷新货架。
- KTD3. 精英结局记在 game 层，`run.telemetry.eliteOutcomes: { id, name, outcome: 'killed' | 'abandoned', reason, t }[]`（与 `cutsHistory`（`src/game/world/contracts.ts:132`、`src/game/world/run.ts:283`）同形同序）只承载**结局**，四处写入：击杀在 `run.ts:608` 的奖励结算；boss 开战清场在 `src/game/boss/fight.ts:232-240`；换层清场在 `src/game/layers/transition.ts`（`advanceLayer` 清空敌人之前）；对局结束在 `run.ts:614`（败北）与 `fight.ts:534`（胜利）。开战路径唯一（`fight.ts:202` 的 `enterPortal`），所以 `reason` 只有「传送门 / 换层 / 对局结束」三种，不加来源参数。「精英出现」继续由 `src/app/recorder.ts:140-142` 的场上集合 diff 产出，结局只由新列表差异产出，两个来源各司其职。战报落点是数据文件的 `[事件]` 段（`src/app/run-file.ts:68-70`，v0.1.7 基线数字正出自这里）：图表页签固定八项且 `MARK_NAMES` 只认五种标记、`reportText` 没有事件段，因此不声称这两个界面会显示精英结局。顺手纠正 `fight.ts:232` 注释与 `:233` 行为的矛盾（`!e.reward` 过滤把带奖励精英一并清掉）：行为保留「清场」，注释改成实话并在清场时补记放弃结局。
- KTD4. 结余转分走报告模型，不新增分数系统。`Report`（`src/app/report.ts:36`、`:105-135`）增加 `gold` 与 `score`，比率来自 `data/constants.json` 的 `settlement.score_per_gold`（起步 1:1）；`settlementView`（`src/app/game-app.ts:477-506`）在 `stats` 末尾加相邻两行，标签带换算出处（模板走 `data/ui_text.json`），结余为 0 时两行都不显示；`reportText`（`report.ts:169-`）那一行同时打印结余与分数，不只留一个无出处的分数；`src/app/run-file.ts` 复用同一模型，新字段随存档同步。降级形态：时间不足时只保留结算页两行、不进剪贴板战报，不砍整项。
- KTD5. R12 用**观测行**验收，不新立门禁。平衡汇总（`tests/balance/report.ts:276` 的结论区）新增两行观测：三个时点的「卡价折合分钟收入」与「局末结余占比」；不把它们做成 pass/fail，也不改 `tools/package.mjs:54` 的出包前置结论。理由：购买力比率在 KTD1 的构造下恒等于目标分钟数（价与验收曲线同源），做成门禁只会拦住改错基础价这一类错误，那已由 U1 的单测覆盖；而「结余上限」型门禁仓库上一轮刚以买空货架比例取代过，重加等于复活被否的机制。`tests/balance/policy.ts` 的 `ShopPolicy` 仍增加 `maxDeletes` 与「牌组满时删最弱卡」（最弱卡按 probe 的 `strength` / `dominance` 选，不写死卡 ID），目的是让 bot 真的走一遍删卡流程、让观测行反映有 sink 的世界。
- KTD6. 存在感按身份指标验收，绝不一律套伤害占比。`w_erase`（抹除）与 `w_aura`（光环）都是伤害卡——光环五级只有 `damage` / `cooldown` / `radius` / `duration` / `tick`，没有减速字段——两者都按「Lv5 伤害占比 ≥ 5%」验收；真正的减速卡是 `p_slowaura`（`slowRadius` / `slowAmount`，见 `src/game/cards/bonuses.ts:48-50`），它的指标是「减速覆盖敌人·秒 / 全场敌人·秒」；`p_greed` 走「贪婪带来的额外金币 / 基准收入」。指标常量与探针在 `tests/balance/probe.ts`、`tests/balance/audit.cards.test.ts`，不进 `src/`。理由：`damageBreakdown` 口径对零伤害辅助卡永远不会产出占比行，拿它验收贪婪必然假红。
- KTD7. 性能按「先立基准再逐项消」的顺序做，证据只认真实主舞台。基准用 `npm run build:stress` 的压测页在真实显卡上跑出 27–31 分钟等价负载（怪物 130–189）的 hitch 计数与最长停顿，作为 U8 对照表首行。修复顺序按每帧工作量排序：召唤物合批（`src/render/stage.ts:246-254` 目前逐个 `acquire`/`update`，而敌人已走 `batch.crowd` 合批 `:176-243`）→ 光环全遍历（`src/game/enemies/ai.ts:164-184` 双循环）→ 每步两次全量插格（`ai.ts:216` 与 `src/game/world/run.ts:535`）→ `nearestEnemy` 线性扫描（`src/game/enemies/runtime.ts:333-361`）→ 每弹每帧 trails（`stage.ts:257-265`）。每项单独提交并附前后数据；禁软渲染证据、禁每帧重建几何、禁改 `stepRun` 五阶段顺序。
- KTD8. 填谷只动数据与卡内既有机制，不动卡牌身份。首批对象是 `data/cards_element.json` 的 `w_erase` 与 `data/cards_melee.json:380` 的 `w_aura` 的 `levels` 数值；其余候选按现有探针输出选取——G7 的 `strength` 低于 `GATE_BOUNDS.strengthMin`，或落在本流派同层末位——按规则逐个处理，不按卡 ID 写死。机制向调整限于该卡已有字段，不新增 behaviour 类型、不改 `data/card_roster.json`。

### High-Level Technical Design

经济侧只有一条收入入口、四类支出出口，本轮只动出口与定价：

```mermaid
flowchart TB
  K[kill / pickup] --> G[grantGold<br/>goldBonus 乘区]
  G --> Purse[run.gold]
  Budget[loot.income_by_time<br/>预算曲线] --> K
  Curve[merchant.income_reference<br/>基准曲率] --> Scale[priceScale<br/>= rate t / rate 0]
  Scale --> Card[cardPrice]
  Scale --> Del[deletePrice 新增]
  Scale --> Refresh[refreshPrice]
  Scale --> Heal[healPrice]
  Purse --> Card
  Purse --> Del
  Purse --> Refresh
  Purse --> Heal
  Purse --> Score[结余转分数 R4]
```

精英结局只有一个来源，读侧不猜：

```mermaid
flowchart TB
  Tele[telemetry.eliteOutcomes]
  Kill[击杀: run.ts:608] --> Tele
  Boss[开战清场: fight.ts:232-240<br/>reason = 传送门] --> Tele
  Layer[换层清场: transition.ts] --> Tele
  End[对局结束: run.ts:614 / fight.ts:534] --> Tele
  Tele --> Rec[recorder 差异<br/>击杀精英 / 精英放弃]
  Alive[场上精英集合 diff<br/>recorder.ts:140-142] --> Rec2[精英出现]
  Rec --> File[数据文件 事件段<br/>run-file.ts:68-70]
  Rec2 --> File
```

### Sequencing

PR1 经济四单元先落，因为它改的是所有后续平衡观察的基线（价格、sink、观测口径）；PR2 记录独立但排在 PR1 之后，避免同时改 `tests/balance` 与 `src/app/recorder.ts` 附近的同一批断言；PR3 平衡在 PR1 定完价格后调卡与威胁数值才有意义；PR4 性能最后，避免在数值调整期间反复重测。

### Risks & Dependencies

- 购买力观测与定价同源（KTD5），它发现不了「收入曲线与实测入账漂移」；漂移只能靠下轮试玩与 G10 之外的结余观测发现，这是刻意取舍。
- 出包前置结论文案本轮不改（`tools/package.mjs:54`），若后续真要新增门禁，需同步 `tests/unit/tools/package.test.ts:9`、`:80`。
- 定价下调早期卡价会抬高早期购买频次，可能顶到 G5 的「每次到访 ≤2 件」；冲突时调基础分钟数而不是放宽 G5。
- 性能证据受机器影响：必须在同一台机器、同一次会话内做前后对照，且记录空载基线。

---

## Implementation Units

### PR1: 经济（M1）

Waits on: 无。从最新干净 `main` 切 `feat/m1-economy`。

### U1. 购买力锚定与重定价

- **Goal:** 任意时点的单卡价格都约等于 2–4 分钟收入，货架不再被一次扫空。
- **Requirements:** R1, R3（AE1 验收）。
- **Files:** `data/constants.json`（新增 `merchant.income_reference`；重定 `card_base_price_new`、`card_base_price_upgrade`、`heal_base_price`、`refresh_prices` 5 档；新增 `premium_cap_count`；删除 `price_per_minute`）、`src/content/constants.ts`（新字段透出、删 `pricePerMinute`）、`src/game/loot/merchant.ts:47-84`、`src/app/game-app.ts:614`、`:682-683`、`tests/balance/report.ts:230-233`（`visitScales` 改用同一曲线）。
- **Approach:** 按 KTD1 把 `priceScale` 换成基准曲率归一化，基础价按「目标分钟数 × 开局收入率」重定（新卡 2.6 分钟、升级 2.0 分钟、回血 2.0 分钟、刷新 2–4 分钟递增，全为跑分校准起步值），并给 `purchasePremium` 加 `premium_cap_count`（起步 2 次封顶）把最坏档压在 4 分钟内。刷新价只重定表内 5 档进区间，表尾外推沿用 `rerollCost` 现行为、不加上限（越往后越贵，不违反 R1）。
- **Test Scenarios:** 开局、中段、第 25 分钟三个时点断言 `cardPrice / incomeRateAt(t)` ∈ [2,4]（含封顶后的最坏档）；断言重定后的 5 档刷新价折合分钟数落在区间内；断言四张货架总价 ≥ 8 分钟收入，即一次扫空不可能；断言 `priceScale` 单调不减、`t=0` 时为 1。
- **Verification:** `npm run typecheck`、`npm run test:unit`，新增单测 `tests/unit/game/merchant-price.test.ts`。

### U2. 商人付费删卡

- **Goal:** 玩家能付金币把牌组里的一张卡永久移除，价格高于单卡价且仍落在 R1 区间。
- **Requirements:** R2（AE3 验收）、F1。
- **Files:** `src/game/loot/merchant.ts`（`deletePrice`、`buyDelete`、`canDelete`、`removeCard`）、`src/game/cards/pool.ts`（排除集）、`src/game/cards/apply.ts`（悟道目标排除）、`src/game/world/contracts.ts` 与 `src/game/world/run.ts`（`run.cards.deleted` 初始化）、`src/app/game-app.ts:663-717`（`shop()`）、`src/ui/screens/sheets.ts`（分页候选页）、`src/ui/index.ts`、`src/app/recorder.ts:91-93`、`data/constants.json`（`delete_base_price`、`deletePremium`、`premium_cap_count`）、`data/ui_text.json`。
- **Approach:** 按 KTD2 实现原语与独立排除集 `run.cards.deleted`（货架、升级页、悟道、精英奖励四处统一按它过滤，`sealed` 一概不碰）。界面三段：商店主屏把「删卡」作为第三个按钮并显示当前价格；候选页一屏五张（沿用 `showSheet` 上限 5 张）配「上一页 / 下一页 / 返回」，每张显示卡名、当前 Lv 与该次价格，无候选或金币不足时置灰；确认页展示价格与「本局永久移除：货架、悟道、升级页都不会再出现」，取消在第一位。成交后 `refreshRunStats` + `restockShelf` + 记 `note` 事件，回候选页可继续删。
- **Test Scenarios:** 真实结算级——构造满槽牌组，调用删卡原语后断言 `run.gold` 按价格扣减、`run.cardStates` 少一张、`run.cards.deleted` 多一条、`run.cards.sealed` 数量不变；断言该卡在后续 `buildOfferPool` 输出、货架、悟道目标里都不再出现；连续删到封顶后断言价格仍 ≤ 4 分钟收入；金币不足时原语返回 false 且状态不变；起手武器与封存卡不在候选。
- **Verification:** `npm run test:unit`、`npm run build:single`，并人工核验商人页三段流程（截图留档）。

### U3. 结余金币转分数

- **Goal:** 局末结余金币在结算页与战报里以带出处的分数形式出现。
- **Requirements:** R4、F3。
- **Files:** `src/app/report.ts:36`（`Report` 类型）、`:105-135`（`buildReport`）、`:169-`（`reportText`）、`src/app/game-app.ts:477-506`、`src/app/run-file.ts`、`data/constants.json`（`settlement.score_per_gold`）、`data/ui_text.json`。
- **Approach:** 按 KTD4 在 `Report` 增加 `gold` 与 `score`，结算页 `stats` 末尾两行、标签写出换算出处；结余为 0 时两行都不显示；剪贴板战报一行同时打印结余与分数；存档数据文件沿用同一模型。
- **Test Scenarios:** 用真实 `endRun` 路径（跑完 `stepRun` 到结算）断言 `report.gold === run.gold`、`report.score === round(gold × ratio)`；断言结算视图含两行且剪贴板文本同一行含两个数值；结余为 0 时两行都不出现；比率为 0 时不出现分数行。
- **Verification:** `npm run test:unit`、`npm run test:e2e`（结算页截图）。

### U4. 平衡观测行与 bot 删卡策略

- **Goal:** 平衡汇总能直接读出购买力与结余两个经济指标，bot 会走删卡流程。
- **Requirements:** R12（交付可见性）、R1 的持续观察。
- **Files:** `tests/balance/report.ts`（结论区两行观测）、`tests/balance/policy.ts`（`ShopPolicy` 增 `maxDeletes`）、`tests/balance/bot.ts`、`tests/balance/gates.ts`（如有需要，仅在汇总里暴露到访时间与货架价字段）。
- **Approach:** 按 KTD5 只加观测输出、不加 pass/fail，不动 `tools/package.mjs` 的出包前置；bot 在牌组满时按 probe 的 `strength` / `dominance` 删最弱卡，删除次数受 `maxDeletes` 限制。
- **Test Scenarios:** 跑一轮平衡后断言汇总文本含「卡价折合分钟」与「结余占比」两行且数值来自真实运行；断言 bot 在一次对局中至少执行过一次删卡（用事件断言，`eliteOutcomes` 之外单独计数）；断言删卡没有把 G5 的「每次到访购买数」算进去。
- **Verification:** `npm run balance` 全绿并输出两行观测。

### PR2: 记录（M2）

Waits on: PR1 已合入（同一批 `tests/balance` 与门禁结论文件，避免并行冲突）。

### U5. 精英结局与换层事件顺序

- **Goal:** 每只出现的精英在战报里都有结局，换层事件顺序固定。
- **Requirements:** R9, R10（AE2 验收）、F2。
- **Files:** `src/game/world/contracts.ts:132` 附近（`eliteOutcomes` 类型）、`src/game/world/run.ts:283`（初始化）、`:608`（击杀）、`:614`（败北）、`src/game/boss/fight.ts:212-240`（开战清场、注释纠正）、`:534`（胜利）、`src/game/layers/transition.ts`（换层清场）、`src/app/recorder.ts:116-148`（结局差异 + 顺序修复）、`src/app/run-file.ts:68-70`（事件段）、`data/ui_text.json`（放弃理由文案）。
- **Approach:** 按 KTD3 让 game 层写结局列表（四处），recorder 只做差异；「精英出现」仍由场上集合 diff 产出。顺手修 R10——把「首领倒下」的判定提到「进入下一层」之前（`recorder.ts:124` 与 `:129` 顺序互换，保留 `:127-128` 注释解释的旧楼层查找），并纠正 `fight.ts:232` 与 `:233` 注释与行为的矛盾。
- **Test Scenarios:** 四条真实结算路径各一条——(a) 场上有存活精英时进传送门开战，断言新增 `abandoned` 且 `reason` 为传送门；(b) 击杀精英断言 `killed`；(c) boss 倒下换层时仍有存活精英，断言新增 `abandoned` 且 `reason` 为换层；(d) 对局结束时仍存活断言 `abandoned` 且 `reason` 为对局结束。再加一条顺序测试：同一步内掉血清层，断言事件序列里「首领倒下」在「进入下一层」之前。全部跑完整 `stepRun` / `launch`，不断言中间结构。
- **Verification:** `npm run test:unit`；另加一条断言：`run-file` 生成的事件段文本包含该精英的放弃行（战报可读性由文本断言证明，不依赖截图）。

### PR3: 平衡（M3）

Waits on: PR1 已合入（价格与 sink 定稿后才有稳定的对比基线）。

### U6. 弱卡填谷（抹除、光环优先）

- **Goal:** 满级的抹除与光环在局内有可感知的作用，超模卡一个不动。
- **Requirements:** R5, R6。
- **Files:** `data/cards_element.json`（`w_erase` 的 `levels`）、`data/cards_melee.json:380`（`w_aura` 的 `levels`）、按探针结果补的其余弱卡数据文件；验证侧 `tests/balance/probe.ts`、`tests/balance/audit.cards.test.ts`。
- **Approach:** 按 KTD8 只改已有字段数值；抹除与光环都按伤害占比验收（KTD6）。其余候选按「G7 `strength` 低于 `strengthMin` 或本流派同层末位」这条规则从探针输出里选，按规则逐个处理，不按卡 ID 写死，也不为凑数新增 behaviour。
- **Test Scenarios:** 探针断言抹除 Lv5、光环 Lv5 伤害占比 ≥ 5%；断言贪婪的金币贡献占比达到 KTD6 定下的门槛；断言追踪剑、专精、火系三族强度指标不下降（R6 回归保护）。
- **Verification:** `npm run balance`（G7 支配度与强度下限不红）、`npm run test:unit`。

### U7. boss 与精英既有招式强化

- **Goal:** boss 战与精英战能把血线压到濒危，但不需要新招式。
- **Requirements:** R7, R8；威胁行的成功信号。
- **Files:** `data/bosses.json`（三个 boss 的既有 `moves` 与 `critical` 条目、`eliteMove`）、`data/enemies.json`（`elite_hunter` / `elite_warden` 已有参数字段）。
- **Approach:** 每个 boss 改 1–2 处机制向参数：弹幕密度、预警换伤害、冷却节奏（`bosses.json` 的 `count` / `warning` / `cooldown`），精英同理；数值温和跟上，不做纯伤害系数上调。不动小怪伤害曲线、不新增招式定义。
- **Test Scenarios:** 逐场 boss 战断言战内最低血线跌破 25%（用能打通的种子矩阵）；断言 boss/精英承伤占比 ≥ 35%（复用 bot 已有的承伤口径）；精英战断言有独立承伤或濒危信号；断言 boss 战时长仍落在 G3 的 50–90 秒中位窗口、单步掉血不超 G3 的 `bossMaxStepLoss`；断言小怪承伤曲线与改前一致。
- **Verification:** `npm run balance`、`npm run test:unit`。

### PR4: 性能（M4）

Waits on: PR3 已合入（数值定稿后再测，避免重复压测）。

### U8. 后期怪潮卡顿清零

- **Goal:** 27–31 分钟、怪物 130–189 的场景里不再出现超过 30 毫秒的停顿。
- **Requirements:** R11。
- **Files:** `src/render/stage.ts:176-265`、`src/game/enemies/ai.ts:164-241`、`src/game/world/run.ts:533-536`、`src/game/enemies/runtime.ts:333-361`、`src/devtools/stress/page.ts`、`tools/stress.mjs`。
- **Approach:** 按 KTD7 顺序逐项消：召唤物合批 → 光环查询走网格 → 合并每步两次全量插格 → `nearestEnemy` 加网格早退 → trails 限流。每项独立提交并记录前后 hitch 数；不引进新的每帧对象分配，不改 `stepRun` 五阶段顺序。
- **Test Scenarios:** 压测页在真实显卡上跑 27–31 分钟等价负载，断言 >30 毫秒停顿为 0 且最长停顿较基准下降；空载双跑作为基线对照。回归证据只认压测前后对照数据，不用调用次数等中间结构断言充数。
- **Verification:** `npm run stress`、`npm run build:stress`、`npm run test:unit`。

---

## Verification Contract

| 命令 | 覆盖单元 | 用途 |
| --- | --- | --- |
| `npm run typecheck` | 全部 | 类型与 core 双配置（含架构边界检查） |
| `npm run test:unit` | U1–U8 | 真实结算级单测；禁只断言中间结构（`pendingShots.length` 类） |
| `npm run balance` | U1, U4, U6, U7 | G1–G8 门禁、卡牌审计与两行经济观测 |
| `npm run build:single` | 全部 | 交付物构建 |
| `npm run test:e2e` | U2, U3 | 商人删卡三段流程、结算分数行截图核验 |
| `npm run stress` | U8 | 真实主舞台压测，前后对照数据 |
| `npm run package` | 收尾 | 出包与 `release/` 产物；版本号与 CHANGELOG 一致 |

跨单元硬要求：

- 每条阻断缺陷与返修要求都固化成端到端真实结算回归测试（跑完整 `stepRun` / `launch` 后断言 HP、金币、事件），不接受只测中间结构。
- 所有新增数值字段先进 `data/*.json` 再经 `src/content/` 注入；`src/game/` 内出现玩法数字字面量即视为返修项。
- 经济指标以 `npm run balance` 的两行观测为口径，不另建与定价同源的 pass/fail 门禁。

## Definition of Done

- 五条验收信号在本地可复现数据上成立：卡价三时点 100% 落在 2–4 分钟区间；结余占比按观测行记录并进入下轮试玩对表；抹除、光环 Lv5 伤害占比 ≥ 5%，贪婪按 KTD6 达标；boss/精英承伤占比 ≥ 35% 且逐场 boss 战最低血线 < 25%；精英零遗漏、换层事件顺序一致；压测 0 次 >30 毫秒。
- 商人删卡全流程可用：候选正确、三段界面、扣费、永久移除（`run.cards.deleted` 生效、`sealed` 不变）、货架与牌组一致。
- 结算页与剪贴板战报同源同值（结余与分数一致），精英结局在数据文件事件段逐条可读。
- `npm run typecheck`、`npm run test:unit`、`npm run balance`、`npm run test:e2e`、`npm run stress` 全绿。
- 版本号升到 0.1.8 并在 `CHANGELOG.md` 顶部记一条给玩家看的说明；`tests/unit/tools/package.test.ts` 保持绿。
- 清理：不留下被否决方案的死代码、临时调试开关、未使用的类型与门禁草稿；`pendingShots.length` 类中间结构断言不得作为回归证据留在最终 diff 里。
