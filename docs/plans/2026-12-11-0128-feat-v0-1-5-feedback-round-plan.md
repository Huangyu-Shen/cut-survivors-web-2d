---
title: v0.1.5 Feedback Round - Plan
type: feat
date: 2026-12-11
topic: v0-1-5-feedback-round
origin: docs/brainstorms/2026-12-11-v0-1-5-feedback-round-requirements.md
artifact_contract: ce-unified-plan/v1
artifact_readiness: implementation-ready
product_contract_source: legacy-requirements
execution: code
---

# v0.1.5 Feedback Round - Plan

## Goal Capsule

- **Objective:** 朋友再玩时，小怪不再烦人，首领不剪卡也有东西可躲，后期打怪有钱、买卡要取舍，选到的每张卡都看得出作用。
- **Authority:** `origin` 需求文档决定做什么；本文决定怎么做。
- **Execution:** 一个编码 AI 按 M1 → M2 → M3 实现，每段单独开分支、审查、合入（`AGENTS.md` 的流程）。
- **Stop conditions:** 某门槛只有放宽需求本身才能过；或首领中位时长低于 50 秒且加首领血量也救不回。遇到就停下报告。
- **Done by:** M3 合入后升 0.1.5、写更新记录、打包。

## Product Contract

以 `docs/brainstorms/2026-12-11-v0-1-5-feedback-round-requirements.md` 为准，含 R1–R25、F1–F2、AE1–AE5、范围边界。本文不复述数值表。

Product Contract preservation: 含义不变。两处按现有代码做了解释：城墙不按伤害线考核（KTD10）；R8 按"掉出的金"计量（KTD1）。

## Planning Contract

### Key Technical Decisions

**金币与商人**

- KTD1. **后期掉金按时间攒额度、由击杀兑现。** 第 300 秒起按每分钟 15 金累积，额度上限 3；非精英击杀时额度够 1 就掉 1 金。护卫的保底金在 300 秒后也从额度出。固定掉率不行：各层击杀速度差 3–4 倍。前 240 秒的曲线不动，240–300 秒的末点降为 0。
- KTD2. **金币入账只走一个带小数结转的函数**，地面拾取和经济卡共用（`run.goldFrac` 已存在）。
- KTD3. **全部卡共用一个购买次数，涨幅 1.15。** 回血单独计数、单独的涨幅字段，起始 1.15。换层只重置到访状态，保留购买、回血、刷新次数。

**卡牌**

- KTD4. **瞄准行为由卡的数据字段决定，不按卡 ID 分支。** 弧斩、扇射瞄半径内最近敌人，没有才用朝向。后向重锤瞄主角身后半圈里最近的敌人，没有就朝身后打。
- KTD5. **悟道结果由入账函数返回**，升级和商人两条路都显示提示；所选卡已满级时改升另一张未封存、未满级的持有卡。
- KTD6. **复活逐级加"复活后无敌秒数"**，各级仍回满血，5 级仍是 2 次。不削现有 1 级。
- KTD7. **复数、幸运的平级档补现有的次要属性**（弹速、金币或经验），不新增机制。

**精英与首领**

- KTD8. **精英奖励是单独的待选计数。** 只有定时精英带标记；清理阶段累加。弹窗顺序：结算 → 换层 → 精英奖励 → 升级。精英奖励里选卡或剪卡都不推进已处理等级（现在剪卡分支会加 1，要分开）。
- KTD9. **首领新招走数据和通用动作**，扩展现有动作白名单与参数校验：

| 招式 | 做法 | 难度 |
| --- | --- | --- |
| 三段突进 | 冲撞动作加段数和重新预警；现在只有剪卡冲撞能重新预警 | 中 |
| 合围圈 | 以施放时主角位置为心的收缩单缺口环 | 小 |
| 旋转光束 | 新动作，限时，每圈最多命中一次，减速时也绕得开 | 中 |
| 交叉射击 | 两个不动、可打掉的射击点；敌方炮台现在不会开火，要补，并让玩家武器会优先打它 | 大 |
| 收缩双环 | 两个缺口错开的收缩环 | 小 |
| 分区轮落 | 扇形分组依次落下；修多轮进度条 | 中 |

- KTD10. **单卡考核按卡的用途量。** 城墙伤害为 0，按挡下的弹丸考核，对照表写明免于伤害线。同流派中位数只算有伤害的卡；只剩一张时改比全部攻击卡中位数。另加一条全局 2.5 倍上限只针对怒拳（R24）。
- KTD11. **首领招式的安全位置检查补到自带招**：缺口环按缺口算，分区只算当前这一轮；过不了就短暂延后，延后次数有上限。
- KTD12. **每次受击记录来源类别和招式**，用于远程弹丸占比和战报里写出招式名。

### Assumptions

- R2 起始值：追踪 5.8、疾行 4.1、重装 9、分裂 5.8、碎影 3.3、冲锋 10.5、自爆 33。
- 狂暴小精英不给选卡；贪婪不影响剪卡和首领赏金。
- 怒拳起始值：伤害 70 / 95 / 130 / 185 / 280，冷却 2.0 / 2.0 / 1.9 / 1.85 / 1.8。只降伤害做不到"不超模又单次最高"。

### Sequencing

```mermaid
flowchart LR
  M1[M1 修毛病与金币] --> M2[M2 小怪 首领 精英] --> M3[M3 全卡 超强卡 发版]
```

M3 的单卡考核要在 M1 的卡牌修复和 M2 的首领之后量，数值才有意义。

## Implementation Units

### M1 修毛病与金币

Waits on: 无

### U1. 金币与商人

- **Goal:** 后期有钱可捡，涨价跨层生效，货架无满级卡。
- **Requirements:** R8–R13
- **Dependencies:** 无
- **Files:** `data/constants.json`, `src/content/constants.ts`, `src/game/loot/pickups.ts`, `src/game/loot/merchant.ts`, `src/game/layers/transition.ts`, `src/game/world/run.ts`, `src/app/game-app.ts`, `tests/balance/bot.ts`, `tests/unit/game/merchant.test.ts`, `tests/unit/game/merchant-shelf.test.ts`, `tests/unit/game/pickups.test.ts`, `tests/unit/game/layers-progress.test.ts`
- **Approach:** KTD1–KTD3。货架过滤满级和已封存卡；买到满级后从当前货架移除；货架空了只剩回血时界面照常，机器人不空刷。
- **Test scenarios:**
  - 击杀速度快、慢两种情况下，第 5 分钟后每分钟掉金都在 12–18。
  - 前 240 秒掉金与改前一致。
  - Covers AE2. 买两张卡后进第 2 层，任意流派卡价仍按两次涨价。
  - Covers AE3. 贪婪 1 级拾取 20 个 1 金，入账 23。
  - 把 Lv4 卡买到 Lv5 后，货架里没有它，任何文字不含 Lv6。
- **Verification:** 现有"第 300 秒掉金倍率不超过 1"的断言按新曲线改写后全绿。

### U2. 卡牌失效修复

- **Goal:** 边退边打能打到追兵，升级不倒退不空级，悟道看得见。
- **Requirements:** R14–R18
- **Dependencies:** 无
- **Files:** `src/game/cards/projectile.ts`, `src/game/cards/melee.ts`, `src/game/cards/area.ts`, `src/game/cards/apply.ts`, `src/game/combat/hero.ts`, `src/content/cards.ts`, `src/app/game-app.ts`, `src/app/offers.ts`, `data/cards_*.json`, `tests/unit/game/card-effects.test.ts`, `tests/unit/content/cards-text-consistency.test.ts`
- **Approach:** KTD4–KTD7。卡面逐张核对，起点是吸引、护盾（不是每局开局给）、弧斩、扇射、复活。
- **Test scenarios:**
  - 主角持续向右走、追兵在左：后向重锤、弧斩、扇射都让追兵掉血。
  - Covers AE4. 悟道触发且所选卡满级，另一张卡升一级并出现提示；全满级时不报错。
  - 任意卡相邻两级数据不完全相同（守卫测试）。
  - 复活 1 到 5 级逐级更强。
- **Verification:** 原有"弧斩不打背后"的用例按新语义改写。

### M2 小怪、首领、精英奖励

Waits on: M1（合入顺序）。单独成段是项目要求逐段审查合入。

### U3. 小怪减压与受击来源

- **Goal:** 远程怪和其他小怪变温和，能量出远程弹丸占比。
- **Requirements:** R1–R3
- **Dependencies:** 无
- **Files:** `data/enemies.json`, `src/game/enemies/ai.ts`, `src/game/combat/hero.ts`, `src/game/combat/zones.ts`, `src/game/world/contracts.ts`, `src/app/report.ts`, `tests/unit/game/enemy-behaviours.test.ts`, `tests/unit/app/report.test.ts`
- **Approach:** R1、R2 只改数据；KTD12。确认刷怪遵守同屏上限 8。
- **Test scenarios:**
  - 同屏远程怪不超过 8。
  - 普通远程弹丸与首领弹丸分开累计。
  - 第 1 层站桩仍在 240 秒内阵亡。
- **Verification:** 平衡报告能给出远程弹丸占受伤比例。

### U4. 首领招式框架

- **Goal:** 支撑六个新招，叠加剪卡招时仍有可站处。
- **Requirements:** R5, R7
- **Dependencies:** U3
- **Files:** `src/content/bosses.ts`, `src/game/boss/actions.ts`, `src/game/boss/dash.ts`, `src/game/boss/fight.ts`, `src/game/boss/safety.ts`, `src/game/boss/moves.ts`, `src/game/summons/hostile.ts`, `src/game/enemies/runtime.ts`, `tests/unit/game/boss-scheduler.test.ts`, `tests/unit/game/boss-cut-exec.test.ts`
- **Approach:** KTD9、KTD11。先读 `docs/solutions/logic-errors/boss-cut-executor-and-unbounded-arena-invariants.md`。`stepRun` 五阶段顺序不变。
- **Test scenarios:**
  - 首领移动中、远离原点时，每种动作的判定位置与预警一致。
  - 自带招与剪卡招同时存在时仍有安全点。
  - 剪卡招实际释放次数不因新招明显下降。
  - 首领死亡时射击点和持续区域全部清掉。
- **Verification:** 现有首领测试全绿。

### U5. 六个新招、伤害、图鉴与画面

- **Goal:** 每个首领开场一招、半血后一招，一张卡不剪也出现。
- **Requirements:** R4, R6, R7
- **Dependencies:** U4
- **Files:** `data/bosses.json`, `src/render/warnings.ts`, `src/app/codex.ts`, `src/app/report.ts`, `tests/balance/bot.ts`, `tests/unit/content/boss-data.test.ts`, `tests/unit/game/boss-fight.test.ts`
- **Approach:** 按 `origin` R4 表和 KTD9。每招带短名，供图鉴和死因使用。机器人要学会躲新招、打射击点，否则跑分失真。
- **Test scenarios:**
  - Covers AE1. 零剪卡进首领战，开场招出现；半血后另一招出现。
  - 六招预警都不少于 0.8 秒（现有校验下限只有 0.6，需单独断言）。
  - 被新招击杀时战报写出首领名和招式名。
  - 单步掉血不超过最大生命 40%。
- **Verification:** 每招预警和图鉴页各有一张截图存 `production/qa/evidence/`。

### U6. 精英奖励选卡

- **Goal:** 杀定时精英立即选卡。
- **Requirements:** R21–R23
- **Dependencies:** 无
- **Files:** `src/game/enemies/elites.ts`, `src/game/enemies/runtime.ts`, `src/game/world/run.ts`, `src/app/game-app.ts`, `src/app/offers.ts`, `src/ui/screens/cards.ts`, `tests/balance/bot.ts`, `tests/unit/game/elites.test.ts`
- **Approach:** KTD8。选卡界面标题现在是固定文字，改为可传入。
- **Test scenarios:**
  - Covers AE5. 同一步升级并击杀精英，先后两次选卡，等级只加 1。
  - 狂暴小精英死亡不触发。
  - 精英奖励里剪卡后，待处理升级仍在。
  - 同一步主角阵亡或通关，直接结算。
- **Verification:** 截图确认精英奖励标题。

### M3 全卡、超强卡、发版

Waits on: M2（需要其结果）。单独成段原因同上。

### U7. 单卡考核补场景

- **Goal:** 能量出群体、边走边打和各辅助卡生效时的作用。
- **Requirements:** R20
- **Dependencies:** U2
- **Files:** `tests/balance/probe.ts`, `tests/balance/gates.ts`, `tests/balance/report.ts`, `tests/balance/audit.cards.test.ts`, `tests/unit/balance/gates.test.ts`
- **Approach:** KTD10。辅助卡改用不封顶的指标（受到的伤害、回复量），现在护甲、再生等五级读数相同。豁免逐条复核，上限随结果收紧。先用改数值前的数据跑出"改前"基线。
- **Test scenarios:**
  - 一张 5 级全为 0 的攻击卡判不过。
  - 同流派中位数为 0 时不再默认通过。
  - 辅助卡 5 级不高于 1 级判不过。
- **Verification:** 基线报告列出所有未达线的卡。

### U8. 全卡数值与超强卡

- **Goal:** 87 张达到 R19 的线，怒拳、再生降下来。
- **Requirements:** R19, R24, R25
- **Dependencies:** U7
- **Files:** `data/cards_*.json`, `production/qa/evidence/balance/card-audit-v0.1.5.md`, `tests/unit/content/cards-text-consistency.test.ts`
- **Approach:** 顺序：弱卡 → 召唤卡 1–3 级（现在几乎不涨）→ 经济卡 → 辅助卡 → 最后定怒拳（弱卡上调后中位数会变）。护盾流同时加强反击和破盾反击。顺带检查钞雨每次掉金无上限、连锁闪电和光束 3→4 级伤害倒退。
- **Test scenarios:**
  - 怒拳 1–5 级单体不超过全部攻击卡中位数 2.5 倍，且单次伤害仍是近战最高。
  - 再生为 1 / 1.25 / 1.5 / 1.75 / 2%，卡面一致。
  - 召唤卡 1→2→3 级逐级至少提升 15%。
- **Verification:** 对照表覆盖 87 张，每张有改前、改后或不改理由。

### U9. 整体复核与发版

- **Goal:** 门槛全过并出 0.1.5 包。
- **Requirements:** R8, R11, Success Criteria
- **Dependencies:** U8
- **Files:** `tests/balance/gates.ts`, `tests/balance/policy.ts`, `tests/balance/bot.ts`, `package.json`, `CHANGELOG.md`
- **Approach:** 通关率超 95% 或首领中位低于 50 秒时先加首领血量，不回调小怪。结余上限 240 金若被后期收入顶破，换成"每访购买不超过 2 件且很少买空货架"的判定并在报告里写理由；需要加一个见得起就买的机器人策略来量。
- **Test scenarios:**
  - 平衡报告含远程弹丸占比、后期每分钟掉金、每访购买数。
- **Verification:** `npm run package` 通过。

## Verification Contract

| 门禁 | M1 | M2 | M3 |
| --- | --- | --- | --- |
| `npm run typecheck`、`test:unit`、`build:single`、`test:e2e` | 必过 | 必过 | 必过 |
| 改动画面截图 | 必过 | 必过 | 必过 |
| `npm run balance` | 跑一次，G1、G8 必过 | 跑一次，G1、G3 单步上限、G8 必过 | G1–G8 全过 |
| `npm run package` | — | — | 必过 |

M1、M2 里其他平衡门槛变红要在报告里记原因，留到 M3 校准。0.1.x 不跑压测。

## Definition of Done

- 每段：本段 R、AE 有对应的端到端结算测试，独立审查无 P0/P1，试过又放弃的代码已删除。
- 整批：远程弹丸占受伤不超过 15%，对照表交付，版本号与更新记录一致，黄鱼打一局确认体感。

## Risks

- **首领太快死。** 断律巡狩者现在中位 53 秒，离下限 3 秒；本批让玩家变强，预期要加血量。
- **护盾流崩。** 现在通关率靠怒拳撑着，削后可能低于 50%。
- **交叉射击工作量最大。** 做不下来时停下报告，不要悄悄换成别的招。
- **旧报告蒙混过关。** 平衡指纹只覆盖 `data/`，只改代码时旧结论仍能过打包检查，M3 必须重跑。
