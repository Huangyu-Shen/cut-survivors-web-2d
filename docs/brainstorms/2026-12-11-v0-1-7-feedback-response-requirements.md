---
title: v0.1.7 反馈响应平衡包 - Plan
type: feat
date: 2026-12-11
topic: v0-1-7-feedback-response
artifact_type: requirements
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-brainstorm
source_skill: ce-brainstorm
execution: code
---

# v0.1.7 反馈响应平衡包 - Plan

## Goal Capsule

- **Objective:** 一局从头到尾：金币花得有追求，满级卡对得起投入，boss 战有翻车风险，战报数据完整可信，后期怪潮不卡顿。
- **Means:** 商人删卡与购买力锚定、弱卡填谷、boss/精英招式机制强化、精英放弃记账、后期怪潮卡顿清零。
- **Product Authority:** 用户（设计负责人）在本次 brainstorm 中逐项拍板；数值档位在跑分校准。
- **Open Blockers:** 无。计划内的待定项见 Outstanding Questions。

---

## Product Contract

### Summary

响应 v0.1.7 试玩战报与口头反馈「经济膨胀来了」，做一轮整体平衡包：商人卡价锚定购买力并新增付费删卡、结余金币转分数，弱卡（抹除、光环优先）填谷但不削超模，boss/精英靠招式机制收紧威胁，精英「放弃」补记结局事件，后期怪潮卡顿清零。

### Problem Frame

试玩者一局 32:24 通关（15,048 杀、Lv28），第 25 分钟起金币失去意义：总收入 22,708 金、结余 7,249（32%）闲置，t=833 一次清空货架 4 张卡。一张卡的实价从开局约 9 分钟收入滑到后期约 2.7 分钟收入，购买决策变成扫货。

同一局全程承伤只有 2,015（血上限 330，最低血线 98），三场 boss 战合计打出 520 伤害，通关路上没有濒危时刻。满级投资也出现无回报：抹除 Lv5 只占 4.4% 伤害，追踪剑 Lv4 一张独占 36.8%。

数据侧有两个洞：精英出现 8 次、击杀 6 次，boss 开战会把未击杀精英静默清除、奖励作废且不进战报；换层事件顺序不一致。性能上，27–31 分钟怪潮（怪物 130–189）出现 16 次超过 30 毫秒的停顿，最长 48.1 毫秒。

经济修复在两个方向间来回过冲：早期经验记录金币饥荒（area-f），上一轮把金币整体放大，这一轮的反馈又嫌钱太多。这次按购买力区间锚定，避免再过冲。

### Key Decisions

- **经济目标定为「宽裕但有追求」。** (session-settled: user-directed — chosen over 紧张取舍型、宽裕爽感型: 后期仍有购买决策但不压低试错空间) Governs R1–R4。
- **sink 集中在商人，不做战前消耗品新系统。** (session-settled: user-directed — chosen over 消耗品备战、最小闭环: 复用商人流程，追求感来自取舍决策而不是分数数字) Governs R2, R3。
- **填谷不削峰。** (session-settled: user-directed — chosen over 削峰+填谷、只定性验收: 构筑 carry 卡独大是合理奖励，问题只在满级弱卡无回报) Governs R5, R6。
- **威胁收紧走 boss/精英招式机制强化。** (session-settled: user-directed — chosen over 纯数值上调、推迟下轮: boss 战合计 520 承伤的根子是招式没有存在感) Governs R7, R8。
- **剪卡机制照 round-two 设计不动，只加删卡。** (session-settled: user-directed — chosen over 剪卡收费化、奖励换非经济加成: 不推翻当天刚定的剪卡奖励方向) Governs R2。
- **验收信号锁定五条基线。** (session-settled: user-approved — 五条信号全部认可，作为下轮试玩对表基准) 见 Success Criteria。

<!-- ce-section: work-relationships -->
### How This Work Fits Together

本文档覆盖 v0.1.7 反馈的五簇问题，合成这一轮的整体平衡包。以下周边工作的关系是当前理解，不是承诺的路线图。

- 上游需求 `docs/brainstorms/2026-12-11-v0-1-7-playtest-round-two-requirements.md`：同日另一批反馈的需求，其「金币整体放大」是本轮经济膨胀的直接上游。**Shares** 数值基础；剪卡与精英两项的实现对齐 **Still to decide**（见 R2、R9 与 Outstanding Questions）。
  - U9 双显卡压测（`docs/plans/2026-12-11-0225-feat-hero-top-damage-panel-perf-monitor-plan.md` 的 U9 收尾实测）：**Depends on** 本文档 R11 的卡顿修复，**推迟到** V0.2.0。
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
  - **Steps:** 看货架 → 买卡 / 删卡（选中后展示价格与永久移除后果，确认才成交、默认可取消）/ 刷新货架；任何一笔价格都在 R1 锚定区间内。重掷留在升级选卡页（见 R3）。
  - **Covers:** R1, R2, R3
- F2. 精英结局流
  - **Trigger:** 精英出现。
  - **Steps:** 被击杀（记「击杀精英」）或被放弃——boss 开战清场、进传送门、对局结束（死亡或主动结束）都记放弃结局 → 战报里每只精英有始有终。
  - **Covers:** R9
- F3. 结余转化流
  - **Trigger:** 对局结算（胜利或失败）。
  - **Steps:** 结余金币按比例折算成分数展示。
  - **Covers:** R4

### Acceptance Examples

- AE1.
  - **Covers R1, R3.**
  - **Given** 开局（约 50 金/分钟）、中段（约 800 金/分钟）、第 25 分钟（约 1000 金/分钟）三个时点。
  - **When** 玩家查看商人货架。
  - **Then** 三个时点的单卡价格都折合 2–4 分钟收入（基线开局约 9 分钟、中段约 1.3 分钟的滑落不算达标），且货架不能被一次扫空。
- AE2.
  - **Covers R9.**
  - **Given** boss 开战时场上还有一只未击杀精英。
  - **When** boss 战开始。
  - **Then** 战报出现该精英的放弃结局事件（对照本局 t=606、t=1799.8 两次静默消失）。
- AE3.
  - **Covers R2.**
  - **Given** 玩家牌组已成型、金币有结余。
  - **When** 玩家在商人处选中一张候选卡，经确认后付费删卡。
  - **Then** 牌组移除一张卡、金币按 R1 区间扣费，删卡后货架与牌组状态一致。

### Success Criteria

下轮试玩对表（五条信号全部达标才算这轮响应完成）：

| 信号 | 目标 | 本局基线 |
| --- | --- | --- |
| 经济（R1, R4, R12） | 购买力区间全期成立（R1）；局末结余 ≤ 总收入 15%（R12 交付） | 一张卡 9 分钟→2.7 分钟收入滑落；结余 32% |
| 卡牌（R5） | 伤害类 Lv5 卡伤害占比 ≥ 5%；非伤害类卡按卡牌身份另定指标（见 Outstanding Questions） | 抹除 Lv5 占 4.4% |
| 威胁（R7, R8） | boss/精英承伤占比 ≥ 35%；逐场 boss 战记录濒危（战内最低血线跌破 25%）；精英战有独立承伤/濒危信号 | 承伤占比 26%；boss 战内最低血线约 31.5%（整局最低 29.9% 在非 boss 战） |
| 记录（R9, R10） | 每只精英出现必有结局记录；换层事件顺序一致 | 出现 8 / 击杀 6 |
| 性能（R11） | 后期怪潮段（27–31 分钟、怪物 130–189 场景）内，同环境（Apple M5 / 60Hz）明显卡顿（超过 30 毫秒）次数 = 0 | 16 次 |

### Scope Boundaries

- 不削峰：追踪剑、专精、火系不动（R6）。
- 小怪承伤曲线不动（R8）。
- 剪卡机制与奖励体系不动（round-two 方向），含剪卡的金币奖励。
- 性能只修后期怪潮卡顿；U9 双显卡压测推迟到 V0.2.0。
- 新卡、新流派、剪卡玩法扩展不在本轮。
- 若商人侧一轮做不完，默认取舍顺序：删卡 > 重定价 > 结余转化。

### Dependencies / Assumptions

- 假设：单局战报（种子 1、点杀/召唤单构筑、单人）的信号足以定方向；具体数值档位待跑分校准，与上游 R10–R11 的「待跑分校准」口径一致。
- 结余转分数所需的分数系统当前不存在（结算页只有 name/value 行），R4 需要新增分数展示；一轮做不完时的降级形态见 Outstanding Questions，由 Planning 拍板。
- 依赖：经济、卡牌、威胁数值分别在 `data/constants.json`、`data/cards_*.json`、`data/layers.json`、`data/bosses.json`，位置见 Sources。
- 依赖：与上游 round-two 需求共存；其精英修复与 R9 互补。

### Outstanding Questions

- R4 的形态：转分率多少、一轮做不完时降级为结算展示还是砍掉。Deferred to Planning。
- 删卡定价档位与重定价后的价格表数值。Deferred to Planning（跑分校准）。
- 「放弃精英」事件的命名与文案。Deferred to Planning。
- R9 与 round-two 精英修复的实现对齐：若 round-two 让精英不再消失，R9 只保留进传送门放弃路径。Deferred to Planning。
- 除抹除、光环外的填谷候选卡名单。Deferred to Planning。
- 非伤害类卡（贪婪、护盾等）的满级存在感指标（按卡牌身份对应口径，如金币收入、防护量）。Deferred to Planning（跑分校准）。

### Sources / Research

- 试玩战报与口头反馈「经济膨胀来了」：`docs/feedback/v0.1.7/剪纸幸存者-数据-v0.1.7 · 2026-12-11 14_27-20261211-1453.txt`（全部基线数字的来源）。
- 上游需求：`docs/brainstorms/2026-12-11-v0-1-7-playtest-round-two-requirements.md`（金币放大、剪卡方向、精英消失修复）。
- 经济：`data/constants.json:66-85`（卡价字段）、`:110-122`（收入与预算上限）、`:21-27`（`refresh_prices`）、`:54-55`（剪卡金币奖励）；`src/game/loot/merchant.ts:48-68`（定价）、`:95-101`（`refreshShelf`）；`src/game/loot/pickups.ts:107-126`（收入入账）。
- 卡牌：`data/cards_*.json`（`w_homing`、`p_focus`、`w_erase`、`w_aura`、`w_firepool`、`p_duration`、`p_amount`、`p_greed`、`w_fireball` 的 levels 数组）。
- 威胁：`data/layers.json:41-42`（rage 每分钟成长 0.12/0.06）；`data/enemies.json`（`hpByLayer`、`damageByLayer`）；`data/bosses.json`（boss 血量 13200/24600/43700、`bossHpPerCut` 0.06）。
- 记录：`src/app/recorder.ts:116-148`（事件表没有放弃类型）、`:141-143`（精英出现/击杀）；`src/game/boss/fight.ts:215-240`（boss 开战清除未击杀精英）；`src/app/game-app.ts:731-734`（放弃提示）、`:743`（`enterPortal` 不记事件）。
- 性能：`src/app/perf.ts:134`（分钟桶）、`src/app/report.ts:143-166`（战报性能段）、`src/devtools/stress/page.ts`（压测页）。
- 教训：`docs/solutions/logic-errors/area-f-ui-polish-palette-icons-and-skill-fidelity-invariants.md:29`（金币饥荒——修复别再过冲）。
