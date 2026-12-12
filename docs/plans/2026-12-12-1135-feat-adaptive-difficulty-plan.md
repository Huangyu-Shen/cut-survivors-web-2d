---
title: 难度曲线与暗中调节：统一难度入口、每层先紧后松、按表现分两条线 - Plan
type: feat
date: 2026-12-12
topic: adaptive-difficulty
origin: docs/brainstorms/2026-12-12-adaptive-difficulty-requirements.md
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-brainstorm
artifact_readiness: implementation-ready
execution: code
---

# 难度曲线与暗中调节：统一难度入口、每层先紧后松、按表现分两条线 - Plan

## Goal Capsule

- **Objective:** 每一层的手感是「开头偏紧，卡牌和词条成型后越打越爽」，游戏悄悄照顾玩得吃力的玩家，对玩得好的玩家基本不动，玩家看不到任何难度数字。
- **Means:** 新增一个独立的难度模块作为敌人强度的唯一入口（KTD1）；入口把「层基础倍率 × 层内先紧后松曲线 × 狂暴 × 暗中调节系数」合成几个系数，刷怪、精英、首领、首领招式都只读这几个系数（KTD2、KTD3）。
- **Authority:** 产品行为以 `docs/brainstorms/2026-12-12-adaptive-difficulty-requirements.md` 的 R1–R9 为准；实现机制以本计划 KTD 为准。两者冲突以 R 为准。
- **Execution Profile:** 1 个 PR，6 个单元，按 U1→U6 顺序。从当前 `feat/cut-collage-pr3` 之后切分支（该分支未合入前，本计划的分支叠在它上面）。本地门禁全绿后交独立只读审查，0 阻断才合入。不升版本号、不发布，版本跟随下一次发布。
- **Stop Conditions:** 平衡门槛里 G1、G3、G5、G7、G8 的边界不放宽，过不了就停下汇报；强玩家线上机器人通关率落不进 U6 给的区间，停下汇报；任何地方发现必须往界面里显示难度系数才能实现，停下汇报。
- **Finishing:** 由本仓库编码代理实现，独立只读 `ce-code-review` 通过后合入。

---

## Product Contract

### Summary

现在敌人强度只看时间：每层血量倍率 1、2、3.2，刷怪数和狂暴每分钟加血加伤，越玩越难，与「构筑成型后越打越爽」相反；新牌组下机器人 24 局全败。本计划做三件事：把敌人强度收口到一个入口；每层的基础强度改成「先紧后松再收紧」，层与层靠敌人种类拉开；游戏悄悄看玩家最近的表现，吃力的玩家少受压，玩得好的玩家基本不动。

### Requirements

沿用 `docs/brainstorms/2026-12-12-adaptive-difficulty-requirements.md`：

- R1 每层开头偏难，随后变爽，首领战前收紧。
- R2 逐层升级靠敌人种类：第一层没有远程兵，第二层起出现且保留同屏上限，第三层沿用护卫和自爆。
- R3 难度只有一个入口，别处不再各自乘倍率。
- R4 两条线：照顾线最多降两成血量与伤害、一成半刷怪；原味线基本不动，最多小幅加难。
- R5 调节要慢、要小、骗不了；首领战开始后锁定。
- R6 玩家看不到难度系数。
- R7 数值全在数据里。
- R8 平衡检查按新含义重设，机器人只用来对比，门槛含义改了写进提交说明。
- R9 伤害公式保持集中，只合并重复的倍率计算。

### Acceptance Examples

- AE1（R1）：同一机器人、调节关闭，每层前三分之一的承伤占比高于中段，且中段承伤占比低于首领战前一分钟。覆盖 U2、U6。
- AE2（R2）：第一层 600 秒内不出现远程兵；第二层第一次刷怪池里有远程兵；远程兵同屏不超过 `maxOnScreen`。覆盖 U3。
- AE3（R3）：在难度模块以外，源码里搜不到 `hpMultiplier`、`damageMultiplier`、`rageMultipliers` 的读取。覆盖 U1。
- AE4（R4、R5）：把玩家表现固定为「持续吃力」，系数经若干评估周期降到下限且不低于下限；固定为「表现很好」，系数升到上限且不高于上限；单次评估变化量不超过 `maxStep`。覆盖 U2、U5。
- AE5（R5）：进入首领战后，无论玩家表现如何系数不再变化。覆盖 U2。
- AE6（R5）：玩家一次性受到大量伤害后立刻恢复，系数最多只动一个评估步长，不会为一次低谷放水。覆盖 U2。
- AE7（R6）：界面文案、战报、图鉴的文本里搜不到难度系数相关字段。覆盖 U5。
- AE8（R8）：两次运行同一数据，平衡报告逐位一致（G8）。覆盖 U6。

### Scope Boundaries

- 不做难度选择菜单，不显示难度系数，不做放水提示。
- 不做按构筑强度评分的调节（后续一批的信号）。
- 不改伤害公式本身（`src/game/combat/damage.ts`）。
- 不改卡牌、词条的数值（那是剪纸拼贴批次的事）。
- 不升版本号，不改 `CHANGELOG.md`。

---

## Planning Contract

### Key Technical Decisions

- **KTD1 难度模块是敌人强度的唯一入口，并且用类型让绕过它写不出来。** 新增 `src/game/difficulty/`，导出 `difficultyScale(run)`，返回 `{ hp, damage, count, rate }` 四个系数；刷怪、精英、首领血量与招式伤害都只读它。同时把 `hpMultiplier`、`damageMultiplier`、`rage.hpPerMinute`、`rage.damagePerMinute` 从 `Layer` 类型（`src/content/characters.ts`、`data/layers.json`）里删掉，搬进 `data/difficulty.json` 的 `base.layers[i]` 与 `rage`；任何还在直接读它们的代码会编译失败，所以不需要靠文本扫描兜底。模块只读 `run` 的状态（时间、层、玩家血量、遥测），不写别处。现状有 8 处各自读层倍率：`src/game/enemies/runtime.ts`、`src/game/world/run.ts`（清理阶段）、`src/game/boss/actions.ts`、`src/game/boss/fight.ts`、`src/game/boss/cutexec.ts`、`src/game/boss/cut-math.ts`、`src/game/enemies/elites.ts`、`src/app/offers.ts`。
- **KTD2 系数的合成方式：乘法，四项来源各管各的。** `层基础倍率 × 层内曲线 × 狂暴 × 调节系数`。层基础倍率与狂暴沿用现有数据字段；层内曲线是新的一条随层内时间变化的倍率曲线（先紧后松再收紧）；调节系数在 `[照顾下限, 原味上限]` 内。合成函数是纯函数，单测直接覆盖。
- **KTD3 系数只作用于新生成的敌人，已在场的敌人不变。** 刷怪时把当时的血量与伤害系数写进敌人，场上敌人的强度不会随调节忽高忽低；计数和刷怪速率每步读系数。首领战开始后调节系数锁定，首领血量与招式伤害读锁定后的值。清理阶段分裂体沿用同一入口取值，不再单独算。
- **KTD4 玩家「吃力程度」由三个信号合成，且至少两项超过各自阈值才算吃力。** 三个信号：最近 `window` 秒承伤占血量上限的比例；最近 `window` 秒血量低于 `lowHpLine` 的时间占比；击杀落后程度，即 1 减去（窗口内击杀数 ÷ 窗口内刷出数）。「至少两项」是为了区分「打不动」和「只是被打」：只掉血但击杀跟得上，说明玩家在送人头或站桩，不放水。三项按数据里的权重加权后用指数移动平均去抖。刷出数需要新增一个累计计数（`run.enemies` 上记录每次刷出）。信号读取放在 stepRun 第 5 阶段（清理与记录），评估出的系数从下一步的刷怪起生效，遵守「生成 → 移动 → 产出 → 消费 → 清理记录」的固定顺序。
- **KTD5 防骗放水：下降慢、回升慢、单次低谷不动。** 评估每 `interval` 秒一次，每层开头 `graceSeconds` 秒内不评估；每次系数最多变一个步长（三种步长见下），放水的步长小于收回的步长；两次放水之间至少隔 `cooldown` 秒；换层时只带走一半调节量（`carryOver`）；吃力程度必须超过 `easeThreshold` 并连续 `easeHold` 次评估才开始放水；回到 `relaxThreshold` 以下再连续 `relaxHold` 次才把已放的水收回（以 `maxStepUp` 回到 0）。**加难方向另有触发：** 吃力程度连续 `pushHold` 次评估低于 `pushThreshold`，且窗口内血量没有低于 `lowHpLine`，才以 `pushStep` 向 `+pushMax` 推进；`pushStep` 不大于 `maxStepDown`（加难最慢）。三条步长各管一件事：`maxStepDown` 只管放水，`maxStepUp` 只管收回放水，`pushStep` 只管小幅加难。数据里有这些字段，没有写死的值。
- **KTD6 两条线是同一个系数的两端，不是两套代码。** 系数范围 `[-easeMax, +pushMax]`，再按 `scaleWeights` 分别落到 `hp`、`damage`、`count`、`rate` 四项（`hp`、`damage` 权重为 1，`count` 为 0.75，`rate` 与 `count` 同比例），使照顾端血量伤害最多降两成时刷怪数最多降一成半，符合 R4；`easeMax` 初值 0.20，`pushMax` 初值 0.08：负端是照顾线，正端是原味线上的小幅加难，0 是基础曲线。平衡机器人需要固定在某一端时通过 run 配置的 `pin` 字段钉死，其余代码不知道有「两条线」。
- **KTD7 难度系数不进任何玩家可见文本。** 它可以进内部遥测（给平衡报告用），不进 `src/app` 的界面、战报、图鉴；用一条防护测试扫描 `src/app` 与 `data/ui_text.json` 对系数字段的引用。
- **KTD8 难度可复现。** 难度模块不使用随机数，只读 run 状态；同种子同数据逐位一致（G8）。
- **KTD9 敌人种类按层引入由数据控制。** 远程兵 `ranged` 改为 `fromLayer: 2` 并去掉 `layer1OnlyAfter`；第三层沿用护卫和自爆。不新增敌人。
- **KTD10 首领与精英的等级修正并入入口。** `levelCorrection`（`src/game/boss/boss1.ts`）保留为纯函数，由难度模块在首领与精英出生时调用，首领血量随已剪卡数增加的项也在同一个地方合成；本批不改它的公式，只改调用位置。

### Assumptions

- 现有 `layerTime(run)` 在每层开始时归零，层内曲线以它为自变量（已核实 `src/game/world/run.ts`）。
- `run.telemetry.damageTaken` 累计，每步增量可得（已核实 `src/game/combat/hero.ts:120`）；`run.player.hp / maxHp` 可直接读。
- 每层首领战开始时 `run.phase` 变为 `'boss'`，可据此锁定（已核实 `stepSpawn` 里按 `run.phase === 'boss'` 分支）。
- 精英用 `run.layerIndex`（从 0 起），层数据用 `layer.index`（从 1 起），搬迁时容易错位，U4 的测试专门覆盖。
- 机器人通关率对真人只有参考意义：门槛重设后用于「改动前后对比」和「两端都有路」，不当作难度是否合适的唯一依据。

### High-Level Technical Design

```text
stepRun (每帧固定顺序不变)
 1 spawn   ← difficultyScale(run).hp/.damage/.count/.rate 在这里读
 2 move
 3 produce
 4 consume
 5 cleanup + record ← difficulty 评估器在这里读玩家状态，写入 run.difficulty

difficultyScale(run) =
   layerBase[layer]                      (data/layers.json 现有字段，收窄层间差距)
 × layerCurve[layer](layerTime)          (data/difficulty.json 新增：先紧后松再收紧)
 × rage(layer, layerTime)                (现有，狂暴斜率下调)
 × adaptive(run.difficulty.level)        (新增：[-easeMax, +pushMax]，首领战锁定)
```

评估器的状态只有三样：窗口内的信号累计、平滑后的吃力程度、当前调节等级；都放在 `run.difficulty` 里，由评估器单独写。

---

## Implementation Units

### U1. 难度入口模块，收口所有读层倍率的地方

- **Goal:** 难度只有一个入口；行为不变（此时调节系数恒为 0，层内曲线恒为 1）。
- **Requirements:** R3、R9；AE3。
- **Files:** 新增 `src/game/difficulty/scale.ts`、`src/game/difficulty/index.ts`；新增 `data/difficulty.json`（本单元只含 `base.layers` 与 `rage`）、`src/content/difficulty.ts`（解析校验，U2 在其上增加 `curve`、`adaptive`、`bossScaleCap`）、`tests/unit/content/difficulty.test.ts`；修改 `src/content/characters.ts`（`Layer` 类型去掉倍率字段）、`data/layers.json`（倍率字段搬走）、`src/content/index.ts`、`src/app/run-config.ts`（注入 `difficulty`）；修改 `src/game/enemies/runtime.ts`、`src/game/world/run.ts`、`src/game/boss/actions.ts`、`src/game/boss/fight.ts`、`src/game/boss/cutexec.ts`、`src/game/boss/cut-math.ts`、`src/game/enemies/elites.ts`、`src/app/offers.ts`（卡牌预览读 `baseDamageScale(layerIndex)`，只含层基础倍率，不含调节，免得预览数字被暗中调节影响）、`src/game/index.ts`；新增测试 `tests/unit/game/difficulty-scale.test.ts`。
- **Approach:** `difficultyScale(run)` 先只合成「层基础 × 狂暴」，返回 `{hp, damage, count, rate}`；上述 8 处全部改为读它；`rageMultipliers` 与 `isFrenzied` 保持在 `src/game/layers/spawner.ts`（供难度模块调用），其余文件不再直接调用 `rageMultipliers`，`isFrenzied` 仅供遥测。防护靠类型：`Layer` 上不再有倍率字段，直接读它们的代码编译失败；另加一条文本扫描测试 `tests/unit/tools/difficulty-single-entry.test.ts` 兜住 `rageMultipliers(` 的外部调用。已有违规点在本单元全部清掉，已知债为 0，不留白名单。
- **Test Scenarios:** 第一层第 100 秒的系数等于改动前的 `layer.hpMultiplier * rage.hp`；首领战里读到的伤害系数与改动前相等；分裂体血量系数与清理阶段原来一致；在临时文件里加一处 `rageMultipliers(` 外部调用，文本扫描测试会变红（先看它红再看它绿）；卡牌预览在调节系数不为 0 时数字不变。
- **Verification:** 全量 `npx vitest run` 通过；`npm run balance` 里 G8 逐位一致；改动前后同种子机器人单局结果完全相同（行为不变）。

### U2. 先紧后松的层内曲线与暗中调节评估器

- **Goal:** 难度系数随层内时间先紧后松再收紧；评估器按玩家表现在 `[-easeMax, +pushMax]` 内缓慢滑动；首领战锁定。
- **Requirements:** R1、R4、R5、R7；AE1、AE4、AE5、AE6。
- **Files:** 扩展 `data/difficulty.json` 与 `src/content/difficulty.ts`（增加 `curve`、`adaptive`、`bossScaleCap`）、新增 `src/game/difficulty/adaptive.ts`（评估器）、`src/game/difficulty/curve.ts`；修改 `src/game/world/run.ts`（`run.difficulty` 状态与第 5 阶段调用）、测试 `tests/unit/content/difficulty.test.ts`（补充新字段校验）、`tests/unit/game/difficulty-adaptive.test.ts`、`tests/unit/game/difficulty-curve.test.ts`。
- **Approach:** 数据文件字段：`curve`（每层一条 `[层内秒, 倍率]` 点列）、`adaptive: { interval, window, graceSeconds, cooldown, carryOver, easeMax, pushMax, maxStepDown, maxStepUp, pushStep, easeThreshold, easeHold, relaxThreshold, relaxHold, pushThreshold, pushHold, scaleWeights: {hp, damage, count, rate}, lowHpLine, smoothing, signalThresholds: {taken, lowHp, killLag}, minSignals, weights: {taken, lowHp, killLag}, lockInBoss }`，`base.layers[i]: { hp, damage }`，`rage: { hpPerMinute, damagePerMinute }`，`bossScaleCap`。解析时校验范围（阈值在 0 到 1、`maxStepDown < maxStepUp` 等）并报清楚的错误。评估器按 KTD4、KTD5 实现，纯状态机。层内曲线的初值见 U6。`run.difficulty` 在 `createRun` 里初始化，由评估器单独写，其他模块只读。
- **Test Scenarios:** AE4：喂入「持续吃力」信号，系数降到 `-easeMax` 后不再降；喂入「表现很好」，升到 `+pushMax` 后不再升；每次变化不超过对应步长；AE5：`run.phase` 变为 `'boss'` 后任何信号下系数不变；AE6：一个评估周期内受到大量伤害随后恢复，系数最多变一个步长，且不满足 `easeHold` 时完全不动；各项最大降幅不超过 R4 的数字（血量伤害 20%、刷怪 15%）；加难方向：喂入「表现很好」信号满 `pushHold` 次后才开始以 `pushStep` 上升；层内曲线在每层开头大于中段、首领前收紧；解析器拒绝缺字段与越界值，错误信息包含字段名与文件名。
- **Verification:** 新增测试全绿；`tests/unit/tools/no-hardcoded-constants.test.ts` 通过；先让评估器的「首领锁定」暂时失效，确认 AE5 的测试变红，再恢复。

### U3. 敌人种类按层引入

- **Goal:** 第一层没有远程兵，第二层起出现，同屏上限保留。
- **Requirements:** R2；AE2。
- **Files:** 修改 `data/enemies.json`（`ranged`：`fromLayer: 2`，去掉 `layer1OnlyAfter`，不加 `minLayerTime`，保持「第二层起出现」的字面；第二层开头的压力由层内曲线控制）；测试 `tests/unit/game/spawner.test.ts`、`tests/unit/game/enemy-behaviours.test.ts` 里依赖第一层远程兵的断言按新规则改写。
- **Approach:** 只改数据。核对 `src/game/layers/spawner.ts` 的 `pickEnemy` 对 `fromLayer` 的处理已支持，不改代码；若有测试夹具依赖第一层远程兵，改夹具到第二层。
- **Test Scenarios:** 第一层第 100、300、600 秒各抽样 2000 次刷怪池，不出现 `ranged`；第二层同样条件下出现且尊重 `maxOnScreen`；第三层沿用护卫和自爆。
- **Verification:** `spawner.test.ts` 等通过；`npm run balance` 里 G7 的敌人覆盖不退步。

### U4. 首领、精英与首领招式并入入口

- **Goal:** 首领和精英的血量与招式伤害都从难度模块读，首领战里调节系数锁定。
- **Requirements:** R3、R5；AE5。
- **Files:** 修改 `src/game/boss/fight.ts`、`src/game/enemies/elites.ts`、`src/game/boss/boss1.ts`（`levelCorrection` 调用位置，不改公式）、`src/game/difficulty/scale.ts`（增加 `bossScale`、`eliteScale`）；测试 `tests/unit/game/difficulty-boss.test.ts`。
- **Approach:** 首领与精英出生时的血量由 `bossScale(run, def)` 合成：`def.hp × levelCorrection × 已剪卡数项 × 锁定后的调节系数`；招式伤害读锁定后的伤害系数。「已剪卡数」项保持现状（`sealedForBoss`），同在这一个函数里合成，避免叠成过难；叠加后的上限由数据 `bossScaleCap` 控制，超过则封顶（初值 U6 定）。
- **Test Scenarios:** 首领出生时的血量等于入口合成值；首领战中途改变玩家表现，首领血量和招式伤害不变；已剪卡数增加时首领血量按原公式增加但不超过 `bossScaleCap`；精英同样读入口。
- **Verification:** `boss-*.test.ts` 全部通过；G3 在 U6 复测。

### U5. 暗中不可见、遥测与防护

- **Goal:** 难度系数只进内部遥测，不进玩家可见文本；平衡机器人能钉死系数。
- **Requirements:** R6、R8；AE7、AE8。
- **Files:** 修改 `src/game/world/contracts.ts`（遥测里增加每层各阶段的系数摘要，仅给平衡报告）、`src/game/difficulty/adaptive.ts`（`pin` 支持）、`src/app/run-config.ts`（`difficultyPin` 选项，默认不钉）、`tests/balance/bot.ts`（接受 `difficultyPin`）；新增防护测试 `tests/unit/tools/difficulty-hidden.test.ts`。
- **Approach:** 防护测试扫描玩家可见的文本与渲染：`src/app` 下的界面、战报、图鉴渲染文件，以及 `data/ui_text.json`，不得出现对 `run.difficulty` 或难度系数的引用。`src/app/offers.ts`（只允许读 `baseDamageScale`）与 `src/app/run-config.ts`（只允许注入难度配置与 `difficultyPin`）是明确列出的允许点，测试里写成白名单并说明原因。`pin` 取值 `'ease' | 'push' | 'base'`，只在配置里存在，玩家正式游戏入口不传。
- **Test Scenarios:** 防护测试在界面文件里引用 `run.difficulty` 会变红，`offers.ts` 引用 `baseDamageScale` 不变红；`pin: 'ease'` 时系数从第一步起等于 `-easeMax`；`pin` 未设时行为等于自然调节；报告 JSON 里有每层系数摘要，战报文本里没有。
- **Verification:** 全量测试通过；Playwright `polish`、`readability`、`playthrough` 仍通过（`npm run build:single` 后）。

### U6. 平衡检查按两端重设，调基础曲线

- **Goal:** 平衡门槛按「照顾端」「原味端」分别验收；用数据把层内曲线、层间差距、狂暴斜率调到「先紧后松」，机器人在两端都有路。
- **Requirements:** R1、R8；AE1、AE8。
- **Files:** 修改 `tests/balance/gates.ts`、`tests/balance/report.ts`、`tests/balance/bot.ts`、`data/layers.json`（层基础倍率收窄、狂暴斜率下调）、`data/difficulty.json`（曲线初值）、`tests/unit/balance/gates.test.ts`、`production/qa/evidence/balance/summary.md`（只写本单元产生的平衡输出）。
- **Approach:**
  - 门槛调整：G1（站桩必败）、G3（首领战时长）、G5（商店经济）、G7（单卡审计）、G8（可复现）的边界一律不变。G2、G4 改成在**照顾端**（`pin: 'ease'`）上验收：每姿态通关率 55–95%、姿态差 ≤ 15%、每流派 ≥ 50%、通关时长中位 1200–1500 秒；**原味端**（`pin: 'push'`）上要求通关率不超过 95%（仍有失败）且不低于 `pushWinFloor`（数据里，初值 15%，试玩后可调）。这是门槛含义的变化，提交说明里要写明，并写明不放宽的那五项。
  - 层内曲线「先紧后松」的度量：机器人调节关闭（`pin: 'base'`）时，每层把层内时间分三段，承伤占血量上限的比例满足 前三分之一 > 中三分之一，且 中三分之一 < 首领前一分钟（AE1），写成一个报告项而不是门槛，先观察。
  - 层基础倍率初值（待 U6 迭代，不是承诺值；独立方案建议 1 / 1.5 / 2.1，两者相近，以机器人对比为准）：血量 1 / 1.6 / 2.4，伤害 1 / 1.1 / 1.25，狂暴 `hpPerMinute` 0.12→0.05、`damagePerMinute` 0.06→0.03；层内曲线初值：开头 1.25、30 秒后 1.1、中段 0.85、首领前一分钟回到 1.0。
- **Test Scenarios:** `gates.test.ts` 用手工构造的两端报告验证新判定：照顾端达标且原味端有失败 → 通过；原味端 100% 通关 → 失败；照顾端 0% → 失败；`gateDeterminism` 不变。
- **Verification:** `npm run balance` 全绿（G1–G8 按新含义）；把每次调参后的关键数字（两端通关率、各层三段承伤、首领战时长）写进 `summary.md`；任何一项过不了且调数据调不动，按 Stop Conditions 停下汇报，不改门槛边界。

---

## Verification Contract

- 类型检查：`npx tsc --noEmit -p .`
- 单元测试：`npx vitest run`
- 构建与端到端：`npm run build:single`，再 `npx playwright test tests/integration/polish.spec.ts tests/integration/readability.spec.ts tests/integration/playthrough.spec.ts tests/integration/cut-paste.spec.ts --reporter=line`
- 平衡检查：`npm run balance`（含 G1–G8 与词条组合脚本）
- 视觉与手感：难度不改界面，不需要截图证据；手感以黄鱼试玩为准，机器人只作前后对比。
- 提交只暂存本计划各单元拥有的文件；仓库里原有未提交的截图、`production/qa/evidence/balance/report.json` 旧产物与 `docs/feedback/v0.1.7/` 一律不碰。

## Definition of Done

- U1–U6 的 Verification 全部满足。
- 源码里没有绕过难度入口读层倍率的地方（防护测试通过）。
- 玩家可见文本里没有难度系数（防护测试通过）。
- 平衡检查按新含义全绿，门槛含义变更与不放宽的五项写进了提交说明。
- 独立只读审查 0 阻断。

## Risks & Dependencies

- **调节过强让强玩家觉得被削弱：** 原味端的加难上限很小（`pushMax` 初值 0.08），且放水步长小于收回步长、加难步长最小；试玩后可在数据里调。
- **测试结果难复现：** 调节系数由 run 状态决定，机器人用 `pin` 钉死；自然调节只在专门的评估器测试里验证。
- **首领血量叠加过难：** 首领血量同时受等级修正、已剪卡数项和调节系数影响；U4 用 `bossScaleCap` 封顶，并在 U6 用 G3 复测。
- **分支依赖：** 本计划叠在 `feat/cut-collage-pr3` 之后；该分支的平衡检查当前是红的（G2–G7，新牌组未调），其中一部分由本计划的曲线重做解决，剩余部分（卡牌数值）若 U6 仍过不了，按 Stop Conditions 停下汇报，由负责人决定先调卡牌还是调曲线。
- **新生成才带系数，曲线下降时场上旧敌人偏强：** 层内曲线从紧到松时，已刷出的敌人保留出生时的较高血量，松弛段手感比曲线滞后。U6 度量先紧后松时要按「出生时间」归因，必要时缩短曲线下降段的坡度。
- **评估器字段多、只有机器人能调：** 字段约 20 个，初值靠推理；U6 之后由黄鱼试玩 1–2 局再微调，机器人只作对比。
- **放水预算未设：** 独立方案建议每局放水总量设预算；本计划用 `cooldown` 与 `carryOver` 控制，不另设预算，U6 若发现仍被刷再加。

## Sources & Research

- 上游需求：`docs/brainstorms/2026-12-12-adaptive-difficulty-requirements.md`。
- 代码核对：`src/game/layers/spawner.ts`（`rageMultipliers`、`isFrenzied`、`targetCount`）、`src/game/enemies/runtime.ts`（`stepSpawn`、`cleanupDead`）、`src/game/world/run.ts`（`stepRun` 第 5 阶段、`layerTime`）、`src/game/boss/boss1.ts`（`levelCorrection`）、`src/game/combat/hero.ts:120`（承伤遥测）、`data/layers.json`、`data/enemies.json`、`data/constants.json`、`tests/balance/gates.ts`。
- 代码审计结论：伤害公式集中在 `src/game/combat/damage.ts`，耦合低；难度倍率分散在 8 处，是本计划要收口的对象。
