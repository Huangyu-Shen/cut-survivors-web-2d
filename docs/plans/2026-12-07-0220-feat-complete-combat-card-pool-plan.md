---
title: Complete Combat Card Pool - Plan
type: feat
date: 2026-12-07
topic: complete-combat-card-pool
artifact_contract: ce-unified-plan/v1
artifact_readiness: implementation-ready
product_contract_source: ce-brainstorm
execution: code
---

# Complete Combat Card Pool - Plan

## Goal Capsule

- **Objective:** 玩家在真实对局中可以抽取、升级并完整游玩名册全部 87 张战斗卡牌的 5 个等级——含已入池卡的隐藏特效、御剑者双姿态特性、「抹除」、11 张召唤、1 张反击、4 张经济及「幸运」扩充的 4–6 张三选一扩充卡位——实现待补卡归零与跳测归零，并沉淀出一套可复用的战斗底座机制。
- **Means:** 在干净 `main`（`2d9d33e`）上以单一需求与规划蓝图推进，由单名开发者遵循 `ce-work` 按 3 个可独立验收并逐段审查的阶段（M1 → M2 → M3）顺序交付（KTD1）。
- **Product Authority:** 本计划仅拥有 **Area A：完整战斗牌库闭环**。*How This Work Fits Together* 中其余区域（B–E）为后续候选区，不属本次活跃范围。
- **Open Blockers:** 无。
- **Execution profile:** 单名开发者（`ce-work`）严格按 M1 → M2 → M3 顺序执行；每个里程碑合入前须独立全绿并通过一次独立 `ce-code-review`；项目规则要求无用户指令不提交。
- **Stop conditions:** 任一里程碑门禁（见 Verification Contract）未绿不得开始下一里程碑；`PENDING_MAX`、`SKIPPED_LEVELS_MAX`、`DEBT` 只降不升；若需要对 `src/game/world/contracts.ts` 做删除或改义（而非新增可选字段）、改 `data/card_roster.json`，或发现某条已拍板决策不可行，停下并上报，不自行绕过。

---

## Product Contract

### Summary

本计划在现有全绿主干 `2d9d33e` 上完成全部 87 张战斗卡牌的闭环实装，分 3 个递增阶段交付，将此前跳过或漏接的隐藏效果、双姿态联动、抹除、召唤、反击、经济与幸运多选全部打通，并把待补卡数与跳过测试债务清零。同时将持续地面区域、可承伤拉怪召唤体、受击/破盾触发挂钩、行为累计追踪及多卡位自适应排版建设为可复用、数据驱动的通用能力，为下一轮 BOSS 剪牌原型直接铺路。

### Problem Frame

当前主干已完成核心战场循环、精英怪、地面经验球、音效存档与七层纸片渲染，但在牌库完整度上仍存在断层：87 张名册卡牌中仍有 1 张（`w_erase`）处于待补清单，另有 17 张卡合计 85 个等级处于跳过占位状态（1 张幸运被动、11 张召唤、1 张反击、4 张经济）；同时十余张已入池的区域、近战与投射卡虽定义了专属数据字段（如持续伤害区域、护盾反击、击中生金、连射与追风特性等），结算链路却尚未读取或仅读了通用字段。此外，当前选卡界面写死了 3 个卡位及 `1–3` 快捷键，且舞台渲染层尚未接出活跃召唤物的可视绘制；若直接激活「幸运」与召唤机制而不补最小可玩接线，对局将出现选项溢出与召唤物“隐身参战”的体验断口。

### Key Decisions

- **基于干净 `main`（`2d9d33e`）从零按序推进并丢弃冲突 worktree** (session-settled: user-approved — chosen over 抢救半成品 `.claude/worktrees/u6` rebase 冲突或回退已合入 PR: 保留 U1/U2/U3/U7/U8 全绿底座且避免合并债务带入后续流水线) Governs R14, R15.
- **本次聚焦区域 A（完整战斗牌库闭环）为单一连贯交付单元** (session-settled: user-approved — chosen over 将 BOSS、全量 UI 或 2000 怪合批压测一并打包: 保持需求、规划、单人开发与审查范围聚焦可控) Governs R1–R15.
- **采用单份蓝图分 3 个阶段递增交付、并强制全共用机制可复用** (session-settled: user-directed — chosen over 整块一次性交付或纯底座前置阶段: 将单轮开发与审查控制在可把握粒度，同时让持续区域与召唤底座可直接服务区域 B 的 BOSS 剪牌) Governs R9, R14, R15.
- **召唤物具备真实血量、吸引敌人仇恨且可被击杀** (session-settled: user-approved — chosen over 无敌纯计时帮手: 保留英雄镜像抗线、小鬼诱爆、萤火虫被击杀与到期双路径分裂的战术价值) Governs R7, R8, R9.
- **边缘卡严守卡面条件联动并保护玩家不因空放亏资源** (session-settled: user-approved — chosen over 无盾兜底触发或空挥扣钱: 避免 `e_debtblade` 空挥扣金、`p_shieldbreak` 无盾硬放，同时保留 `w_erase` 对近战怪群的基础伤害保底) Governs R4, R5, R6.
- **在区域 A 内补足最小可玩 UI 与舞台接线** (session-settled: user-approved — chosen over 纯后台规则暗盒或拉入全套图鉴/11 种专属精致美术: 让每个阶段合入主干后即可真机游玩且在舞台可见) Governs R12, R13.

<!-- ce-section: work-relationships -->
### How This Work Fits Together

本计划独占 **Area A：完整战斗牌库闭环**。下方外围拆分仅代表当前对后续工作的理解，并非已承诺的路线图；后续计划可随时调整、拆分、合并或取消以下候选项。

- **Area B — 三位 BOSS 本体与 7 套 BOSS 剪牌原型**
  - `Depends on` Area A 沉淀的可复用持续区域与分阵营召唤底座（`R1`、`R9`、`R14`）。
  - `Shares` 主干既有冻结契约与战斗事件流。
- **Area C — 完整扩展界面与对局可读性（伤害构成面板、卡牌图鉴、新手提示、增强战报）**
  - `Can proceed independently of` Area A 的战斗数值结算阶段。
  - `Shares` Area A `R12` 打通的 4–6 张自适应选卡排版基线。
- **Area D — 11 种召唤专属剪纸视觉与 2000 怪合批渲染 / Mac 流畅度压测**
  - `Depends on` Area A 的活跃召唤名册与通用舞台接线（`R7`、`R13`），在其上替换为 11 种差异化剪纸外观。
  - `Can proceed independently of` Area A 推进 2000 怪合批压测管线。
- **Area E — 双姿态全卡平衡校准与发给朋友的单文件最终打包**
  - `Depends on` Area A–D 全部合入，以保证最终平衡与单文件成品涵盖完整玩法与性能验收。

### Requirements

**已入池卡牌隐藏效果与剑系双姿态接线**
- R1. 所有包含持续时长与跳频配置的区域类卡牌（`duration > 1` 与 `tick`）必须在地面生成可按频次持续结算伤害、受玩家持续时间加成倍率调节、并在到期后自动清理的持久区域实体。
- R2. 现有区域、近战与投射模板中的全部未接线专有参数必须按卡面数值完整生效，包括扇形夹角与分段计数（`w_fan`）、阻挡投射物次数上限（`s_wall`）、每次命中生金（`e_banknote`）、顺劈扇面弧度（`w_sweep`）、单冷却内多段打击（`w_frenzy`）、击退距离（`w_fist`）、逐目标叠加层数上限与层伤（`w_verdict`）、光束宽度（`w_lightbeam`）及护甲穿透比例（`w_piercethrow`）。
- R3. 御剑者双姿态特性（`zhuiFengPref` 与 `lianSheTrait`）必须接入运行时出卡与结算流程，且每张已持有卡牌各自维护独立的连击与额外触发状态而不互相串扰。
- R4. 「抹除」（`w_erase`）必须从待补列表移出并在元素牌库配置完整 5 个等级数据，释放时清除半径内敌方投射物并对范围内敌人造成基础区域伤害。

**条件卡牌边缘规则**
- R5. 「债刃」（`e_debtblade`）仅在本次挥砍至少命中一名敌人时触发金币加成伤害并扣除不高于当前持有金币的对应费用，空挥未命中时不扣金币、零金币时加成伤害为零。
- R6. 「破盾反击」（`p_shieldbreak`）必须且仅在英雄护盾于受击结算中从正值跌至零或以下时触发反击爆炸，持有零护盾期间不提供周期性兜底触发。

**召唤战斗闭环与战场交互**
- R7. 全部 11 张召唤卡（`w_drone`、`w_turret`、`s_mistletoe`、`s_boar`、`s_cerberus`、`s_bull`、`s_duck`、`s_firefly`、`s_imp`、`s_hopper`、`s_hero`）必须按各自等级数据召唤对应单位并完整运转其攻击、冲撞、辅助或自爆行为，同时遵守并发数量上限、召唤伤害/持续加成及 `s_imp` 消耗遗留召唤额度规则。
- R8. 友方召唤物必须具备真实生命值、可吸引附近敌人仇恨并承受敌方伤害与击杀，其中英雄镜像（`s_hero`）继承玩家生存与伤害加成用于抗线，自爆小鬼（`s_imp`）拉怪后引爆，萤火虫（`s_firefly`）无论被敌人击杀还是自然到期均按规则分裂。
- R9. 召唤体与持久区域的结算机制必须严格区分阵营归属，确保敌方或 BOSS 持有的召唤物在被击退或击败时不掉落经验、金币或道具且不触发萤火虫类分裂。

**反击、经济与幸运被动**
- R10. 「反击」（`w_retaliate`）必须挂接在仅当英雄真实生命值扣减时触发的共享受击钩子上，并在冷却就绪时释放近身范围反击，纯护盾吸收伤害时不触发。
- R11. 全部 4 张经济卡（`e_gamble`、`e_idle`、`e_roam` 含实时移速判定与小数累积结转、`p_chest`）以及「幸运」（`p_luck` 经 `offerBonus` 将升级选卡数从 3 张扩充至 4–6 张）必须在全部 5 个等级下产生可测的实际收益或规则变化。

**最小可玩接线、可复用性及分阶段交付纪律**
- R12. 升级选卡界面必须支持动态布局 3 至 6 张卡牌且无重叠或裁切，并支持数字键 `1` 至 `6` 直接选中对应卡位。
- R13. 战场舞台必须接入对当前活跃召唤物的统一绘制，复用现有通用剪纸召唤图元以保证召唤物在真实对局中清晰可见且朝向随动。
- R14. 所有共用战斗机制必须建设为数据驱动、脱离具体卡 ID 硬编码的可复用原语，严格遵守主干冻结契约、名册 87 卡不可变约束、零退休硬编码常量规则以及逻辑与界面/渲染层的隔离边界。
- R15. 全部交付严格按 3 个独立全绿并经独立代码审查的阶段顺序推进：M1 完成 `R1`–`R6`、`p_luck`（`R11`）及 `R12` 并将待补卡上限降至 0；M2 完成 `R7`–`R9` 及 `R13`；M3 完成 `R10`、剩余经济卡（`R11`）并将跳过卡牌等级门槛与测试跳过债务清零。

### Key Flows

- F1. 幸运扩充升级选卡与键鼠选择流
  - **Trigger:** 英雄在持有或新升「幸运」（`p_luck`）后触发升级选卡。
  - **Steps:** 属性汇总计算出当前 `offerBonus` → 选卡生成逻辑返回对应 4–6 张有效选项 → 选卡界面按选项数量动态计算横坐标与缩放排布卡牌，并同步开放对应数字热键 `1–6` 与鼠标点选/剪卡确认。
  - **Outcome:** 所有扩充出的 4–6 张卡均可被清晰浏览、选中升级或剪掉而不发生越界或无效按键。
  - **Covered by:** R11, R12

- F2. 持久地面区域与「抹除」结算流
  - **Trigger:** 释放带有持续时间与跳频的区域卡，或释放「抹除」（`w_erase`）。
  - **Steps:** 区域类卡按配置生成带归属标记与有效期的地面区域条目，随主循环推进按跳频对其范围内敌人结算伤害，并在到期时移出；「抹除」则先按半径清除场内敌方投射物，同时对半径内敌人造成一轮基础区域伤害。
  - **Outcome:** 持续伤害区与「抹除」均具备真实战果与可控生命周期，且同套区域机制可供后续敌方区域复用。
  - **Covered by:** R1, R4, R9

- F3. 可承伤召唤物部署、拉怪与退场分裂流
  - **Trigger:** 玩家携带召唤卡完成冷却触发部署，或通过残余召唤额度生成额外召唤物。
  - **Steps:** 系统按卡面数量上限与阵营归属生成带生命值的召唤实例 → 舞台层逐帧同步并绘制通用剪纸召唤体 → 敌人在有效拉怪半径内转向拦截召唤物并对其造成伤害 → 召唤物输出期间持续承伤，若生命耗尽或寿命到期则结算对应退场逻辑（如小鬼引爆或友方萤火虫分裂），敌方归属召唤物退场则跳过掉落与分裂。
  - **Outcome:** 召唤体系构成真实前排博弈闭环，且从部署到退场全程可在视野与数值上验证。
  - **Covered by:** R7, R8, R9, R13

- F4. 破盾反击与真伤反击分流响应流
  - **Trigger:** 英雄在战斗中承受敌方伤害。
  - **Steps:** 伤害路由先扣除英雄当前护盾，若护盾本帧从大于 0 跌落至 0 或以下则触发 `p_shieldbreak` 反击爆炸；仅当扣盾后仍产生真实 HP 扣减时，才会触发共享 `onHeroHpDamage` 钩子，进而检查 `w_retaliate` 冷却并释放近身反击。
  - **Outcome:** 两种反击条件语义清晰互不串扰，严格贴合护盾破裂与真实掉血的玩家预期。
  - **Covered by:** R6, R10

### Acceptance Examples

- AE1. 债刃空挥、命中与零金币边界
  - **Covers:** R5
  - **Given:** 玩家持有金币 100 且装备满配置「债刃」（`e_debtblade`）。
  - **When:** 挥砍未命中任何敌人；随后挥砍命中 2 名敌人；最后玩家金币为 0 时再次命中敌人。
  - **Then:** 空挥后金币保持 100；命中时仅触发一次基于 100 金币的加成伤害并扣除不超过 100 的对应费用；零金币命中时加成伤害为 0 且金币保持为 0。

- AE2. 破盾反击护盾门控
  - **Covers:** R6
  - **Given:** 玩家持有「破盾反击」（`p_shieldbreak`），先处于拥有 20 点护盾状态，随后处于 0 护盾状态。
  - **When:** 第一段承受 25 点伤害导致护盾清零；第二段在 0 护盾状态下连续推进多秒冷却时间。
  - **Then:** 第一段当帧立即触发一次破盾范围反击；第二段 0 护盾期间不触发任何周期性反击。

- AE3. 「抹除」清弹与纯近战波次保底
  - **Covers:** R4
  - **Given:** 玩家装备「抹除」（`w_erase`）并配置完整 5 个等级数值，对局中「待补列表」已清空。
  - **When:** 面对仅有近战敌人、场内 0 敌方子弹的波次触发「抹除」，以及面对存在密集敌方投射物的波次触发「抹除」。
  - **Then:** 有弹幕时半径内敌方投射物被清除且敌人受基础伤害；零弹幕波次中范围内近战敌人依然受到基础区域伤害。

- AE4. 萤火虫双路径分裂与敌方召唤禁掉落禁分裂
  - **Covers:** R8, R9
  - **Given:** 友方「萤火虫」（`s_firefly`）进入战斗；另有一个带相同模板标记的敌方/BOSS 归属召唤实例进入战斗。
  - **When:** 友方萤火虫分别因被敌人集火致死与自然寿命到期退场；敌方归属召唤物被玩家击杀。
  - **Then:** 友方萤火虫在被击杀和到期两条路径下均按规则生成下一代分裂体；敌方归属召唤物被击败时掉落 0 经验球、0 金币且不分裂。

- AE5. 反击仅响应真实扣血
  - **Covers:** R10
  - **Given:** 玩家装备「反击」（`w_retaliate`）且反击处于冷却就绪态，持有 30 点护盾。
  - **When:** 先受到 20 点完全被护盾吸收的攻击；随后受到超过剩余护盾并扣减真实 HP 的攻击。
  - **Then:** 首次全护盾吸收后 `w_retaliate` 保持待命且未进入冷却；真实扣血发生后立即释放范围反击并开始计算冷却。

- AE6. 幸运 4–6 张选卡自适应排版与键位选取
  - **Covers:** R11, R12
  - **Given:** 玩家叠加「幸运」（`p_luck`）使本轮升级产出 4 张、5 张与 6 张候选卡牌。
  - **When:** 进入升级选卡界面，并按下键盘 `Digit4`、`Digit5` 或 `Digit6`。
  - **Then:** 4–6 张卡牌在 1600×900 画幅内横向均匀居中排布且卡牌间留有明确间距、不超出可视边距；按下对应数字键 4–6 能正确选中对应卡位或发起剪卡。

### Success Criteria

- 全部 87 张名册卡牌的 5 个等级（435 个卡级）全部真实生效，`PENDING_MAX` 归 0、`SKIPPED_LEVELS_MAX` 归 0、跳过测试债务清单彻底清空。
- 三个交付阶段（M1、M2、M3）各自独立全绿通过类型检查、单元测试、单文件构建与层边界检查，并逐段完成独立 `ce-code-review` 后再推进下一阶段。
- 在真实构建游玩中，「幸运」4–6 张扩充选卡界面完整可控且全部召唤物在战场舞台清晰可见、无运行时错误。

### Scope Boundaries

- **Deferred for later:** Area B（三位 BOSS 本体及 7 套 BOSS 剪牌原型）、Area C（伤害构成、图鉴、引导、增强战报 UI）、Area D（11 种召唤专属精细纸片美术与 2000 怪合批压测）、Area E（全卡双姿态平衡与发给朋友的最终成品打包），详见 *How This Work Fits Together*。
- **Outside this plan's scope:** 修改冻结的 87 卡名册身份（`data/card_roster.json`）、恢复已退休硬编码玩法常量，或恢复多 AI 并行改代码的协作模式。

### Dependencies / Assumptions

- **上游冻结契约依赖:** 直接基于 `main`（`2d9d33e`）已合入并冻结的世界契约与单帧五阶段循环（含 `SummonInstance`、`ActiveZone`、`HeroDamageHook`、`run.summons`、`run.zones`、`run.onHeroHpDamage`、`run.summonCredits`、`run.summonTuning`、`CardState` 结转与重部署字段及统一伤害路由 `damageEnemy`）。
- **单线串行工程流约束:** 本需求交由 Claude Code 调用 `ce-plan` 细化实施计划后，由单个外部开发 AI 按 M1 → M2 → M3 依次执行 `ce-work`，每段交付后须经独立 `ce-code-review`。

### Outstanding Questions

- **Resolve Before Planning:** 无。
- **Deferred to Planning:**
  - M1–M3 内部公共战斗原语（持续地面区域、可承伤拉怪召唤体、反应钩子、行为累计器）的具体模块拆分与复用接口设计，以确保后续 Area B 的 BOSS 剪牌可零重构接入。
  - 4 张、5 张、6 张卡牌在 1600×900 选卡画布中的具体横坐标分布与自适应缩放参数曲线。
  - 敌人在英雄与附近友方召唤物之间切换仇恨目标的距离与嘲讽权重规则。
  - 「抹除」（`w_erase`）在 1–5 级下的半径、清弹数、基础伤害与冷却的初始策划数值配置。

### Sources / Research

- 卡表数据与待补门槛：`data/card_roster.json`、`data/card_pending.json`、`data/cards_*.json`、`tests/unit/game/cards/effect.test.ts`、`tests/unit/tools/no-skipped-tests.test.ts`
- 世界冻结契约与核心循环：`src/game/world/contracts.ts`、`src/game/world/run.ts`、`src/game/combat/routing.ts`、`src/game/cards/behaviour.ts`、`src/game/cards/bonuses.ts`
- 待补齐卡牌模板与双姿态逻辑：`src/game/cards/area.ts`、`src/game/cards/melee.ts`、`src/game/cards/projectile.ts`、`src/game/cards/posture.ts`、`src/game/cards/offers.ts`、`src/game/cards/runtime.ts`
- 最小界面与舞台接线入口：`src/ui/screens/cards.ts`、`src/render/stage.ts`、`src/render/fx/things.ts`
- 架构边界与防回退门禁：`tools/boundaries.mjs`、`tests/unit/tools/no-hardcoded-constants.test.ts`

---

## Planning Contract

Product Contract preservation: Product Contract unchanged（`R1`–`R15`、`F1`–`F4`、`AE1`–`AE6`、6 条 `session-settled` Key Decisions、Scope Boundaries 与 `work-relationships` 标记均未改动）。下列 Baseline Facts 中与简报不一致之处已按 `main`（`2d9d33e`）实码为准，并转成 KTD 或 Assumption，没有改动任何 R。

### Baseline Facts（已逐项读码核实）

- BF1. 跳过债务的真实数字：`PLACEHOLDER_TEMPLATES` 下共 85 个未生效卡级（11 张召唤 55 + `w_retaliate` 5 + 4 张经济 20 + `p_luck` 5），`tests/unit/game/cards/effect.test.ts` 的 `SKIPPED_LEVELS_MAX` 当前为 90，留有 5 的余量。`p_luck` 一旦被 `cardBonuses` 求和就算 `wired`，因此各里程碑后的真实跳过数为 M1 = 80、M2 = 25、M3 = 0。本计划把上限设为真实值（80 / 25 / 0），不保留余量；简报中的 85 / 30 是“上限带 5 余量”的写法，此测试用 `<=` 比较，两种写法都能过，但余量会放过回退，所以取精确值。
- BF2. `run.zones` 在 `src/game/` 内从未被写入；`run.onHeroHpDamage` 只被 `src/game/combat/hero.ts` 调用，从未被赋值；`run.tookDamageThisStep` 只在 `resolveHeroStepHit` 置 `true`，唯一的清除点是 `CardWorld.markHit`，而它只被尚未接线的 `lianSheTrait` 调用，所以现状下该标志一旦为 `true` 就永不复位。
- BF3. `zhuiFengPref` / `lianSheTrait`（`src/game/cards/posture.ts`）没有任何调用方；`BEHAVIOURS`（`src/game/cards/index.ts`）是按模板索引的静态表，`summon` / `trigger` / `economy` 三个行为为空函数。`lianSheTrait` 的 `streak`、`grantExtraOnNext`、`lastObserved` 是闭包变量。
- BF4. 面积与近战伤害只有一个入口：`launch`（`src/game/combat/bullets.ts`）处理 `speed === 0 && range > 0` 的 `Shot`；`stepRunCards`（`src/game/cards/runtime.ts`）每步开头执行 `pendingShots.length = 0`，所以第 4 阶段 `launch` 之后再往 `pendingShots` 推的 `Shot` 会在下一步被清掉。凡是第 4 阶段内触发的效果（反击、破盾反击）必须直接调用 `launch`。
- BF5. 卡牌行的值必须全是数字（`readCards` 的 `numbers()` 校验），所以不能在等级行里加字符串标签；现有卡牌 JSON 的键是 camelCase，`data/constants.json` 的键是 snake_case，本计划沿用各自现状，不迁移。
- BF6. `src/render/stage.ts` 的 `show()` 已经画 `state.zones`（`fx.zones.draw`）和 `state.bullets`，但没有读 `state.summons`；`makeSummon(look, color)` 已在 `src/render/fx/things.ts` 导出，`state.summons` 里每个实例带 `kind`、`facing`、`hopZ`。`cardShape` 在 `src/app/offers.ts`（app 层），render 不能引用，需要在 render 内自备按 `kind` 取形状的函数。
- BF7. `src/ui/screens/cards.ts` 写死 `X = [120, 605, 1090]`、`W = 390`、`H = 560`、`Y = 240`，并且 `cutAway`、`half`、选中动画里的 `605 - X[i]` 都依赖这些常量；`window.game.state` 就是 `Run`，Playwright 可以在页面内直接读写（`tests/integration/boot.spec.ts` 已这么用）。
- BF8. `damageEnemy`（`src/game/combat/routing.ts`）的第五个参数 `extraPen` 已支持额外护甲穿透；`launch` 的面积分支已支持 `slow` / `slowFor` / `push` / `shield`，所以 `w_fist` 击退只需把 `knockback` 传给 `push`。

### Key Technical Decisions

- KTD1. **三个里程碑、各自独立全绿的硬边界。** M1 = `U1`–`U7`，M2 = `U8`–`U14`，M3 = `U15`–`U17`。每个里程碑结束时 `main` 须满足：`npm run typecheck`、`npm run test:unit`、`npm run build:single` 全绿，并完成一次独立 `ce-code-review` 后才开始下一段。三道数字门禁只降不升：M1 末 `PENDING_MAX` 1 → 0、`SKIPPED_LEVELS_MAX` 90 → 80；M2 末 → 25；M3 末 → 0 且 `tests/unit/tools/no-skipped-tests.test.ts` 的 `DEBT` 清空。后一里程碑只依赖前一里程碑已合入的原语。(session-settled: user-directed — chosen over 整块一次性交付或纯底座前置阶段: 单轮开发与审查可控，同时持续区域与召唤底座能直接服务 Area B。) Governs R9, R14, R15.

- KTD2. **一个“生成请求队列”同时服务持续区域与召唤体。** 卡牌行为与（未来的）BOSS 行为不直接改 `run.zones` / `run.summons`，而是调用 `enqueueSpawn(run, request)` 写入 `run.pendingSpawns`；每步第 1 阶段由 `materializeSpawns(run)` 统一落地。这样“生成 → 移动 → 产出 → 结算 → 清理”的顺序不被打破（新实体在下一步才被行为看到），也只保留一个生成实现。请求的 `owner` 取 `'hero' | 'enemy' | 'boss'`；落地时折叠到冻结字段：`hero` 不设标记，`enemy` / `boss` 设 `ActiveZone.fromEnemy = true` 与 `SummonInstance.fromCut = true`。`enemy` 与 `boss` 在本计划内不再区分，留给 Area B。Governs R1, R9, R14.

- KTD3. **持续区域管理器与面积伤害共用 `launch`。** `src/game/combat/zones.ts` 负责 tick、过期与挡弹；每次 tick 构造一个 `speed: 0` 的 `Shot` 再交给 `launch`，不另写伤害代码。区域落地时伤害已按 `shotDamage` 烘焙进 `ActiveZone.damage`（区域不单独 roll 暴击）；`timeLeft = row.duration × (1 + bonuses.durationBonus)`；首次 tick 在落地当步立即触发，之后每 `tickInterval` 触发一次，所以持续 `duration` 秒、间隔 `tick` 的区域共 `floor(duration / tick) + 1` 次。持续区域总数受 `zones.max_total` 限制，超限时淘汰剩余时间最短的英雄区域。判定“持续”的唯一位置是 `isPersistentArea(row)`：`row.duration > 1 || row.arc !== undefined`；`content/cards.ts` 的 `NEEDS` 注释同步写明 `arc` 行恒为扇形区域。Governs R1, R2, R9, R14.

- KTD4. **`Shot` 只增可选字段，`launch` 是唯一结算点。** 新增的可选字段及唯一归属：`arc`（扇形，`w_sweep`、`w_fan`、召唤吐息）、`width`（`w_lightbeam`，进入 `Bullet`）、`armorPen`（`w_piercethrow`，进入 `Bullet`）、`mark`（`w_verdict` 叠层，`{ max, damage }`）、`goldPerHit`（`e_banknote`）、`goldPct` 与 `goldCost`（`e_debtblade`）、`clearMax`（`w_erase`）。扇形判定用 `Shot.dx/dy` 作朝向、`arc` 作整角，夹角超过 `arc / 2` 的敌人不受击，圆心上的敌人算在内。叠层存在 `EnemyInstance.marks`（按 `source` 槽位索引的数字表），叠满 `max` 层后清零并追加一次 `damageEnemy(mark.damage)`。`goldPerHit` 通过 `spawnPickup(run, 'gold', …)` 落地面金币，保持 `p_greed` 在拾取时生效。Governs R2, R4, R5.

- KTD5. **共享受击反应：默认分发器 + 新增一个对称的护盾钩子。** `createRun` 默认安装 `onHeroHpDamage` 分发器，并新增对称的可选字段 `run.onHeroShieldDamage: HeroShieldHook | null`（类型加在 `src/game/world/contracts.ts`，签名 `(run, shieldBefore, shieldAfter, source)`），由 `resolveHeroStepHit` 在护盾被打掉时调用。这是对冻结契约的纯新增，不改任何已有字段。两个钩子都由 `src/game/combat/reactions.ts` 实现：遍历 `run.cardStates`，按 `reactionOf(card, row)` 找出响应该事件的卡（`template === 'trigger'` 响应真实掉血；行里带 `shieldBreakThreshold` 的 `area` 响应护盾穿过阈值），用 `CardState.wait` 做冷却，就绪时用与 `stepRunCards` 同一套 `resolveRow` + `shotDamage` 算出 `Shot` 并立即 `launch`（原因见 BF4）。`area` 行为遇到 `shieldBreakThreshold` 时只自减冷却、不自发，从而保证零护盾期间没有兜底触发。`shieldBreakThreshold` 的语义是“护盾绝对值阈值”：`before > threshold && after <= threshold` 触发，数据值 `0` 即护盾归零。Governs R6, R10.

- KTD6. **每卡独立状态进 `CardState`，姿态特性由角色数据选择。** `CardState` 新增可选字段 `burstLeft`、`burstWait`（`w_frenzy`）与 `streak`、`extraNext`（`lianSheTrait`）；`lianSheTrait` 改成无闭包状态。角色数据 `data/characters.json` 新增 `trait`（`zhuifeng` / `lianshe`），`src/content/characters.ts` 校验并导出 `TRAITS` 名单；`stepRunCards` 对 `state.card.id === run.startingWeapon` 的那张卡用 `TRAIT_BEHAVIOURS[run.character.trait]` 替换基础行为，不出现任何卡牌 ID 常量。`tookDamageThisStep` 改为由 `stepRun` 在 `stepRunCards` 之后统一清零（唯一所有者），`CardWorld.markHit` 删除，避免卡牌互相吞掉受击信号。Governs R3.

- KTD7. **召唤体引擎：数据驱动的原型表，所有伤害仍走 `Shot`。** 新增 `src/game/summons/`。每张召唤卡按“行内字段”被归到唯一原型，顺序判定：`explosionRadius` → `bomber`；`chargeSpeed` → `charger`；`hopInterval` → `hopper`；`attackInterval` → `melee`；`pulse` → `pulse`；`fireRate` → `shooter`。其余能力用字段叠加：`headCount` 多向、`splitCount` 退场分裂、`slowPercent` 附减速、`inheritPercent` 继承英雄。召唤体的攻击一律产出 `Shot` 进入 `run.pendingShots`（第 3 阶段）并由 `launch` 结算，走与英雄同一套 `shotDamage`（`bonuses.damage` 与 `bonuses.summonDamage` 都已含在内，所以 `s_hero` 的“继承伤害加成”不再额外相乘）。召唤体死亡永远不写 `killsThisStep` / `run.kills`，因此天然不产生经验球、金币与掉落；分裂只在 `fromCut !== true && splitDone !== true` 时发生，子体出生即 `splitDone = true`。召唤体受到的伤害只经 `damageSummon` 一个入口，且与英雄一样按“每步最高一击”排队（`queueSummonHit`）并带短暂无敌。(session-settled: user-approved — chosen over 无敌纯计时帮手: 保留英雄镜像抗线、小鬼诱爆、萤火虫被击杀与到期双路径分裂的战术价值。) Governs R7, R8, R9.

- KTD8. **仇恨规则（解决 Deferred to Planning 第 3 项）。** 敌人选目标时，对每个存活的英雄阵营召唤体计算 `距离 × taunt_weight`，只考虑敌人 `aggro_radius` 以内的召唤体，并且仅当最小值小于到英雄的距离时改打召唤体。`boss` 敌人与 `bomb` 类敌人永远以英雄为目标。敌人接触召唤体、敌弹命中召唤体都走 `queueSummonHit`。所有数值进 `data/constants.json` 的 `summons` 块（见 Tuning Table）。Governs R8.

- KTD9. **经济与行为累计器：新增 `CardWorld` 方法，经济卡用原始时间。** `CardWorld` 新增 `zone(spec)`、`summon(spec)`、`summonRoom(kind)`、`grantGold(amount)`、`lastKills()`、`heroSpeed()`；效果检查（`effect.test.ts`）的假世界实现同一组方法并记录“效果”，这正是 `behaviour.ts` 文件头注释要求的做法。经济卡不受“冷却缩减”影响：`stepRunCards` 对 `economy` 模板传原始 `dt`，其余模板仍传 `dt / (1 - bonus.cooldown)`。小数金币存在 `CardState.goldCarry`，只发放整数部分并保留余数；`grantGold` 把 `整数 × (1 + goldBonus)` 累加进 `Run.goldFrac`，用 `floor(total + 1e-9)` 取整入账并把剩余小数留在 `goldFrac`，保证 +15%/+35% 等小加成不会被逐次舍掉；击杀数取上一步的 `run.killEvents.length`，累计进 `CardState.killCarry`。`e_idle` / `e_roam` 用 `hypot(player.vx, player.vy)` 与 `moveThreshold` 比较：低于阈值为静止，达到或超过阈值为移动。Governs R11.

- KTD10. **选卡布局是纯函数，缩放放在内层包装。** 新增无 DOM 依赖的 `src/ui/screens/cards-layout.ts` 导出 `cardLayout(count)`，`cards.ts` 全部位置与动画常量改读它的结果。缩放只加在内层包装元素上，外层按钮保持 `cardW × cardH` 的真实像素，这样已有的 `transform` 动画仍以逻辑像素计。具体公式与取值见 Layout Table。Governs R12.

- KTD11. **舞台层的召唤体绘制。** 召唤体是友方行动者，放在 `fx.layers.actors` 内、`pickupLayer` 之上、`eliteLayer` 之下；对象池按 `kind` 取形状，复用 `makeSummon`，英雄阵营用 `SAGE`，`fromCut` 用 `RED`，`hopZ` 作为 y 方向抬升；`src/render/fx/layers.ts` 的注释同步写入“actors 层含召唤体”。召唤体自身发出的子弹与面积脉冲沿用 `fx.flight` / `fx.attacks`，不新增绘制路径。Governs R13.

- KTD12. **所有玩法数值进数据文件。** 新增键放在 `data/constants.json`（`summons` 扩展、新增 `zones` 块、`offers.max_count`）与卡牌 JSON（`w_erase` 新卡、少量召唤行补字段），经 `src/content/constants.ts` 映射为注入的调优表（`SummonTuning`、新增 `ZoneTuning`、`OfferTuning.maxCount`），再由 `src/app/game-app.ts` 的 `runConfig` 注入 `createRun`。`src/game/` 内不得出现玩法数字字面量（`0`、`1`、`2`、角度换算等结构性常数除外）。Governs R14.

### Assumptions

- AS1. 小鬼（`bomber`）只在“碰到敌人”或“寿命到期”时爆炸，被敌人打死则不爆炸；这是一条可在以后用数据开关改的玩法假设。
- AS2. `p_leftover` 的额度只由当前持有的 `bomber` 原型召唤卡（即 `s_imp`）消耗；没有持有时额度保留不丢。
- AS3. 召唤卡在“英雄 `seek_radius` 内没有敌人”或“该种类已满”时不进入冷却，避免白白浪费。
- AS4. `w_fan` 的 `count` 解释为“扇形脉冲次数”：整个扇形每次脉冲都对扇形内敌人结算一次，间隔 `duration / count`；平衡留给 Area E。
- AS5. 敌方 / BOSS 召唤体的移动与攻击 AI、以及玩家武器对敌方召唤体的命中检测属于 Area B；本计划只落地敌方归属的受伤、退场、不掉落、不分裂规则，并用注入的 `fromCut` 实例做测试。
- AS6. 暴击不作用于持续区域 tick 与债刃加成伤害；债刃加成伤害不乘被动伤害加成，但仍走 `damageEnemy` 的护甲结算。
- AS7. 项目的 `.claude/rules/data-files.md` 要求 `snake_case` 键，而现有卡牌 JSON 为 camelCase；为保持 `content/cards.ts` 校验与全部现有数据一致，新增卡牌字段沿用 camelCase。

### High-Level Technical Design

每步五阶段的新增落点（粗体为本计划新增）：

```mermaid
flowchart TB
  P1["P1 Spawn: tick clock, enemies spawn, materializeSpawns (queue -> zones and summons, leftover imps)"] --> P2
  P2["P2 Move: hero, enemies with focusOf taunt, stepSummonsMove, enemy shots blocked by walls"] --> P3
  P3["P3 Produce: stepRunCards (cards enqueue spawns, shots, gold), stepSummonsProduce, clear tookDamageThisStep"] --> P4
  P4["P4 Consume: launch shots, stepZones ticks, stepSummonsConsume, resolveHeroStepHit -> onHeroShieldDamage / onHeroHpDamage -> launch now"] --> P5
  P5["P5 Cleanup: cleanupDead, reapSummons (split, expire), reapZones, kills and rewards"]
```

里程碑与单元依赖：

```mermaid
flowchart LR
  subgraph M1
    U1 --> U2
    U3 --> U4
    U3 --> U7
    U4 --> U5
    U5 --> U6
    U6 --> U7
  end
  subgraph M2
    U8 --> U9 --> U10 --> U11 --> U12 --> U13 --> U14
  end
  subgraph M3
    U15 --> U16 --> U17
  end
  U7 --> U8
  U14 --> U15
```

### Reusable Primitive Contracts

| 原语 | 模块 | 契约（不含实现代码） | 现在的使用方 | 之后的使用方 |
| :--- | :--- | :--- | :--- | :--- |
| 生成请求队列 | `src/game/combat/spawns.ts` | `enqueueSpawn(run, request)`；`request.kind` 为 `zone` 或 `summon`；`request.owner` 取 `hero` / `enemy` / `boss`；`materializeSpawns(run)` 在第 1 阶段落地并执行上限与淘汰 | 区域类卡牌、召唤卡、`p_leftover` | Area B 的 BOSS 剪牌区域与召唤 |
| 持续区域管理器 | `src/game/combat/zones.ts` | `stepZones(run, dt)`（第 4 阶段 tick）、`reapZones(run)`（第 5 阶段清理）、`blockEnemyShot(run, shot)`（第 2 阶段挡弹）；英雄区域伤敌，`fromEnemy` 区域经 `queueHeroHit` 伤英雄 | `w_gas`、`w_firepool`、`w_storm`、`w_linger`、`w_orbit`、`w_aura`、`w_fan`、`s_wall` | BOSS 区域 |
| 召唤体引擎 | `src/game/summons/` | `stepSummonsMove` / `stepSummonsProduce` / `stepSummonsConsume` / `reapSummons`；`damageSummon`、`queueSummonHit`、`focusOf` | 11 张召唤卡与小鬼额度 | 敌方 / BOSS 召唤体（AS5） |
| 受击反应分发 | `src/game/combat/reactions.ts` | `onHeroHpDamage` 与 `onHeroShieldDamage` 的默认实现；`reactionOf(card, row)`；就绪判定用 `CardState.wait` | `w_retaliate`、`p_shieldbreak` | 其他“被打触发”类卡牌（只需在数据里声明） |
| 行为累计器 | `src/game/cards/economy.ts` | 以 `CardState.goldCarry` / `killCarry` / `clock` 累计；读 `CardWorld.heroSpeed()` / `lastKills()`；只发整数金币并保留余数 | `e_gamble`、`e_idle`、`e_roam`、`p_chest` | 其他时间 / 击杀 / 移动类经济卡 |
| 逐卡状态与姿态特性 | `src/game/cards/posture.ts` + `src/game/cards/runtime.ts` | `TRAIT_BEHAVIOURS` 由 `Character.trait` 选择；状态只在 `CardState` | 追锋、连射 | 未来的新姿态 |
| 选卡布局 | `src/ui/screens/cards-layout.ts` | `cardLayout(count)` 返回 `{ x[], y, scale, cardW, cardH }` | 升级选卡、商店选卡 | Area C |

### Tuning Table（新增数据键与初始值）

初始值是首版设计值，不是平衡结论；平衡归 Area E。

| 文件 / 块 | 键 | 初始值 | 含义 |
| :--- | :--- | :--- | :--- |
| `data/constants.json` / `offers` | `max_count` | 6 | 选卡候选张数上限（`p_luck` 封顶后正好为 6） |
| `data/constants.json` / `zones`（新块） | `max_total` | 24 | 同屏持续区域总数上限 |
| `data/constants.json` / `summons` | `taunt_weight` | 0.7 | 召唤体距离的嘲讽权重，越小越吸引仇恨 |
| 同上 | `invuln_seconds` | 0.4 | 召唤体受击后的无敌秒数 |
| 同上 | `seek_radius` | 480 | 召唤体索敌范围，也是“有敌人才部署”的判定范围 |
| 同上 | `spawn_ring` | 60 | 部署时围绕英雄的散布半径 |
| 同上 | `default_shot_speed` | 420 | 行里没有 `bulletSpeed` 的射手弹速 |
| 同上 | `melee_reach` | 14 | 近战召唤体在半径之外的出手余量 |
| 同上 | `charge_duration` | 0.6 | 冲锋持续秒数 |
| 同上 | `hop_air_share` | 0.5 | 单次跳跃中滞空占 `hopInterval` 的比例 |
| 同上 | `hop_land_radius` | 60 | 落地踩踏的伤害半径 |
| 同上 | `split_child_share` | 0.5 | 分裂子体的血量、伤害、寿命相对父体的比例 |
| `data/cards_summon.json` | `w_drone.moveSpeed` | 180 / 190 / 200 / 210 / 220 | 无人机追击速度 |
| 同上 | `s_firefly.moveSpeed` | 150 × 5 级 | 萤火虫飘向敌人的速度 |
| 同上 | `s_hopper.moveSpeed` | 160 / 165 / 170 / 175 / 180 | 跳跃兔的位移速度 |
| 同上 | `s_mistletoe.pulse`、`s_boar.pulse` | 1 × 5 级 | 标记“围绕自身脉冲”原型 |
| 同上 | `s_boar.range` | 200 / 210 / 220 / 230 / 240 | 寒冰猪吐息半径 |

`w_erase` 五级数据（`data/cards_element.json`，`school` 为 `element`、`family` 为 `control`、`slot` 为 `attack`、`template` 为 `area`）：

| 等级 | `damage` | `cooldown` | `radius` | `duration` | `tick` | `clearMax` |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | 12 | 6.0 | 200 | 0.1 | 0.1 | 12 |
| 2 | 15 | 5.6 | 220 | 0.1 | 0.1 | 16 |
| 3 | 19 | 5.2 | 240 | 0.1 | 0.1 | 20 |
| 4 | 23 | 4.8 | 260 | 0.1 | 0.1 | 28 |
| 5 | 28 | 4.4 | 280 | 0.1 | 0.1 | 40 |

`text` 写“抹除：清除身周的敌方弹幕，并对范围内敌人造成伤害”；`boss` 块为 `prototype: "aoe"`、`params: { count: 1, cooldown: 3.5, warning: 1.0, damage: 12, radius: 200, duration: 0.5 }`（`warning` 须不小于 `MIN_WARNING` 0.6）。`duration` 0.1 不超过 1，所以 `w_erase` 走瞬发分支，`clearMax` 的存在即表示“清弹”。

### Layout Table（`cardLayout(count)`）

画幅 1600 × 900，基准卡 `W = 390`、`H = 560`，垂直中线 `520`。常量：`MARGIN = 48`、`GAP_SMALL = 95`、`GAP_DENSE = 24`。

- 当 `count <= 3`：`scale = 1`，间距 `95`，`x0 = (1600 - (count × 390 + (count - 1) × 95)) / 2`，`y = 240`；`count = 3` 时必须得到 `x = [120, 605, 1090]`，与现状逐像素一致。
- 当 `count >= 4`：间距 `24`，`scale = (1600 - 2 × 48 - 24 × (count - 1)) / (390 × count)`，`cardW = 390 × scale`，`cardH = 560 × scale`，`x_i = 48 + i × (cardW + 24)`，`y = 520 - cardH / 2`。

| 张数 | `scale` | `cardW` | `cardH` | `x` 序列（约） | 右边缘 | `y`（约） |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 3 | 1 | 390 | 560 | 120 / 605 / 1090 | 1480 | 240 |
| 4 | 0.918 | 358.0 | 514.1 | 48 / 430 / 812 / 1194 | 1552 | 263 |
| 5 | 0.722 | 281.6 | 404.4 | 48 / 353.6 / 659.2 / 964.8 / 1270.4 | 1552 | 318 |
| 6 | 0.591 | 230.7 | 331.2 | 48 / 302.7 / 557.3 / 812 / 1066.7 / 1321.3 | 1552 | 354 |

左右留白相等（4–6 张均为 48），相邻卡间距恒为 24，卡牌底边最大 777，低于操作按钮的 `y = 828`。按键只接受 `Digit1`–`Digit6`，超出当前张数的数字键为无操作（`pick` 已有 `!view.offers[index]` 守卫）。

### Outstanding Questions（规划阶段的处理结果）

- OQ1（Resolved）. 公共原语的模块拆分与接口：见 Reusable Primitive Contracts 与 KTD2、KTD3、KTD5、KTD7、KTD9。
- OQ2（Resolved）. 4–6 张卡的横坐标与缩放：见 KTD10 与 Layout Table。
- OQ3（Resolved）. 仇恨切换距离与嘲讽权重：见 KTD8 与 Tuning Table。
- OQ4（Resolved）. `w_erase` 五级数值：见 Tuning Table 下的 `w_erase` 表。
- OQ5（Deferred，不阻塞）. `w_fan` 脉冲次数的手感与平衡（AS4）；若试玩觉得过强，只调数据，不改结构。
- OQ6（Deferred，不阻塞）. 敌方 / BOSS 召唤体的 AI 与玩家武器命中检测（AS5），归 Area B。

---

## Implementation Units

### Unit Index

| ID | 里程碑 | 标题 | 主要文件 | 依赖 |
| :--- | :--- | :--- | :--- | :--- |
| U1 | M1 | 幸运扩充选卡数 | `src/game/cards/bonuses.ts`、`src/game/cards/offers.ts` | 无 |
| U2 | M1 | 自适应选卡布局与数字键 1–6 | `src/ui/screens/cards-layout.ts`、`src/ui/screens/cards.ts` | U1 |
| U3 | M1 | `Shot` 扩展与近战 / 投射隐藏字段 | `src/game/combat/bullets.ts`、`src/game/cards/melee.ts`、`src/game/cards/projectile.ts` | 无 |
| U4 | M1 | 持续地面区域原语 | `src/game/combat/spawns.ts`、`src/game/combat/zones.ts`、`src/game/cards/area.ts` | U3 |
| U5 | M1 | 受击反应分发与破盾反击 | `src/game/combat/reactions.ts`、`src/game/combat/hero.ts` | U4 |
| U6 | M1 | 逐卡状态与姿态特性接线 | `src/game/cards/posture.ts`、`src/game/cards/runtime.ts`、`data/characters.json` | U5 |
| U7 | M1 | 「抹除」与 M1 门禁 | `data/cards_element.json`、`data/card_pending.json`、`tests/unit/game/cards/effect.test.ts` | U3、U6 |
| U8 | M2 | 召唤体核心：契约、队列、受伤、退场 | `src/game/summons/`、`src/game/combat/spawns.ts`、`data/constants.json` | U7 |
| U9 | M2 | 召唤卡部署与遗留额度 | `src/game/cards/summon.ts`、`src/game/summons/credits.ts` | U8 |
| U10 | M2 | 射手 / 脉冲 / 近战原型（8 张卡） | `src/game/summons/archetypes.ts` | U9 |
| U11 | M2 | 冲锋 / 跳跃 / 自爆原型（3 张卡） | `src/game/summons/archetypes.ts` | U10 |
| U12 | M2 | 仇恨与召唤体承伤 | `src/game/summons/focus.ts`、`src/game/enemies/ai.ts` | U11 |
| U13 | M2 | 舞台绘制召唤体 | `src/render/stage.ts`、`src/render/looks.ts` | U12 |
| U14 | M2 | M2 门禁与整合测试 | `tests/unit/game/cards/effect.test.ts`、`tests/unit/game/summons.test.ts` | U13 |
| U15 | M3 | 「反击」 | `src/game/cards/trigger.ts`、`src/game/combat/reactions.ts` | U14 |
| U16 | M3 | 四张经济卡 | `src/game/cards/economy.ts`、`src/game/cards/runtime.ts` | U15 |
| U17 | M3 | M3 门禁与债务清零 | `tests/unit/game/cards/effect.test.ts`、`tests/unit/tools/no-skipped-tests.test.ts` | U16 |

通用约定（所有单元适用，不再逐条重复）：新增字段全部是可选字段；每个 `src/game/` 新文件顶部写明所服务的需求编号；公共 API 带文档注释；测试文件放 `tests/unit/` 下、名称写“场景 + 预期”；提交信息用 Conventional Commits，正文引用单元号，例如 `feat(cards): ... Story: U4`；无用户指令不提交。

### U1. 幸运扩充选卡数

- **Goal:** `p_luck` 的 `offerBonus` 进入被动汇总，升级与选卡的候选张数从 3 扩到 4–6，并让 `p_luck` 的 5 个等级都算“已生效”。
- **Requirements:** R11、F1、AE6
- **Dependencies:** 无
- **Files:**
  - 修改 `src/game/cards/bonuses.ts`（`Bonuses.offerBonus` 与 `cardBonuses` 求和）
  - 修改 `src/game/cards/offers.ts`（`buildOffers` 的候选张数）
  - 修改 `src/content/constants.ts`（`OfferTuning.maxCount`）与 `data/constants.json`（`offers.max_count`）
  - 测试 `tests/unit/game/offers.test.ts`、`tests/unit/game/cards/effect.test.ts`
- **Approach:**
  1. 在 `Bonuses` 与 `cardBonuses` 里按 `maxStacks` 之外的加法字段处理 `offerBonus`（与 `summonCount` 同类，直接累加）。
  2. `buildOffers` 里候选张数取 `Math.min(tuning.maxCount, tuning.count + run.bonuses.offerBonus)`；其后的必含主流派攻击卡、加权抽取、补兜底选项逻辑保持不变。
  3. 候选池为空时的固定 3 项兜底（`buildFallbackOffers`）保持不变，不随幸运扩张。
  4. 封存（被剪）的 `p_luck` 仍留在 `cardStates` 内，继续生效，沿用 `cardBonuses` 的现状语义。
- **Patterns to follow:** `cardBonuses` 中 `summonCount` / `enemiesPerSummon` 的累加写法；`tests/unit/game/offers.test.ts` 的现有构造方式。
- **Test scenarios:**
  - Covers AE6. 持有 `p_luck` 1 / 2 / 3 / 4 / 5 级时，`buildOffers` 分别返回 4 / 4 / 5 / 5 / 6 项（候选池足够大）。
  - 同时持有多张提供 `offerBonus` 的行时总数不超过 `maxCount`（构造两张假行，合计 +5，结果为 6）。
  - 候选池只剩 2 张新卡时，结果仍满 `count + offerBonus` 项，缺口由 `buildFallbackChoice` 补齐。
  - 没有 `p_luck` 时返回恰好 `tuning.count` 项，行为与现状一致。
  - `cardBonuses` 对 `p_luck` 各级返回 `offerBonus` 为 1 / 1 / 2 / 2 / 3，且 `effect.test.ts` 把 `p_luck` 各级判为 `wired`。
- **Verification:** 上述测试通过；`npm run typecheck` 通过（`OfferTuning` 字面量构造处全部补上 `maxCount`，`grep OfferTuning tests/` 查全）。

### U2. 自适应选卡布局与数字键 1–6

- **Goal:** 选卡界面在 3–6 张下无重叠、无裁切地居中排布，并接受 `Digit1`–`Digit6`。
- **Requirements:** R12、F1、AE6
- **Dependencies:** U1
- **Files:**
  - 创建 `src/ui/screens/cards-layout.ts`
  - 修改 `src/ui/screens/cards.ts`
  - 修改 `src/devtools/gallery/main.ts`（`choice` 示例可切换 3–6 张，供截图）
  - 测试 `tests/unit/ui/cards-layout.test.ts`
- **Approach:**
  1. `cardLayout(count)` 严格按 Layout Table 的公式实现，返回 `{ x: number[], y, scale, cardW, cardH }`，不引用 DOM。
  2. 在 `cards.ts` 删除 `X`、`W`、`H`、`Y` 作为布局来源的用法：卡牌按钮与 `half()` 切片的外层元素取 `cardW × cardH`，内层包装套 `drawCard` 并设置 `scale` 与 `transform-origin: 0 0`；`drawCard` 本身仍在 390 × 560 逻辑空间内绘制。
  3. `cutAway` 的剪刀路径（`on(k)`）、切口长度、`slit` 位置按 `cardW` / `cardH` / `scale` 换算；缝线 `LEFT`、`RIGHT` 乘以 `scale`。
  4. “选中后移到中央”的位移改为 `800 - cardW / 2 - x[i]`。
  5. 键盘判定改为 `/^Digit[1-6]$/`；序号标签仍为 `index + 1`。
- **Patterns to follow:** `src/ui/screens/cards.ts` 现有的 `at` / `paper` / `move` 调用约定；`tests/unit/render/layers.test.ts` 那种纯函数断言风格。
- **Test scenarios:**
  - `cardLayout(3)` 得到 `x = [120, 605, 1090]`、`scale = 1`、`y = 240`（与现状一致）。
  - `count` 为 4 / 5 / 6 时，各自的 `scale`、`cardW`、`x` 与 Layout Table 一致（容差 0.5）。
  - 对 3–6 的每个 `count`：首张左边距等于末张右边距；相邻卡间距恒为设定值；`x[i] + cardW <= 1600 - 48`；`y + cardH <= 828`（不压到按钮）；`y >= 190`（不压到标题条）。
  - 对 `count = 1`、`2` 居中（左右边距相等）。
  - 键位正则：`Digit1`–`Digit6` 命中，`Digit0`、`Digit7`、`KeyX` 不命中。
  - 视觉验证：在 devtools gallery 里分别渲染 4、5、6 张并截图存入 `production/qa/evidence/`（`m1-choice-4.png`、`m1-choice-5.png`、`m1-choice-6.png`），人工确认无重叠、无裁切、文字可读。
- **Verification:** 单元测试通过；三张截图已留存并核对；3 张的截图与改动前逐像素对齐（肉眼对比即可）。

### U3. `Shot` 扩展与近战 / 投射隐藏字段

- **Goal:** 让已入池的近战与投射卡按卡面读取全部专有数值，并把债刃的“命中门控”落在 `launch` 里。
- **Requirements:** R2（`w_sweep`、`w_frenzy`、`w_fist`、`w_verdict`、`w_lightbeam`、`w_piercethrow`、`e_banknote` 的 `goldPerHit`）、R5、AE1
- **Dependencies:** 无
- **Files:**
  - 修改 `src/game/cards/behaviour.ts`（`Shot` 可选字段；`CardState.burstLeft`、`burstWait`；`EnemyInstance.marks` 在 `src/game/enemies/runtime.ts`）
  - 修改 `src/game/combat/bullets.ts`（`launch` 与 `stepBullets`）
  - 修改 `src/game/cards/melee.ts`、`src/game/cards/projectile.ts`、`src/game/cards/runtime.ts`（`shoot` 闭包按 `shotDamage` 缩放 `mark.damage`，不缩放 `goldPct`）
  - 测试 `tests/unit/game/bullets.test.ts`、`tests/unit/game/card-effects.test.ts`
- **Approach:**
  1. `Shot` 增加 KTD4 列出的可选字段；`Bullet` 增加 `width`、`armorPen`。
  2. `launch` 面积分支依次处理：扇形过滤（`arc`）→ 收集命中的存活敌人 → 若有 `goldPct`：无命中直接返回；有命中则按“出手前金币 × `goldPct`”算加成伤害，`<= 0` 时不调用 `damageEnemy`，其余对每个命中敌人各结算一次，最后一次性扣 `Math.min(goldCost, 出手前金币)` → 叠层（`mark`）→ `goldPerHit` 落地面金币 → 击退 / 减速 / 护盾沿用现有逻辑。
  3. `stepBullets` 的命中半径取 `e.radius + (b.width ? b.width / 2 : tuning.radius)`，网格查询半径取两者较大值；`damageEnemy` 的 `extraPen` 传 `b.armorPen ?? 0`。
  4. `melee` 行为：`arc` 传 `row.arc`；`push` 传 `row.knockback`；有 `stackMax` 时设 `mark: { max: row.stackMax, damage: row.stackDamage }`；有 `goldPercentDamage` 时设 `goldPct` 与 `goldCost`；`hitsPerCooldown > 1` 时按下面的连击规则出手。
  5. 连击规则（`w_frenzy`）：冷却就绪时出第一击，设 `burstLeft = hits - 1`、`burstWait = cooldown / hits`、`wait = cooldown`；之后每步先让 `burstWait` 自减，到 0 就出一击、`burstLeft` 减 1、`burstWait` 加回 `cooldown / hits`；这样所有击打都落在同一冷却窗内。
  6. `projectile` 行为把 `row.width` 与 `row.armorPen` 带进每发 `Shot`。
- **Patterns to follow:** `launch` 现有面积分支的写法；`stepRunCards` 的 `shoot` 闭包；`tests/unit/game/bullets.test.ts` 的网格构造方式。
- **Test scenarios:**
  - `w_sweep`：朝向 +x、`arc = 1.4`，位于正前方与 ±0.69 rad 内的敌人受击，位于背后的不受击；`arc` 缺省时为全圆（回归）。
  - `w_frenzy`：`hitsPerCooldown = 3`、`cooldown = 0.55` 时，一个冷却窗内恰好出 3 击，间隔约 0.183 s；5 级为 5 击。
  - `w_fist`：命中后敌人沿远离圆心方向被推开 `knockback`。
  - `w_verdict`：同一敌人连续 3 次被斩，第 3 次额外触发一次 `stackDamage` 并把层数清零；两个不同敌人的层数互不影响；两张不同槽位的叠层卡互不影响。
  - `w_lightbeam`：`width = 32` 的子弹能打中偏离中线 `e.radius + 16` 处的敌人，默认子弹打不中。
  - `w_piercethrow`：对 `armor = 10` 的敌人，`armorPen = 0.3` 时实际伤害高于无穿透（经 `armorPenCap` 封顶）。
  - `e_banknote`：命中 2 名敌人时地面生成两枚 `value` 为 `goldPerHit` 的金币。
  - Covers AE1. 债刃：金币 100、5 级（`goldPercentDamage` 0.35、`goldCost` 150）时，空挥不扣金币；命中 2 名敌人时每人受 35 点基础加成伤害并一次性扣 100（不超过持有量），金币归 0；金币为 0 时命中，不产生伤害、金币仍为 0。
  - `damageRecord` 里债刃的伤害记在其槽位上。
- **Verification:** 以上测试通过；`effect.test.ts` 里这些卡的各级仍通过（它们的 `play` 仍产生 `Shot`）。

### U4. 持续地面区域原语

- **Goal:** 带持续时间与跳频的区域类卡牌在地面生成可结算、可挡弹、会过期的持久区域，并把生成方式沉淀为 Area B 可复用的队列。
- **Requirements:** R1、R2（`w_fan`、`s_wall`）、R9（区域阵营）、F2、R14
- **Dependencies:** U3
- **Files:**
  - 创建 `src/game/combat/spawns.ts`、`src/game/combat/zones.ts`
  - 修改 `src/game/cards/behaviour.ts`（`CardWorld.zone`）、`src/game/cards/area.ts`、`src/game/cards/runtime.ts`
  - 修改 `src/game/world/run.ts`（`pendingSpawns`、`zoneTuning`、五阶段接线）、`src/game/world/contracts.ts`（`ActiveZone` 的可选 `arc`、`aimX`、`aimY`）
  - 修改 `src/game/enemies/ai.ts`（`stepShots` 挡弹）、`src/content/constants.ts`、`data/constants.json`（`zones.max_total`）、`src/app/game-app.ts`（注入 `zoneTuning`）、`src/content/cards.ts`（`NEEDS` 注释）
  - 测试 `tests/unit/game/zones.test.ts`、`tests/unit/game/run.test.ts`
- **Approach:**
  1. `area` 行为：先 `wait -= dt`；若行里有 `shieldBreakThreshold`，只把 `wait` 夹到 0 后返回（U5 接管触发）；定位沿用现状（有 `range` 取最近目标，否则取英雄），`blockCount` 存在时锚点为“英雄位置 + 朝向 × radius”；`isPersistentArea(row)` 为真走 `world.zone(spec)`，否则 `world.shoot`（并把 `goldPerHit`、`clearMax`、`push`、`slow` 等传下去）。
  2. 扇形行（`arc` 存在）：`spec.arc = row.arc`，朝向取目标方向（无目标取英雄朝向），`tickInterval = duration / count`，持续 `duration`；其余持续行 `tickInterval = row.tick`。
  3. `stepRunCards` 的 `capturedWorld.zone` 用同一套 `shotDamage` 烘焙 `damage`，并把 `duration × (1 + bonus.durationBonus)` 写入请求。
  4. `enqueueSpawn` 只入队；`materializeSpawns` 在第 1 阶段落地为 `ActiveZone`（`tickLeft = 0`、`blockLeft = blockCount`、`fromEnemy` 按 `owner` 折叠），超出 `zones.max_total` 时淘汰剩余时间最短的英雄区域。
  5. `stepZones` 在第 4 阶段 `launch` 之后、`collectContactHits` 之前调用：对每个区域 `timeLeft -= dt`、`tickLeft -= dt`，到点用区域信息构造 `Shot`（`speed: 0`、`range: radius`、扇形则带 `dx/dy/arc`、`damage <= 0` 的区域不出 `Shot`）交给 `launch`；`fromEnemy` 区域改为在英雄进入半径时 `queueHeroHit(run, damage, 'enemy_zone')`。
  6. `blockEnemyShot` 在第 2 阶段的 `stepShots` 里先于英雄碰撞检查：敌弹落入未耗尽的英雄区域（`blockLeft > 0`）时移除该弹、`blockLeft` 减 1，并推一条 `EVT_BLOCK`。
  7. `reapZones` 在第 5 阶段移除 `timeLeft <= 0` 或 `blockLeft === 0` 的区域。
- **Patterns to follow:** `stepPendingSplits`（第 1 阶段落地延迟生成物）；`spawnPickup` 的上限处理；`tests/unit/game/world.test.ts` 的 `createRun` 夹具。
- **Test scenarios:**
  - Covers F2. `w_gas` 1 级（`duration 3`、`tick 0.5`）：落地当步立即 tick，之后每 0.5 s 一次，总共 7 次，3 秒后被 `reapZones` 移除。
  - `p_duration` 1 级（`durationBonus 0.1`）使 `w_gas` 区域存活 3.3 秒。
  - 区域中心落地后不随英雄移动；英雄走远后敌人进入区域仍受击。
  - `slow` 区域每次 tick 刷新减速；`w_icearray` 这类 `duration 0.1` 的卡仍走瞬发 `shoot`（回归）。
  - `w_fan` 1 级（`count 5`、`duration 0.8`、`arc 0.8`）：共 5 次脉冲，间隔 0.16 s，只命中扇形内的敌人；3、4 级（`duration <= 1`）同样走区域而不是瞬发。
  - Covers R2. `s_wall` 1 级（`blockCount 5`）：敌弹进入圆盘即被移除，第 5 颗之后区域立刻消失；墙内的敌人不受伤（`damage 0`）。
  - 区域总数达到 `max_total` 时再入队，淘汰剩余时间最短的英雄区域，数量不增长。
  - Covers R9. 注入一个 `owner: 'enemy'` 的区域：落地后 `fromEnemy === true`，tick 时英雄受击（`queueHeroHit`），不伤害任何敌人。
  - 顺序：同一步内入队的区域在下一步第 1 阶段才出现在 `run.zones`。
- **Verification:** 测试通过；`tests/unit/architecture/boundaries.test.ts` 通过；`grep` 确认 `src/game/` 内没有对 `run.zones.push` 的直接调用（只有 `materializeSpawns`）。

### U5. 受击反应分发与破盾反击

- **Goal:** 建立“真实掉血”与“护盾被打穿”两条受击反应通道，并让 `p_shieldbreak` 只在护盾跌穿阈值时触发。
- **Requirements:** R6、F4、AE2、R14
- **Dependencies:** U4
- **Files:**
  - 创建 `src/game/combat/reactions.ts`
  - 修改 `src/game/world/contracts.ts`（`HeroShieldHook`）、`src/game/world/run.ts`（`onHeroShieldDamage` 字段与默认分发器安装）、`src/game/combat/hero.ts`
  - 修改 `src/game/cards/runtime.ts`（抽出 `resolveRow` 与 `makeShooter` 供行为与反应共用）
  - 测试 `tests/unit/game/combat/hero.test.ts`、`tests/unit/game/reactions.test.ts`
- **Approach:**
  1. 从 `stepRunCards` 抽出 `resolveRow(state, bonus)`（`count`、`radius`、`range` 加成）与 `makeShooter(...)`（暴击与 `shotDamage` 缩放），行为与反应共用，满足“第二次出现就抽取”。
  2. `reactions.ts` 实现 `reactionOf(card, row)`：`template === 'trigger'` → `hpLoss`；`shieldBreakThreshold !== undefined` → `shieldBreak`；其余为 `null`。默认分发器遍历 `run.cardStates`，对匹配的卡检查 `state.wait <= 0`，就绪则构造 `Shot`（圆心英雄、`range = radius`、`damage` 走 `shotDamage`）并立即 `launch(run, run.field, [shot])`，再设 `state.wait = row.cooldown`。
  3. `resolveHeroStepHit`：`hit.shield > 0` 时调用 `run.onHeroShieldDamage?.(run, shieldBefore, run.player.shield, pending)`；`hit.hp > 0` 时保持现有的 `run.onHeroHpDamage` 调用；闪避分支提前返回，两个钩子都不触发。
  4. `createRun` 默认安装两个钩子；测试与外部仍可覆盖它们。
  5. 破盾判定：`before > threshold && after <= threshold`。
- **Patterns to follow:** `hero.ts` 现有的事件推送与 `tryHurtHero` 流程；`bullets.ts` 的 `launch` 入参。
- **Test scenarios:**
  - Covers AE2. 持有 `p_shieldbreak` 1 级与 20 点护盾，一次 25 点伤害把护盾打到 0：当步立即触发一次范围伤害，之后 `wait` 为 1.0；持有 0 护盾后连续推进 5 秒不触发任何伤害。
  - 护盾 50、受 20 点伤害（剩 30）：不触发。
  - 冷却未到时护盾再次被打穿：不触发，冷却走完后的下一次才触发。
  - 闪避的一击不触发任何钩子。
  - 覆盖默认钩子：测试里把 `run.onHeroShieldDamage` 换成监听器，确认 `resolveHeroStepHit` 以正确的 `before` / `after` 调用。
  - `launch` 在第 4 阶段内被直接调用时，敌人当步就掉血并在同步第 5 阶段被清理记录（顺序回归）。
  - `effect.test.ts` 为“反应型”卡新增一条分支：用假世界手动触发反应并断言每一级都产生至少一个 `Shot`，且在没有触发时 600 帧内产生 0 个。
- **Verification:** 测试通过；`grep markHit|onHeroHpDamage src tests` 的所有命中点都已核对。

### U6. 逐卡状态与姿态特性接线

- **Goal:** `追锋` 的索敌优先与 `连射` 的连贯额外一发真正接入出卡流程，状态按卡独立。
- **Requirements:** R3
- **Dependencies:** U5
- **Files:**
  - 修改 `src/game/cards/posture.ts`（无闭包状态的 `lianSheTrait`）、`src/game/cards/behaviour.ts`（`CardState.streak`、`extraNext`；删除 `CardWorld.markHit`）、`src/game/cards/runtime.ts`、`src/game/cards/index.ts`（`TRAIT_BEHAVIOURS`）、`src/game/world/run.ts`（每步在 `stepRunCards` 之后清 `tookDamageThisStep`；去掉 `markHit` 适配）
  - 修改 `data/characters.json`、`src/content/characters.ts`（`trait` 字段与 `TRAITS` 校验）
  - 测试 `tests/unit/game/cards/effect.test.ts`、`tests/unit/game/card-effects.test.ts`
- **Approach:**
  1. `Character.trait` 取值 `zhuifeng` / `lianshe`（`sword-precision` → `zhuifeng`、`sword-barrage` → `lianshe`），读取时校验必须在 `TRAITS` 内，缺失报错并指出角色 ID。
  2. `TRAIT_BEHAVIOURS: Record<Trait, Behaviour>`：`zhuifeng` 为 `projectile(zhuiFengPref)`，`lianshe` 为 `lianSheTrait(projectile())`。
  3. `stepRunCards` 对 `state.card.id === run.startingWeapon` 的那张卡使用对应特性行为，其余按模板选行为。
  4. `lianSheTrait` 在每次调用开头读 `world.hasTakenDamage()`，为真则把本卡的 `streak` 与 `extraNext` 清零；发射成功后按原规则累加。
  5. `stepRun` 在 `stepRunCards` 返回后把 `tookDamageThisStep` 置 `false`，这是唯一的清零点；删除 `CardWorld.markHit` 及其全部实现。
  6. 更新 `effect.test.ts` 与 `card-effects.test.ts` 的假世界，移除 `markHit`。
- **Patterns to follow:** 现有 `lianSheTrait` 的流程注释；`tests/unit/game/cards/effect.test.ts` 的“stance traits”区块。
- **Test scenarios:**
  - 连射：连续 3 次无受击发射后第 4 次多 1 发（原有用例保留并继续通过）。
  - 两张共用同一行为函数的卡（不同 `CardState`）交替调用，`streak` 各自独立，一张被重置不影响另一张。
  - 受击发生在第 N 步（`tookDamageThisStep` 为真）：第 N + 1 步所有卡都能观察到，`stepRun` 结束后标志为假，第 N + 2 步不再重复重置。
  - 追锋：同一步有一个近处普通敌人与一个远处精英，`w_homing` 瞄准精英；换成连射角色则按最近距离。
  - 角色数据缺 `trait` 或写错名字：`readCharacters` 抛出并点名角色。
  - 使用真实 `createRun` 与 `stepRun`（不走假世界）：`sword-precision` 的起始武器确实在多目标时选精英。
- **Verification:** 测试通过；`grep -rn "markHit" src tests` 无残留；`grep` 确认 `lianSheTrait` 内无 `let`。

### U7. 「抹除」与 M1 门禁

- **Goal:** 在元素牌库加入完整 5 级的 `w_erase`，清除敌方弹幕并造成基础区域伤害，并把 M1 的数字门禁落地。
- **Requirements:** R4、R15（M1）、F2、AE3
- **Dependencies:** U3、U6
- **Files:**
  - 修改 `data/cards_element.json`（新增 `w_erase`，数值见 Tuning Table）
  - 修改 `data/card_pending.json`（改为 `{ "pending": [] }`）
  - 修改 `src/game/combat/bullets.ts`（`launch` 处理 `clearMax`）、`src/game/cards/area.ts`（瞬发分支传 `clearMax`）
  - 修改 `tests/unit/game/cards/effect.test.ts`（`PENDING_MAX = 0`、`SKIPPED_LEVELS_MAX = 80`）
  - 测试 `tests/unit/game/bullets.test.ts`、`tests/unit/content/cards.test.ts`
- **Approach:**
  1. `launch` 面积分支里，当 `shot.clearMax !== undefined`：遍历 `run.enemyShots`，移除距圆心不超过 `shot.range` 的弹，最多 `clearMax` 颗；清弹与对敌伤害互不依赖，所以零弹幕波次仍然造成伤害（AE3）。
  2. 数据字段值按 Tuning Table 一字不差录入；`readCards` 校验通过。
  3. 把 `PENDING_MAX` 与 `SKIPPED_LEVELS_MAX` 改成真实值，并在注释里写清 80 的来由（11 张召唤 55 + `w_retaliate` 5 + 4 张经济 20）。
  4. `effect.test.ts` 的假世界与 `play` 同步升级为记录“效果”（`shot` 与 `zone`），对瞬发、持续、反应型三类卡用对应的断言。
- **Patterns to follow:** `cards_element.json` 中 `w_quake`、`w_pillar` 的行结构；`readCards` 的校验消息风格。
- **Test scenarios:**
  - Covers AE3. 场内 0 颗敌弹、一个近战敌人在半径内：释放后敌人受基础伤害。
  - Covers AE3. 场内 30 颗敌弹分布在半径内外：1 级最多清除 12 颗半径内的弹，半径外的保留，敌人同时受伤；5 级最多清 40 颗。
  - `allCards()` 含 `w_erase`，`ROSTER` 与 `pending` 合并后与名册完全一致，87 张全部被记入。
  - `w_erase` 5 级各自在“远处与贴身敌人”下都产生至少一个效果（`effect.test.ts` 通用用例）。
  - 数据校验：`boss.params.warning >= 0.6`，缺字段时 `readCards` 抛错并点名。
- **Verification:** 运行 M1 门禁（见 Verification Contract）；M1 的 UI 截图证据齐全；独立 `ce-code-review` 完成并处理阻断级意见。

### U8. 召唤体核心：契约、队列、受伤、退场

- **Goal:** 建立可承伤、有阵营、受上限约束的召唤体实体及其唯一的受伤与退场规则，尚不含具体卡牌行为。
- **Requirements:** R7（上限）、R8（承伤）、R9、KTD7
- **Dependencies:** U7
- **Files:**
  - 创建 `src/game/summons/damage.ts`、`src/game/summons/reap.ts`、`src/game/summons/index.ts`
  - 修改 `src/game/combat/spawns.ts`（落地 `summon` 请求）、`src/game/world/contracts.ts`（`SummonInstance` 的可选 `speed`、`armor`、`invulnLeft`、`phaseLeft`、`hitIds`）、`src/game/world/run.ts`（`summonHits` 队列，五阶段接线）、`src/game/index.ts`（导出）
  - 修改 `src/content/constants.ts`、`data/constants.json`（`summons` 扩展键）、`data/cards_summon.json`（补 `moveSpeed`、`pulse`、`range`）
  - 测试 `tests/unit/game/summons.test.ts`
- **Approach:**
  1. `SummonTuning` 按 Tuning Table 扩展，并由 `createRun` 的 `summonTuning` 注入；缺失调优表时召唤体功能整体不启用（与其他调优表一致）。
  2. `materializeSpawns` 落地召唤请求：`hp = maxHp`（取请求值，缺省 `defaultHp`）、`radius` 缺省 `defaultRadius`、`timeLeft = maxTime`、`fromCut` 按 `owner` 折叠；落地前检查 `maxTotal` 与每种 `maxPerKind`，超出的直接丢弃。
  3. `damageSummon(run, summon, amount)` 是唯一扣血入口：先按 `armor` 减伤（至少 1 点），生效后设置 `invulnLeft = invuln_seconds`；无敌期内返回 0。`queueSummonHit` 与 `queueHeroHit` 相同，每步每个召唤体只保留最高一击，在第 4 阶段 `stepSummonsConsume` 里统一结算。
  4. `reapSummons` 在第 5 阶段 `cleanupDead` 之后执行：对 `hp <= 0` 或 `timeLeft <= 0` 的召唤体先走退场钩子（分裂在 U11 之外的 U10 接入，这里先留表），再从 `run.summons` 移除；不写 `killsThisStep`、不改 `run.kills`、不生成任何地面掉落。
  5. 分裂统一入口 `splitOnExit(run, summon)`：仅当 `fromCut !== true && splitDone !== true && splitCount > 0` 时，用 `enqueueSpawn` 生成 `splitCount` 个子体，子体 `hp` / `damage` / `maxTime` 取父体的 `split_child_share`，`splitDone = true`，同时把父体 `splitDone` 置真。
- **Patterns to follow:** `queueHeroHit` / `resolveHeroStepHit` 的“每步最高一击”写法；`tests/unit/game/pickups.test.ts` 的上限测试方式。
- **Test scenarios:**
  - `maxTotal = 20` 时第 21 个请求被丢弃；`maxPerKind = 6` 时同种第 7 个被丢弃，其他种类仍可生成。
  - `damageSummon` 受 `armor` 减伤且最低 1 点；无敌期内再次受击返回 0；`invuln_seconds` 过后恢复。
  - 同一步两次入队，只结算最高一击。
  - 友方召唤体 `hp <= 0`：从 `run.summons` 移除，`killsThisStep`、`run.kills`、`run.pickups` 全部不变。
  - Covers AE4. 带 `splitCount` 的友方召唤体分别因 `hp <= 0` 与 `timeLeft <= 0` 退场，各生成 `splitCount` 个子体；子体出生 `splitDone = true`，其退场不再分裂。
  - Covers AE4. `fromCut: true` 的同款召唤体被击败：不分裂、不掉落、`killsThisStep` 不变。
  - 同一召唤体在同一步被 `hp` 与 `timeLeft` 同时判死，只分裂一次。
  - 缺少 `summonTuning` 时 `createRun` 不抛错，`run.summons` 保持为空。
- **Verification:** 测试通过；边界测试通过；`grep` 确认 `src/game/summons/` 内没有玩法数字字面量。

### U9. 召唤卡部署与遗留额度

- **Goal:** 召唤卡按冷却部署召唤体，遵守上限与反浪费规则，并让 `p_leftover` 的击杀额度兑换小鬼。
- **Requirements:** R7、AS2、AS3
- **Dependencies:** U8
- **Files:**
  - 修改 `src/game/cards/summon.ts`、`src/game/cards/behaviour.ts`（`CardWorld.summon`、`summonRoom`；`CardState` 的 `redeployLeft` / `redeployTotal` 写入）、`src/game/cards/runtime.ts`
  - 创建 `src/game/summons/credits.ts`、`src/game/summons/archetypes.ts`（先放分类函数）
  - 测试 `tests/unit/game/summons.test.ts`、`tests/unit/game/card-effects.test.ts`
- **Approach:**
  1. `classify(row)` 按 KTD7 的顺序返回原型名，并保证 11 张召唤卡的 55 个行都有且仅有一个归类。
  2. `summon` 行为：`wait -= dt`；就绪时用 `world.nearest(hero, seek_radius)` 判断是否有敌人，没有则保持就绪、不进入冷却；有则取 `room = world.summonRoom(kind)`，`room <= 0` 同样不进冷却，否则请求 `min(count, room)` 个，并设 `wait = cooldown`。
  3. 每步同步 `redeployLeft = max(0, wait)`、`redeployTotal = cooldown`，供 UI 使用。
  4. 请求内容：`kind = card.id`、`cardId`、`source = state.source`、位置在英雄周围 `spawn_ring` 半径内等角分布、`damage = row.damage`、`maxTime = row.duration × (1 + bonuses.durationBonus)`、原型所需的行字段快照。
  5. `s_hero` 继承：`hp = player.maxHp × inheritPercent`、`armor = player.armor × inheritPercent`、`speed = player.speed × inheritPercent`（`SummonInstance.speed` / `armor`）；其他召唤体 `speed = row.moveSpeed ?? row.speed ?? 0`、`armor = 0`。
  6. `credits.ts`：第 1 阶段若 `run.summonCredits > 0`，找到当前持有的 `bomber` 原型卡，每个额度兑换 1 个小鬼（用该卡当前行），受 `summonRoom` 限制，用掉多少减多少，没有持有或没有空位则保留。
- **Patterns to follow:** `buildCardStates` 构造 `CardState` 的方式；`pickups.ts` 里 `leftoverKills` 与 `summonCredits` 的累计。
- **Test scenarios:**
  - 55 个召唤行各自 `classify` 的结果与 KTD7 表一致，且没有行落入“无原型”。
  - 敌人在 `seek_radius` 之外：部署被推迟，冷却不消耗；敌人进入后下一步部署。
  - 同种已满 6 个：不部署且冷却保持就绪；移除一个后立即补 1 个，而不是整个 `count`。
  - `p_duration` 与 `p_curse` 的加成体现在 `maxTime` 与最终伤害上。
  - `s_hero` 5 级（`inheritPercent 0.5`）：英雄 `maxHp 200`、`armor 4`、`speed 200` 时召唤体 `hp 100`、`armor 2`、`speed 100`。
  - `p_leftover` 额度 3、持有 `s_imp` 且空位足够：当步兑换 3 个小鬼，额度归 0；没有 `s_imp` 时额度保持 3。
  - `effect.test.ts` 的假世界新增 `summon` / `summonRoom` 记录。
- **Verification:** 测试通过；`CardState.redeployLeft` 在部署后等于 `cooldown`。

### U10. 射手 / 脉冲 / 近战原型（8 张卡）

- **Goal:** 无人机、炮台、灵植、寒冰猪、三首犬、战地鸭、英灵、分裂萤按各自数值移动、攻击与退场。
- **Requirements:** R7、R8（英灵抗线、萤火虫双路径分裂）
- **Dependencies:** U9
- **Files:**
  - 修改 `src/game/summons/archetypes.ts`、创建 `src/game/summons/engine.ts`（`stepSummonsMove`、`stepSummonsProduce`）、修改 `src/game/world/run.ts`（五阶段接线：第 2 阶段移动、第 3 阶段在 `stepRunCards` 之后产出）
  - 测试 `tests/unit/game/summons.test.ts`、`tests/unit/game/card-effects.test.ts`
- **Approach:**
  1. 每步第 2 阶段：`timeLeft -= dt`、`invulnLeft -= dt`；有 `speed > 0` 的单位朝最近敌人（`seek_radius` 内）移动，到达“攻击距离”后停下并设置 `facing`；静止原型（炮台、灵植、寒冰猪、三首犬）不移动。
  2. 第 3 阶段（`stepRunCards` 之后）按原型出手：
     - `shooter`（无人机、炮台、分裂萤、三首犬）：`cooldownLeft` 自减，就绪时对最近敌人射 `bulletCount`（缺省 1）发，弹速 `bulletSpeed ?? default_shot_speed`；`headCount` 存在时改为朝以最近敌人方向为起点、按 `2π / headCount` 等角的各方向各射 1 发。
     - `pulse`（灵植、寒冰猪）：以自身为圆心、半径 `range` 的面积 `Shot`，寒冰猪附带 `slow = slowPercent`、`slowFor = slowDuration`。
     - `melee`（战地鸭、英灵）：靠近到 `radius + e.radius + melee_reach` 内，每 `attackInterval` 出一次小半径面积 `Shot`。
  3. 伤害一律为 `shotDamage(damage, 'summon', run.bonuses, 0, false, critBase)` 后写入 `Shot`，`source` 取召唤体的 `source`。
  4. 分裂萤退场沿用 U8 的 `splitOnExit`；其余原型无退场效果。
  5. 召唤体的 `Shot` 在没有敌人时不产出。
- **Patterns to follow:** `projectile.ts` 的扇形散布；`orbit.ts` 的逐步推进写法。
- **Test scenarios:**
  - 无人机 3 级（`count 2`、`bulletCount 1`）：部署 2 架，向最近敌人以 `moveSpeed` 靠近并每 0.7 s 射 1 发。
  - 炮台：位置不变，朝范围内最近敌人射击，`bulletSpeed` 取行值；范围外无敌人时不射。
  - 灵植：只对 `range` 内敌人产生脉冲，脉冲间隔等于 `fireRate`。
  - 寒冰猪：被命中的敌人 `slowBy` 等于 `slowPercent`、`slowLeft` 等于 `slowDuration`。
  - 三首犬 1 级（`headCount 3`）：每次出手 3 个方向相差 120°；5 级（`headCount 4`）为 4 个方向。
  - 战地鸭：靠近后按 `attackInterval` 啄击，对范围外的敌人不出手。
  - 英灵：血量等于继承值，被敌人接触后掉血并可被击杀（配合 U12）。
  - Covers AE4. 友方分裂萤被击杀与自然到期各生成 `splitCount` 个子体；子体再退场不分裂。
  - 召唤体存活期间累积的伤害记入对应卡槽的 `damageRecord`。
- **Verification:** 8 张卡的 `effect.test.ts` 通用用例（在 U14 打开）本地可先手动跑通；`npm run test:unit` 绿。

### U11. 冲锋 / 跳跃 / 自爆原型（3 张卡）

- **Goal:** 冲锋牛、跳跃兔、小鬼各自按数据冲撞、踩踏与引爆。
- **Requirements:** R7、R8（小鬼拉怪后引爆）
- **Dependencies:** U10
- **Files:**
  - 修改 `src/game/summons/archetypes.ts`、`src/game/summons/engine.ts`
  - 测试 `tests/unit/game/summons.test.ts`
- **Approach:**
  1. `charger`：`cooldownLeft` 到 0 时锁定朝向最近敌人的方向、进入 `phase = 'charge'`、`phaseLeft = charge_duration`，以 `chargeSpeed` 直线前进；冲锋期间，与未被 `hitIds` 记录的敌人重叠时对其出一次小半径面积 `Shot` 并记入 `hitIds`；结束后 `phase = 'recover'` 并把 `cooldownLeft` 设为 `chargeInterval`，同时清空 `hitIds`。
  2. `hopper`：每 `hopInterval` 选最近敌人起跳，`phase = 'hop'`，滞空 `hopInterval × hop_air_share`，`hopZ` 按 `sin(π × 进度) × hopHeight` 变化；落地时在落点出一次半径 `hop_land_radius` 的面积 `Shot`。
  3. `bomber`：以 `speed` 冲向最近敌人；接触敌人或 `timeLeft <= 0`（在第 3 阶段开头判定）时出一次半径 `explosionRadius` 的面积 `Shot`，并把自身 `hp` 设 0；被敌人打死不爆炸（AS1）。
- **Patterns to follow:** `ai.ts` 里 `charge` 敌人的阶段推进写法（`windup` / `dash` / `recover`）。
- **Test scenarios:**
  - 冲锋牛 1 级：冲锋 0.6 s 内每个被穿过的敌人只受一次伤害；间隔 `chargeInterval` 后再次冲锋；5 级 `count 2` 时两头牛独立冲锋。
  - 跳跃兔：`hopZ` 在跳跃中点接近 `hopHeight`，落地为 0；落点半径内的敌人受伤，半径外不受。
  - 小鬼：接触即爆，爆炸半径 `explosionRadius`，`hp` 变 0 并在第 5 阶段被移除，不重复爆炸；寿命到期也爆炸一次；被敌人打死不爆炸。
  - 小鬼爆炸伤害经过 `p_curse` 加成。
  - 额度兑换出的小鬼与卡牌部署的小鬼行为一致。
- **Verification:** 测试通过；11 张召唤卡的 55 个行全部能在假世界里产生至少一个效果（U14 打开通用用例时确认）。

### U12. 仇恨与召唤体承伤

- **Goal:** 敌人在英雄与附近友方召唤体之间按嘲讽权重选目标，并能伤害与击杀召唤体。
- **Requirements:** R8、F3
- **Dependencies:** U11
- **Files:**
  - 创建 `src/game/summons/focus.ts`
  - 修改 `src/game/enemies/ai.ts`（`stepOne` 与 `stepShots`）、`src/game/combat/hero.ts`（`collectContactHits` 旁新增召唤体接触收集）、`src/game/summons/engine.ts`（`stepSummonsConsume`）
  - 测试 `tests/unit/game/enemy-behaviours.test.ts`、`tests/unit/game/summons.test.ts`
- **Approach:**
  1. `focusOf(run, enemy)`：`boss` 与 `bomb` 敌人、或没有友方召唤体时返回英雄；否则按 KTD8 取最小 `距离 × taunt_weight`，仅当小于到英雄距离时返回该召唤体。
  2. `stepOne` 把原先写死的 `player.x/y` 换成 `focusOf` 的坐标；`ranged` 敌人朝召唤体瞄准，`charge` 敌人朝召唤体锁线。
  3. `stepShots`：先检查敌弹是否与任一友方召唤体重叠（半径之和），重叠则 `queueSummonHit` 并移除该弹；否则走原有英雄碰撞。
  4. 接触：敌人与友方召唤体重叠（`e.radius + s.radius`）时 `queueSummonHit(run, s, e.damage)`。
  5. `stepSummonsConsume` 在第 4 阶段把每个召唤体本步最高一击交给 `damageSummon`。
  6. 召唤体为空时 `focusOf` 立即返回英雄，保证千只敌人场面不增加开销。
- **Patterns to follow:** `ai.ts` 的 `defFor` 缓存写法；`collectContactHits` 的遍历。
- **Test scenarios:**
  - 召唤体在敌人 `aggro_radius` 内且 `距离 × 0.7` 小于到英雄距离：敌人转向召唤体；超出半径或更远时仍追英雄。
  - `boss` 与 `bomb` 敌人始终追英雄。
  - 敌人撞上召唤体：召唤体掉血，按“每步最高一击”和无敌期结算，不会一步内被同一敌人多次命中。
  - 远程敌人朝召唤体射击，敌弹命中召唤体并消失，英雄不受击。
  - Covers F3. 召唤体吸引一群敌人后因承伤死亡，英雄在此期间没有掉血。
  - 仇恨切换不依赖召唤体数组顺序（打乱顺序结果一致）。
  - 100 个敌人 × 20 个召唤体的单步耗时有上限断言（用 `performance.now` 做宽松上限，只防止数量级回退）。
- **Verification:** 测试通过；`npm run stress` 的结果在 M2 验证时与改动前对比（见 Verification Contract）。

### U13. 舞台绘制召唤体

- **Goal:** `state.summons` 里的每个召唤体在战场舞台清晰可见、朝向随动。
- **Requirements:** R13、F3
- **Dependencies:** U12
- **Files:**
  - 修改 `src/render/stage.ts`（`summonLayer`、对象池、`show` 与 `animate`）、`src/render/looks.ts`（`summonShape(kind)`）、`src/render/fx/layers.ts`（注释）
  - 测试 `tests/unit/render/layers.test.ts`、`tests/unit/render/summons.test.ts`、`tests/integration/playthrough.spec.ts`
- **Approach:**
  1. `fx.layers.actors` 内的顺序改为：`pickupLayer`、`summonLayer`、`merchant`、`portal`、`eliteLayer`、`bossSlot`、`eliteBars`、`hero`。
  2. 对象池按 `kind` 分组，每步复用；每个实例用 `makeSummon(summonShape(kind), s.fromCut ? RED : SAGE)`，`position.set(s.x, s.y - (s.hopZ ?? 0))`，`face(s.facing)`；多余的池项隐藏。
  3. `summonShape(kind)` 用与 `cardShape` 相同的字符串哈希在 `SHAPES` 中取形状（排除 `hero`、`boss`），不引用 app 层。
  4. `animate` 里与精英相同地对可见召唤体调用 `update(dt)`，并在 `frozen` 时跳过。
  5. 不新增召唤体专属弹道或特效；其面积脉冲与子弹沿用现有路径。
- **Patterns to follow:** `stage.ts` 里 `pickupPools` / `elitePools` 的取用与隐藏写法。
- **Test scenarios:**
  - 渲染层顺序测试保持通过；新增断言 `actors` 子节点的顺序包含 `summonLayer` 且在 `pickupLayer` 之后、`eliteLayer` 之前。
  - `summonShape` 对同一 `kind` 稳定、对 11 个 `kind` 至少产生 3 种不同形状。
  - 召唤体数量减少时多余池项变为不可见。
  - Playwright：在 `?manual=1&scene=play` 下通过 `window.game.state.summons.push(...)` 注入 3 个召唤体，`step(1)` 后截图 `production/qa/evidence/m2-summons.png`，核对三个形状可见且朝向不同。
- **Verification:** 测试通过；截图已留存并核对；没有控制台错误。

### U14. M2 门禁与整合测试

- **Goal:** 把 11 张召唤卡全部纳入“不跳过”的生效检查，并用完整 `stepRun` 验证 AE4 与上限。
- **Requirements:** R15（M2）、R7、R8、R9、AE4
- **Dependencies:** U13
- **Files:**
  - 修改 `tests/unit/game/cards/effect.test.ts`（`PLACEHOLDER_TEMPLATES` 去掉 `summon`；`SKIPPED_LEVELS_MAX = 25`；假世界的 `summon` 记录并让 55 个召唤级各至少产生一个效果）
  - 创建 `tests/unit/game/summons-integration.test.ts`
- **Approach:**
  1. 假世界 `summon(spec)` 记录请求并返回；`summonRoom` 返回足够大的数；断言“远处敌人与贴身敌人”两种场景下各级至少产生一个效果（效果 = `shot` / `zone` / `summon`）。
  2. 整合测试使用真实 `createRun`、`stepRun`：持有每张召唤卡跑数秒，断言召唤体出现、行动、退场且全程无异常；总数不超过 `maxTotal`。
  3. 注释里把 25 的来由写清（`w_retaliate` 5 + 4 张经济 20）。
- **Patterns to follow:** `tests/unit/game/card-effects.test.ts` 的 `arena` 夹具。
- **Test scenarios:**
  - Covers AE4. 完整 `stepRun` 下：友方萤火虫被集火致死与自然到期两条路径各分裂一次；注入的 `fromCut` 召唤体被击败后 `run.pickups` 与 `run.kills` 不变、不分裂。
  - 持有全部 11 张召唤卡并面对 200 个敌人跑 30 秒：`run.summons.length` 始终不超过 `maxTotal`，没有 NaN 坐标。
  - 把某个召唤行的必需字段删掉时 `classify` 抛出明确错误（防止数据回退）。
  - `no-skipped-tests` 的 `DEBT` 不变（仍为 1），`SKIPPED_LEVELS_MAX` 为 25。
- **Verification:** 运行 M2 门禁；独立 `ce-code-review` 完成并处理阻断级意见。

### U15. 「反击」

- **Goal:** `w_retaliate` 在英雄真实掉血且冷却就绪时释放近身范围反击，纯护盾吸收不触发。
- **Requirements:** R10、F4、AE5
- **Dependencies:** U14
- **Files:**
  - 修改 `src/game/cards/trigger.ts`（只负责冷却自减）、`src/game/combat/reactions.ts`（`hpLoss` 通道启用）
  - 测试 `tests/unit/game/reactions.test.ts`、`tests/unit/game/cards/effect.test.ts`
- **Approach:**
  1. `trigger` 行为只做 `state.wait = max(0, state.wait - dt)`，其余全部由 `reactions.ts` 的 `hpLoss` 通道处理（U5 已写通用分发，本单元只补 `trigger` 模板的启用与测试）。
  2. 反击伤害走与 `stepRunCards` 同一套 `resolveRow` 与 `shotDamage`，所以 `p_might`、`p_area` 对它同样有效。
- **Patterns to follow:** U5 的 `reactions.ts` 分发结构。
- **Test scenarios:**
  - Covers AE5. 持有 `w_retaliate` 与 30 点护盾：先受 20 点被护盾完全吸收的攻击，`wait` 仍为 0、没有产生伤害；再受超过剩余护盾并扣 HP 的攻击，当步立刻对半径内敌人造成伤害，`wait` 变为 `cooldown`。
  - 冷却未到时再次真实掉血：不触发；冷却走完后下一次触发。
  - 5 级各自触发时伤害与半径与卡面一致（1 级 30 / 150，5 级 60 / 200）。
  - `p_area` 使反击半径变大。
  - 闪避的一击不触发。
  - `effect.test.ts` 的反应型分支对 `w_retaliate` 各级通过。
- **Verification:** 测试通过。

### U16. 四张经济卡

- **Goal:** `e_gamble`、`e_idle`、`e_roam`、`p_chest` 在 5 个等级下都产生可测的金币收益，并遵守小数结转与反浪费规则。
- **Requirements:** R11、KTD9
- **Dependencies:** U15
- **Files:**
  - 修改 `src/game/cards/economy.ts`、`src/game/cards/behaviour.ts`（`CardWorld.grantGold`、`lastKills`、`heroSpeed`）、`src/game/cards/runtime.ts`（`economy` 模板传原始 `dt`；适配器实现新方法）、`src/game/world/run.ts`
  - 测试 `tests/unit/game/economy.test.ts`、`tests/unit/game/cards/effect.test.ts`
- **Approach:**
  1. `economy` 行为按行字段选择规则：`killInterval` → 击杀型；`goldPerSec` 且 `moveThreshold` → 速度型（`e_idle` 与 `e_roam` 的区别由行的 `moveThreshold` 语义无法区分，所以两者各自在行里补一个方向字段：`e_idle` 补 `whenStill: 1`、`e_roam` 补 `whenMoving: 1`）；`goldAmount` 且 `goldInterval` → 定时型。
  2. 击杀型：`killCarry += world.lastKills()`；每满 `killInterval` 用 `run.rng` 在 `[minGold, maxGold]` 内取整数发放一次，余数保留。
  3. 速度型：`speed = world.heroSpeed()`；`whenStill` 在 `speed < moveThreshold` 时、`whenMoving` 在 `speed >= moveThreshold` 时 `goldCarry += goldPerSec × dt`，整数部分发放，小数留在 `goldCarry`。
  4. 定时型：`clock += dt`，满 `goldInterval` 发放 `goldAmount` 并扣回一个周期；首次发放在满一个周期后。
  5. 发放统一走 `world.grantGold(n)`，适配器把 `n × (1 + bonuses.goldBonus)` 累加进 `Run.goldFrac`，`floor(total + 1e-9)` 入账到 `run.gold`，小数余额留在 `goldFrac`。
  6. 补充数据：`data/cards_functional.json` 里 `e_idle` 5 个行各加 `whenStill: 1`，`e_roam` 5 个行各加 `whenMoving: 1`。
- **Patterns to follow:** `pickups.ts` 里 `leftoverKills` 的累计与取余；`regenHero` 的 `dt` 使用。
- **Test scenarios:**
  - `e_gamble` 1 级（`killInterval 30`、`[50, 200]`）：累计 29 次击杀无金币，第 30 次击杀发放一次落在区间内的整数；一次性 65 个击杀发放 2 次、余数 5；金币值用固定 `rng` 断言。
  - `e_idle` 3 级（`goldPerSec 4`、`moveThreshold 20`）：静止 1 秒发 4 金，移动速度 30 时不发；0.3 秒累计 1.2 金时只发 1、`goldCarry` 为 0.2，下一步继续累计。
  - `e_roam` 1 级（`goldPerSec 2`、`moveThreshold 80`）：速度 100 时每秒 2 金，速度 79 时不发，速度恰为 80 时发。
  - `p_chest` 1 级（`goldAmount 30`、`goldInterval 60`）：59.9 秒无收入，60 秒发 30；5 级 40 秒发 100。
  - `p_greed` 5 级（`goldBonus 0.7`）与 `p_chest` 同持：发放 `round(30 × 1.7)`。
  - `p_haste` 不改变经济卡的节奏（经济卡拿原始 `dt`）。
  - 暂停（`run.clock.paused`）期间 `stepRun` 提前返回，累计器不增长。
  - `effect.test.ts`：4 张经济卡各级在“静止”与“高速移动”两种假世界速度下至少一种产生金币效果，并分别断言 `e_idle` 在移动时无效果、`e_roam` 在静止时无效果。
- **Verification:** 测试通过；`grep` 确认 `economy.ts` 无金币数字字面量。

### U17. M3 门禁与债务清零

- **Goal:** 清空全部占位与跳过债务，使 87 张卡 435 个卡级全部走“不跳过”的生效检查。
- **Requirements:** R15（M3）、全部 R、全部 AE、Success Criteria
- **Dependencies:** U16
- **Files:**
  - 修改 `tests/unit/game/cards/effect.test.ts`（删除 `PLACEHOLDER_TEMPLATES` 与 `it.skip` 分支，`SKIPPED_LEVELS_MAX = 0`，仅保留 `passive` 的 `wired` 判定）
  - 修改 `tests/unit/tools/no-skipped-tests.test.ts`（`DEBT` 改为 `{}`）
  - 创建 `tests/unit/game/full-pool.test.ts`
- **Approach:**
  1. 删除 `effect.test.ts` 中所有 `it.skip(` 文本与相关注释里的同形文字，保证 `no-skipped-tests` 的正则在全仓库计数为 0。
  2. 新增全卡池测试：遍历 `allCards()` 的 435 个卡级，每个都必须“生效”：被动算 `wired`，其余算“产生至少一个效果”。
  3. 把 `SKIPPED_LEVELS_MAX` 保留为 0，作为以后回退的硬拦。
- **Patterns to follow:** 现有 `effect.test.ts` 的分层结构。
- **Test scenarios:**
  - `PENDING_MAX` 为 0 且 `card_pending.json` 为空数组；名册 87 张与 `allCards()` 一一对应。
  - 435 个卡级没有一个被跳过。
  - `DEBT` 为空时，仓库内任何位置新增 `it.skip` 都会让 `no-skipped-tests` 失败（用一个临时字符串断言正则仍有效，不真的写入跳过测试）。
  - 全部 AE1–AE6 在各自单元的测试里都有 `Covers AE<N>.` 对应用例，本单元只复核存在性。
- **Verification:** 运行 M3 门禁与整局 Playwright 视觉检查；独立 `ce-code-review` 完成并处理阻断级意见。

---

## Verification Contract

| 门禁 | 命令 | 适用 | 通过标准 |
| :--- | :--- | :--- | :--- |
| 类型检查 | `npm run typecheck` | M1 / M2 / M3 末 | 无错误（含 `tsconfig.core.json`） |
| 单元测试 | `npm run test:unit` | 每个单元完成时与每个里程碑末 | 全绿；其中包含 `tests/unit/architecture/boundaries.test.ts`（层边界）、`tests/unit/tools/no-hardcoded-constants.test.ts`、`tests/unit/tools/no-skipped-tests.test.ts` |
| 单文件构建 | `npm run build:single` | M1 / M2 / M3 末 | 构建成功，产物可打开 |
| 端到端 | `npm run test:e2e` | M1 / M2 / M3 末 | Playwright 全绿（先构建单文件与压测页） |
| 压测对比 | `npm run stress` | M2 末（`U12` 后） | 与改动前同机对比，帧时间没有数量级回退；召唤体上限生效 |
| 视觉证据 | 手动运行游戏与 devtools gallery | 见下 | 截图保存到 `production/qa/evidence/` |

里程碑专属检查：

| 里程碑 | 数字门禁 | 视觉证据 |
| :--- | :--- | :--- |
| M1 | `PENDING_MAX = 0`、`SKIPPED_LEVELS_MAX = 80`、`DEBT` 仍为 1 | `m1-choice-4.png`、`m1-choice-5.png`、`m1-choice-6.png`；再加一张持有 `w_gas` 与 `s_wall` 时的实机截图 `m1-zones.png`，确认区域可见并按时消失 |
| M2 | `SKIPPED_LEVELS_MAX = 25`、`DEBT` 仍为 1、`PLACEHOLDER_TEMPLATES` 不含 `summon` | `m2-summons.png`（3 个召唤体可见、朝向各异）；一张持有召唤卡的实机战斗截图 `m2-battle.png` |
| M3 | `SKIPPED_LEVELS_MAX = 0`、`DEBT` 为 `{}`、`effect.test.ts` 内无 `it.skip(` 文本 | 一张完整一局中段的实机截图 `m3-run.png`；确认无运行时错误 |

每个里程碑合入前必须各做一次独立 `ce-code-review`；阻断级意见（丢数据、硬 bug、越权、破坏现有功能且能说明触发路径）全部处理后才进入下一里程碑。

回归检查：每次修改 `Shot`、`CardWorld`、`SummonTuning`、`OfferTuning`、`Run` 字段后，用 `grep` 在 `src` 与 `tests` 里查全所有字面量构造点与旧名称（`markHit`、`OfferTuning`、`onHeroHpDamage`、`PLACEHOLDER_TEMPLATES`），不留旧表述。

---

## Definition of Done

全局：

- 87 张名册卡牌的 435 个卡级全部真实生效：`PENDING_MAX = 0`、`SKIPPED_LEVELS_MAX = 0`、`DEBT` 为空对象。
- `AE1`–`AE6` 各自有 `Covers AE<N>.` 的单元测试，并通过。
- 三个里程碑各自独立通过 Verification Contract 中的全部命令，并各完成一次独立 `ce-code-review`。
- `src/game/` 内无新增玩法数字字面量，所有新调优键都在 `data/constants.json` 或卡牌 JSON 内；层边界测试通过。
- `src/game/world/contracts.ts` 与 `src/game/world/run.ts` 只新增可选字段，没有删除或改义任何已有字段；`data/card_roster.json` 未改动。
- 清理：没有遗留的试验代码、被放弃方案的残留、闭包状态版 `lianSheTrait`、`markHit`、未使用的占位分支与过期注释。
- 真机游玩确认：「幸运」4–6 张选卡完整可控，全部召唤物在舞台可见，持续区域按时出现与消失，无控制台错误。

单元：

| 里程碑 | 单元 | 完成信号 |
| :--- | :--- | :--- |
| M1 | U1 | `p_luck` 5 级得 4 / 4 / 5 / 5 / 6 张候选，且被判为 `wired` |
| M1 | U2 | 3 张布局与现状一致，4–6 张满足 Layout Table，`Digit1`–`Digit6` 生效，三张截图留存 |
| M1 | U3 | 近战与投射的全部专有字段生效，债刃满足 AE1 |
| M1 | U4 | 持续区域落地、tick、过期、挡弹、封顶全部可测，`w_fan` 与 `s_wall` 生效 |
| M1 | U5 | 破盾反击满足 AE2，两个钩子默认安装 |
| M1 | U6 | 追锋与连射接入真实出卡流程，状态按卡独立，`markHit` 已删除 |
| M1 | U7 | `w_erase` 满足 AE3，`PENDING_MAX = 0`、`SKIPPED_LEVELS_MAX = 80` |
| M2 | U8 | 召唤体上限、受伤、退场、不掉落规则可测 |
| M2 | U9 | 部署遵守上限与反浪费规则，`s_hero` 继承与小鬼额度生效 |
| M2 | U10 | 8 张卡按数值移动、攻击、退场 |
| M2 | U11 | 冲锋牛、跳跃兔、小鬼按数值运转 |
| M2 | U12 | 仇恨与承伤满足 F3，空召唤体时无额外开销 |
| M2 | U13 | 召唤体在舞台可见、朝向随动，截图留存 |
| M2 | U14 | `SKIPPED_LEVELS_MAX = 25`，AE4 与上限整合测试通过 |
| M3 | U15 | 反击满足 AE5 |
| M3 | U16 | 4 张经济卡 20 个卡级全部产生可测收益 |
| M3 | U17 | 全卡池无跳过，`DEBT` 为空，`SKIPPED_LEVELS_MAX = 0` |

---

## Risks & Dependencies

- RK1. **`launch` 变成热点。** 区域 tick、反应、召唤脉冲都走 `launch`。缓解：区域与召唤体总数有上限（`zones.max_total`、`summons.max_total`）；`focusOf` 在无召唤体时立即返回；M2 末用 `npm run stress` 对比。
- RK2. **`CardWorld` 接口改动牵动较多测试。** 删除 `markHit` 并新增 6 个方法，所有手写假世界（`effect.test.ts`、`card-effects.test.ts`）都要同步。缓解：U6 与 U9 的验证项明确要求 `grep` 查全；这两处改动在同一单元内同时改测试。
- RK3. **第 4 阶段内直接 `launch` 偏离“统一消费入口”。** 原因见 BF4，且仍在消费阶段内；单元 U5 的“顺序回归”用例锁定该行为。
- RK4. **`w_fan` 的手感可能过强。** 见 AS4；只调数据即可，不改结构。
- RK5. **选卡动画依赖大量像素常量。** 缓解：所有位置收敛到 `cardLayout`，并对 `count = 3` 做与现状逐像素一致的断言，U2 截图人工对照。
- RK6. **冻结契约被误改。** 缓解：Stop conditions 明确禁止删除或改义；Definition of Done 要求只新增可选字段。

依赖：`main`（`2d9d33e`）上的冻结契约与五阶段循环；`vitest`、`@playwright/test` 与 `npm run test:e2e` 现有脚本；无新增第三方依赖，也无需外部研究（所有决策都来自本仓库的现有模式，外部调研跳过）。
