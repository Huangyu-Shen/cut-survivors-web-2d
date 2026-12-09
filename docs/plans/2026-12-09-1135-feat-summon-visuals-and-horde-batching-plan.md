---
title: Summon Paper-Cut Visuals and 2000-Enemy Batched Rendering - Plan
type: feat
date: 2026-12-09
topic: summon-visuals-and-horde-batching
origin: docs/brainstorms/2026-12-09-summon-visuals-and-horde-batching-requirements.md
artifact_contract: ce-unified-plan/v1
artifact_readiness: implementation-ready
product_contract_source: ce-brainstorm
execution: code
---

# Summon Paper-Cut Visuals and 2000-Enemy Batched Rendering - Plan

## Goal Capsule

- **Objective:** 玩家在最多 2000 只普通怪同屏的狂暴战场上获得稳定流畅的帧率与清晰的主次层次，并能一眼分辨全部 11 种我方召唤物与 6 种敌方剪牌召唤的造型和关键状态。
- **Means:** 在干净主干（`9460ba3`）上分两段串行交付。**M1** 把真实主战场的普通怪、掉落物、敌弹切到预烘焙图集的合批粒子层，同步落实普通怪压淡与锐利闪白，并把 `npm run stress` 改成直接驱动真实主战场管线、支持 Mac 与 Windows。**M2** 由 Claude Code 实现 11 种召唤的专属多层剪纸造型、机制状态反馈和 6 种敌方红纸变体，配召唤预览页，并在同一台 Mac 复跑压测确认零回退。
- **Product Authority:** `origin` 需求文档只覆盖 **Area D**。Area E（平衡校准与朋友版打包）不属本次范围。
- **Open Blockers:** 无。
- **Execution profile:**
  - **M1**：第三方开发 AI 按 `ce-work` 实现。从最新干净 `main` 切 `feat/d-m1-batching`，本地门禁全绿后停下汇报，等待 Claude Code 唯一只读 `ce-code-review`（`--permission-mode plan --disallowedTools "Write,Edit,NotebookEdit"`）。
  - **M2**：用户已在 `origin` 里明确授权 Claude Code 实现。从 M1 合入后的 `main` 切 `feat/d-m2-summon-visuals`。**不得自审**：实现完成后由另一个独立只读会话复核（R11）。
  - 不自行合并、不推送、不提交（无用户指令不 `git commit`）、不提前做后续里程碑。
- **开工前置:** `origin` 与本计划须先进入 `main`（规划时 `origin` 仍是未跟踪文件）。何时提交由 Huangyu 决定。
- **Stop conditions（出现即停下呈报）:**
  - 需要改 `data/card_roster.json`，或改任何战斗数值、结算结果。
  - 需要 11 色以外的新颜色。注意：用调色板常量按比例混合出的压淡色不算新颜色（见 KTD2）。
  - 需要改 `stepRun` 五阶段顺序，或放宽任何现有守卫测试。
  - M1 U1 的预测量显示：2000 怪下纯 `stepRun` 单步耗时已吃掉帧预算，且不改规则结果就无法优化（见 RK1）。
  - M1 在 Mac 上连续两次压测仍不达标，且已按 KTD7 的分部耗时定位到瓶颈不在本计划范围内。
  - *Baseline Facts* 与实际代码不符，且影响 KTD 结论。
  - 同一里程碑审查两轮仍未收敛。

---

## Product Contract

### Summary

把真实主战场的高频实体（普通怪、掉落物、敌弹）切到预烘焙图集的合批粒子渲染，落实怪潮压淡与受击闪白，并让压测命令直接驱动这条真实管线、在 Mac 与 Windows 上都能跑（M1）。随后在已达标的压淡怪潮上，为 11 种召唤补齐专属多层剪纸造型、机制状态表现与敌方红纸变体，并复跑压测确保零回退（M2）。

### Problem Frame

主干 `9460ba3` 上，三层狂暴的同屏普通怪上限都是 2000（`data/layers.json` 的 `rage.targetCap`），但真实主战场仍为每只普通怪维护一对独立 `Sprite`、为每个掉落物维护一个独立 `Container`、为每颗敌弹维护一个独立 `Sprite`。粒子合批图集只接在旧的独立压测页上。普通怪仍用高饱和红/橙/酒红，受击只是半透明变淡。`tools/stress.mjs` 写死了 Windows 双显卡参数和 PowerShell 电源查询，且压的是脱离主战场的旧 `Horde` 演示管线。11 张召唤卡在主战场里全部哈希到 8 种通用多边形，状态数据没有被消费。

### Key Decisions（来自 origin，已确认）

- Area D 覆盖双核心，并顺手落实普通怪压淡与受击闪白；领域叠加视觉和召唤弹道重绘不在内。
- 合批与 Mac 压测直测真实主战场渲染管线，并兼容既有 Windows 配置。
- 11 种召唤采用“专属多层剪纸造型 + 机制状态反馈 + 敌方剪牌变体”全规格。
- “底座先行 → 视觉压轴”两段串行；M2 由 Claude Code 实现并配独立只读复核。

### Requirements

需求 R1–R12、流程 F1–F3、验收示例 AE1–AE6 以 `origin` 为准，本计划不复述、不改写（见 Planning Contract 的保留声明）。下文用 `R*` / `AE*` 直接引用。

<!-- ce-section: work-relationships -->
### How This Work Fits Together

- **Area A–C**（已合入）提供 11 张召唤卡与 `SummonInstance` 状态字段、BOSS 剪牌召唤、`Stage.configure({ screenShake, damageNumbers })` 开关。Area D 沿用并保持它们。
- **Area E** 依赖 Area D 的 2000 怪流畅度与完整召唤视觉作为对外发包的质量门槛。

### Scope Boundaries

- **Deferred for later:** Area E；领域高密度叠加封顶；纸墙耐久裂纹；召唤弹道与脉冲独立重绘。
- **Outside scope:** 超出 11 种的新召唤卡、改召唤或敌人的数值、新色板、`data/card_roster.json`。
- **本计划额外划出（需 Huangyu 另行点头）:** 旧 `Horde` 演示管线的退役（`src/game/world/horde.ts`、`src/render/horde/stage.ts`、`src/render/horde/effects.ts` 及其数据与测试）。M1 只让压测页不再使用它们，不删除（涉及大块删除，属先问清单）。M1 汇报里列出“已无生产引用”的清单供拍板。

### Outstanding Questions

- **Resolve Before Planning:** 无。
- **Deferred to Planning（均已在本计划收口）:**
  1. 9 种普通怪的图集排布、体型、离散朝向、闪白帧与尺寸预算 → KTD1、KTD2、KTD3。
  2. 掉落物与敌弹的合批组织，以及 `createStage` 与压测共享真实管线的入口与边界 → KTD4、KTD5、KTD6。
  3. `tools/stress.mjs` 的双平台探测、CLI 与证据命名 → KTD8、KTD9。
  4. 11 种召唤的构件规格、状态驱动、预览入口 → KTD10–KTD14。
  5. M1/M2 的实现单元、验证与 DoD → *Implementation Units*、*Verification Contract*、*Definition of Done*。

### Sources / Research

- `docs/brainstorms/2026-12-09-summon-visuals-and-horde-batching-requirements.md`（`origin`）
- `docs/plans/2026-12-05-2227-feat-horde-art-direction-plan.md`（普通怪缩到样张约六成、压淡、薄阴影、闪白帧、16 朝向）
- `docs/plans/2026-12-06-0020-feat-horde-stress-sample-plan.md`（负载、60 秒采样、≥59fps 门槛、单显卡判定逻辑）
- `docs/plans/2026-12-08-1703-feat-extended-ui-and-run-readability-plan.md`（计划结构与开关契约）
- `docs/solutions/developer-experience/headless-installed-chrome-clips-pixi-text-2026-12-06.md`
- 源码：`src/render/{stage,looks,index}.ts`、`src/render/fx/{stage,things,layers}.ts`、`src/render/horde/*`、`src/devtools/{stress,fx,gallery}/*`、`tools/stress.mjs`、`src/game/world/contracts.ts`、`src/game/summons/*`、`src/game/boss/cutexec.ts`、`src/game/combat/spawns.ts`、`src/app/game-app.ts`
- 数据：`data/{cards_summon,enemies,layers,devtools_stress,constants}.json`

---

## Planning Contract

**Product Contract preservation:** Product Contract unchanged（见 `origin`）。本计划没有改动 `origin`，也没有改动任何 `src/`、`data/`、`tests/`、`tools/` 文件。

### Baseline Facts（规划时读码所得）

**主战场渲染（`src/render/stage.ts`）**

- BF1. `createStage` 里每个普通怪是一对 `Sprite`（影子 + 本体），按敌种池化，放进 `fx.layers.crowd`。纹理由 `fx.bake(Container)` 用 Pixi 矢量图形烘出（分辨率固定 2）。每帧 `show()` 逐个设置 `position/rotation/alpha`。受击为 `body.alpha = e.flash > 0 ? 0.55 : 1`。
- BF2. 颜色是 `paper(kind)`：对 `kind` 字符码求和后在 `[RED, ORANGE, WINE]` 里取一。`stage.ts` 的 `fire()` 还把同一个 `paper(kind)` 作为击杀纸屑的 `colorOf`。重型怪（`HEAVY_KINDS` 仅 `tank`）在本体上加一块 `#201B17` 的暗核。
- BF3. 形状来自 `src/render/looks.ts` 的 `enemyShape(kind, ai)`：`chaser→tri`、`dart→dart`、`tank→pent`、`splitter/shard→plus`，其余按 AI：`ranged→diamond`、`charge→arrow`、`ward→hex`、`bomb→star`。9 种普通怪映射到 7 种形状。`tests/unit/render/layers.test.ts` 断言了其中几项。
- BF4. 敌弹是 `fx.layers.warnings` 里的 `Sprite` 池，共用一张烘焙的红色 `diamond`（半径 12），按 `atan2(dy, dx)` 旋转。
- BF5. 掉落物是 `makePickup(kind)` 的 `Thing`（`Container` + 每帧 `update`：上下漂 `sin(t·4)·3`，金币沿 x 轴缩放旋转，其余缩放脉动 ±6%），放在 `pickupLayer`。`PickupKind` 为 `xp/gold/heal/magnet/bomb`（渲染名 `nuke`）。
- BF6. `ACTOR_ORDER = ['pickupLayer','summonLayer','merchant','portal','eliteLayer','bossSlot','eliteBars','hero']`，由 `tests/unit/render/summons.test.ts` 与 `layers.test.ts` 锁定。层序 `LAYER_ORDER = zones, crowd, strikes, warnings, actors, bursts, numbers`，每层有显式 `zIndex`。
- BF7. `Stage.configure({ screenShake, damageNumbers })` 与 `Stage.stats() → { numbers, trauma }` 已存在（Area C），`stats` 已经由 `window.game.stats()` 暴露。
- BF8. `createFxStage` 的 `resolution = fitted() × devicePixelRatio`，窗口缩放时 `fit()` 会改分辨率。`createStage` 目前拿不到当前分辨率。
- BF9. 召唤在 `show()` 里按 `${kind}:${ally|cut}` 池化 `makeSummon(summonShape(kind), SAGE|RED)`。`summonShape` 是对 `kind` 的字符串哈希对 8 种形状取模。位置 `y - hopZ`，朝向 `facing`。

**旧合批基础（`src/render/horde/*`）**

- BF10. `paper.ts` 提供 `ring/place/piece/fill/table`：手剪毛边（确定性抖动）、折叠、阴影的 canvas 2D 绘制，只在启动时用。`particles.ts` 的 `sheet(count, texture, scale, turns)` 创建固定数量的 `Particle`，未用的停到 `x=y=-10000`；`dynamicProperties = { position, uvs, rotation?, color?, vertex: false }`。
- BF11. `atlas.ts` 的 `paintAtlas(scale)` 把所有件画到一张 `2048×2048` 的画布上，超出即抛错。普通怪是自带的 4 个形状（`SHAPES`，与主战场 `enemyShape` 不一致），`NORMAL_SCALE = 0.62`，`FACINGS = 16`，另有白色闪白帧。**它的形状、颜色表与主战场不是同一套**，不能直接拿来用。
- BF12. 旧 `createHordeStage` 的 `crowd()` 按槽位下标顺序写粒子。它读的是旧 `Horde`（`Float32Array` 池），不是 `Run`。

**压测（`src/devtools/stress/*`、`tools/stress.mjs`、`data/devtools_stress.json`）**

- BF13. `page.ts` 用 `createHorde/stepHorde`（旧演示引擎）+ `createHordeStage`，不是 `Run` + `createStage`。结果对象含 `parts`（move/attack/loot/draw/render）、`onField`、`gpu`、`canvas`、`rules`。`window.stressResult` 与 `window.game`（`scene/state/press/hold/step`）是 E2E 的入口。
- BF14. `judge.ts` 是纯函数，门槛来自 `data/devtools_stress.json`：`warmup 5s`、`seconds 60`、`min_fps 59`、`slow_ms 20 / slow_share 0.01`、`hitch_ms 30 / hitches 3`、`longest_ms 50`。画布必须铺满全屏（与 `screen × DPR` 相差 ≤2px），`expect` 为显卡名里要出现的词。**没有“拒绝软件渲染”的检查。**
- BF15. `tools/stress.mjs` 的 `CARDS` 写死 `intel`/`nvidia` 与 `--force_low_power_gpu` / `--force_high_performance_gpu`；`powerSource()` 调 `powershell`；`measureInChrome` 用 `chromium.launch({ channel: 'chrome', headless: false })` + CDP `Browser.setWindowBounds fullscreen`。证据命名 `YYYYMMDD-HHMMSS-<card>.json|png`，目录 `production/qa/evidence/horde-stress/`。`stressRun({ time, build, power, measure, save, log })` 已把平台相关部分注入，`tests/unit/tools/stress.test.ts` 用假注入测它。
- BF16. `stress.html` 是单文件构建（`npm run build:stress → dist-stress/`），入口 `src/devtools/main.ts`。`tools/boundaries.mjs`：`devtools` 可导入 `core/content/game/render/ui/platform/app/hook`；其余模块不得导入 `devtools`。`app` 只能经 `src/app/index.ts` 被导入。

**Run 与召唤（规则层，只读）**

- BF17. `src/app/game-app.ts` 里的 `runConfig` 是 `startGame()` 内部的对象字面量（约 40 个 content 常量），压测页拿不到。
- BF18. 同屏上限：每层 `targetCap = 2000`、`maxEnemyShots = 150`、`hordeWaves` 最多 `+36`（不受 cap 限制）；分裂产物（`shard`）与 `pendingSplits` 也可超过 cap；`summons.max_total = 20`。BOSS 剪牌召唤另受 `boss.tuning.caps` 限制。
- BF19. `spawner.ts` 导出 `isFrenzied(layer, t)`；`rageMultipliers(layer, t).targetCount` 在曲线末点之后每 `targetInterval` 秒加 `targetIncrement`，封顶 `targetCap`。`runtime.cap = targetCount(layer, t)`，`stepSpawn` 按 `spawnRateAt` 补怪。`src/game/index.ts` 已导出 `placeEnemy / spawnElite / spawnPickup / enqueueSpawn / applyOffer / createRun / stepRun`，未导出 `rageMultipliers`。
- BF20. `EnemyInstance` 有 `flash`（受击闪白剩余秒）、`ai`、`elite`、`boss`、`proxyOf`（BOSS 剪牌召唤的可被命中的本体，`isAttachment` 为真，画面上不画成人群）。
- BF21. `SummonInstance`：`kind === cardId`（友方与敌方都是），`radius` 取 `summon_tuning.default_radius = 12`（**所有召唤半径相同**，分裂小萤也不缩），`facing`、`phase`（`idle/charge/hop/recover`）、`phaseLeft`、`hopZ`、`splitDone`、`cooldownLeft`、`timeLeft/maxTime`、`speed`、`row`（卡牌行快照）、`fromCut`、`archetype`（仅敌方：`melee/ranged/turret`）。敌方剪牌召唤的 `row` 为 `{}`。
- BF22. 召唤原型（`classify(row)`）：`explosionRadius→bomber`（小鬼）、`chargeSpeed→charger`（牛）、`hopInterval→hopper`（兔）、`attackInterval→melee`（鸭、英灵）、`pulse→pulse`（灵植、寒冰猪）、`fireRate→shooter`（无人机、炮台、萤、三首犬）。**移动召唤才有 `speed > 0`**：炮台、灵植、寒冰猪、三首犬的 `speed` 为 0（不会走动）。
- BF23. 小鬼没有 `phase` / 引信字段：靠近敌人接触即自爆（`hp = 0`）。**规则层没有“即将自爆”的状态可读。**
- BF24. 分裂：`splitOnExit` 只对非 `fromCut`、非 `splitDone` 的友方生效；子体 `splitDone = true`，伤害、生命、时长乘 `split_child_share`（0.5），**半径不变**。
- BF25. 具备 `boss.prototype: "summon"` 的卡正好 6 张：`w_drone`、`w_turret`、`s_duck`、`s_firefly`、`s_hero`、`s_cerberus`。`s_bull`、`s_hopper` 的剪牌原型是 `dash`，`s_mistletoe` 是 `zone`，`s_imp` 是 `aoe`，`s_boar` 是 `debuff`，它们**不生成**敌方召唤。
- BF26. `p_leftover` 经 `credits.ts` 用小鬼卡自己的 `card.id` 生成召唤，所以“剩饭小鬼”的 `kind` 就是 `s_imp`，天然与同卡共用造型。
- BF27. 调色板（`src/core/shapes.ts`）：`INK #201B17`、`PAPER #EDE6D6`、`CARD #FBF7EC`、`MID #7D7264`、`RED #D8381F`、`WINE #8F2230`、`ORANGE #EF7D16`、`BLUE #2447A6`、`GOLD #E3A81B`、`SAGE #9DB59A`、`TABLE #2B241E`，共 11 色。

**环境与守卫**

- BF28. Playwright 默认用 SwiftShader 软件渲染启动浏览器（`playwright.config.ts`）。**软件渲染下的帧率不能作为压测依据**；压测命令用自己的有头 Chrome 启动。
- BF29. 无头 Chrome 会裁切 Pixi 文字，见 `docs/solutions/developer-experience/headless-installed-chrome-clips-pixi-text-2026-12-06.md`。召唤预览页的留证截图用有头 Chrome。
- BF30. `tests/unit/tools/no-hardcoded-constants.test.ts` 只扫 `src/game` 里的退役常量；`tests/unit/architecture/boundaries.test.ts` 执行 `tools/boundaries.mjs`；`docs-structure.test.ts` 要求计划文件名以 `-plan.md` 结尾、不得是 `requirements-only`。
- BF31. `tests/unit/render/*.test.ts` 在 Node 环境下运行，能 `new Container()`/`Particle`，但没有 DOM（`document.createElement('canvas')` 不可用），也没有 WebGL。凡依赖 canvas 绘制的部分只能由 Playwright 验证；排布、朝向量化、轮廓、调色板这类纯计算必须拆成纯函数在 Vitest 里测。

### Key Technical Decisions

**KTD1. 主战场用一张共享图集 + 三个粒子容器，各占原来的层位**（Governs R1, R3；Resolves Deferred 1、2）

- 新建 `src/render/batch/`，不改旧 `horde/` 的文件，只复用其 `paper.ts`（手剪毛边绘制）。`particles.ts` 增加 `ensure(n)`（见 KTD4）。
- 三个 `ParticleContainer`，共用一张图集纹理源：
  - **人群**：放进 `fx.layers.crowd`（原来的 `Sprite` 对的位置）。
  - **掉落**：**替换** `ACTOR_ORDER` 里 `pickupLayer` 的 `Container`（槽位名不变）。
  - **敌弹**：加进 `fx.layers.warnings`，在 `hazards`/`pulls` 之后（原敌弹 `Sprite` 池的位置）。
- 因此 `ACTOR_ORDER`、`LAYER_ORDER`、每层 `zIndex` 一个字都不改，现有层序测试零修改通过。
- 精英、BOSS、传送门、商人、主角、召唤、预警、飞剑与伤害数字**保持现状**，不进图集。

**KTD2. 普通怪：沿用主战场的形状与配色映射，缩小压淡，烘进图集**（Governs R2；Resolves Deferred 1）

- **轮廓不变**：形状仍取 `enemyShape(kind, ai)`（BF3），保证 `layers.test.ts` 的轮廓区分断言继续成立，也避免重做一套与旧 `horde/atlas.ts` 不一致的形状。
- **体型收束**：绘制半径 = `EnemyDef.radius × body_scale`。现状是 `radius × 1.15`（轮廓比碰撞半径大 15%），改为 `body_scale`，初值 `0.9`，可调范围 `0.8–1.0`，**由 M1 截图标定后定稿**，放进新数据文件 `data/render_looks.json`（见 KTD14 的读取器）。碰撞与伤害半径不变。
- **压淡纸色**：先沿用 `paper(kind)` 的哈希选色，使每个敌种保持原来的色相；再用调色板常量与 `PAPER` 按 `fade_share`（初值 `0.28`，范围 `0.2–0.4`，同样 M1 截图标定）线性混合出压淡色。混合在图集绘制时一次算出，不新增任何调色板之外的字面量。混合函数是纯函数 `fadePaper(color, share)`，Vitest 测其结果落在“比原色更接近 `PAPER`、通道不越界”。
- **纸屑同色**：`fire()` 里击杀纸屑的 `colorOf` 改成同一个压淡色函数（`crowdPaper(kind)`），保证纸屑与倒下的怪同色。该函数放进 `looks.ts`，`stage.ts` 里的 `paper()` 删除（单一版本）。
- **保留与删除**：保留手剪毛边（`piece()` 的 `cut`）、折痕（一块半透明暗色折面）、一层薄阴影（`piece()` 的 `lift`）。**删除重型怪暗核**（旧美术计划 R1 要求“不画内部小记号”，重型怪靠五边形与更大的体型区分）。`HEAVY_KINDS` 随之无引用，一并删除，不留死代码。
- **闪白**：每个敌种每个朝向另画一帧同形的 `CARD` 纯色帧（无折痕）。`flash > 0` 时换这一帧，**不再用 alpha**。无需新增状态：`e.flash` 本来就由规则层递减。

**KTD3. 离散朝向与图集预算**（Governs R1, R2；Resolves Deferred 1）

- `FACINGS = 16`。朝向取自 `atan2(hero − enemy)` 的四舍五入下标（沿用 `horde/stage.ts` 的 `facing()`，抽成纯函数 `facingIndex(dx, dy, facings)` 放进 `src/render/batch/facing.ts`，两端共用）。
- **对称形少烘帧**：`plus` 与 `star` 是 4 重对称，只烘 `FACINGS / 4 = 4` 帧，下标取 `index % 4`。`hex`（6 重）与 `pent`（5 重）与 16 不整除，仍烘 16 帧。折痕以半平面方式画在局部坐标，不破坏对称性判断（折痕会打破严格对称，所以**对称帧复用只对不画折痕的闪白帧成立**；常态帧对 `plus/star` 也烘 16 帧）。**实现者按此取舍：常态 16 帧、闪白 `plus/star` 4 帧、其余 16 帧。**
- **单元格边长**（逻辑像素）= `ceil(2 × (最大顶点比 × 绘制半径 + lift + 毛边余量))`。9 种敌的估算见下表（`body_scale = 0.9`、`lift = 3`、余量 2）。

| 敌种 | 形状 | 碰撞半径 | 估算边长 |
|---|---|---|---|
| chaser | tri | 10 | ~38 |
| dart | dart | 8 | ~36 |
| ranged | diamond | 10 | ~42 |
| tank | pent | 14 | ~42 |
| splitter | plus | 10 | ~38 |
| shard | plus | 6 | ~28 |
| charger | arrow | 12 | ~42 |
| warden | hex | 14 | ~42 |
| bomber | star | 10 | ~38 |

- **预算**：常态 `16 × Σ边长²` + 闪白帧（`plus/star` 4 帧，其余 16 帧）≈ `32 × 14 800 ≈ 0.47M 逻辑像素²`（`plus/star` 的闪白少烘，实际略小）。乘以图集缩放平方：缩放 2.25（M1 MacBook 常见的 `fitted × DPR` 上沿）约 `2.4M`，小于 `2048² = 4.19M` 的 60%。另加敌弹 `16 × 44²≈0.03M`、掉落物（`xp` 1 + 金币 8 帧 + 3 张卡）约 `0.02M`，仍有余量。
- **缩放上限**：图集缩放 = `clamp(renderer.resolution, 1, atlas_max_scale)`，`atlas_max_scale` 初值 `2.5`（`data/render_looks.json`）。粒子按 `1 / 图集缩放` 缩回逻辑尺寸，所以逻辑大小与分辨率无关。高于上限的屏幕上略有放大模糊，这是已接受的取舍（RK4）。
- **排布规划抽成纯函数** `planAtlas(cells, scale, side) → { placements, fits }`（`src/render/batch/layout.ts`，`shelf` 排布，与旧 `atlas.ts` 同算法）。Vitest 对**真实 9 种敌 + 掉落 + 敌弹的件清单**断言 `fits === true`（`scale = atlas_max_scale`），并断言放不下时 `fits === false`。这样以后加件超预算会在单测里先红，而不是运行时才抛错。
- 分辨率变化（窗口缩放）**不重烘**，沿用启动时的图集。这是已接受的取舍（RK4）。

**KTD4. 粒子池：按需增长、顺序写入、只停放多出来的**（Governs R1, R3；Resolves Deferred 2）

- `sheet()` 增加 `ensure(n)`：不足时按 `max(n, 现有 × 1.5)` 追加粒子（只增不减），不在帧内逐个 `addParticle` 之外做别的重建。初始容量由数据算出：人群 = `max(各层 rage.targetCap) + max(各层 hordeWaves.count) + 分裂余量`，分裂余量放 `data/render_looks.json`（`crowd_headroom`，初值 `256`）；敌弹 = `max(各层 maxEnemyShots)`；掉落 = `PICKUP_TUNING` 的上限（实现时读 `src/content` 里掉落上限常量，没有则取 `loot` 合并后的上限并写进数据）。**初始容量由 `src/app` 或 `src/render` 从 content 常量算出，不在 `src/game` 里。**
- **顺序写入**：每帧把当前实体依次写进粒子 `0..n-1`，只把 `n..上一帧n` 这一段停放到 `-10000`，不遍历全部容量。人群因此是紧凑的，绘制顺序跟 `enemies` 数组顺序一致（与现状等价：现状也是按数组下标分配池位）。
- **只在变化时改纹理**：`if (p.texture !== tex) p.texture = tex`。
- `ParticleContainer` 的动态属性：人群与敌弹 `{ position, uvs }`；掉落同样（见 KTD5，不需要 `vertex`/`rotation`）。**不开 `rotation`**：朝向已烘进图集。
- `stats()` 新增 `batch: { crowd, loot, foeShots, overflow, leaks }`：当前各容器在用粒子数、`ensure` 触发增长的次数（`overflow`，压测里要求为 0）、以及“人群/敌弹/掉落层里残留的非粒子 `Sprite` 数”（`leaks`，要求为 0，AE1 的“无精灵泄漏”断言）。`GameHook.stats` 的类型加一个可选字段，不破坏现有 `numbers/trauma` 断言。

**KTD5. 掉落物与敌弹的合批组织**（Governs R1；Resolves Deferred 2）

- **同一张图集**，不拆图集层（总面积远低于预算，拆开只会多一个纹理源）。
- **掉落**：`xp`（蓝八边形 + 卡面小菱）1 帧；`gold` 8 帧旋转（x 向宽度 `0.35 + 0.65·|cos|` 烘成帧，替代每帧缩放）；`heal/magnet/bomb` 各 1 帧（卡面八边形 + 加号/箭头/星）。**漂浮保留**：`y = pickup.y + sin(t·hz + phase)·amp`，`phase` 取 `pickup.id`，`amp/hz` 来自 `data/render_looks.json`（初值就是现在的 `3` 与 `4`），`t` 取 `Stage.animate` 累积的时间；金币帧号 = `floor(t·spin_hz + phase) % 8`。**非金币的 ±6% 缩放脉动取消**（需要 `vertex` 动态属性，对一个次要效果不值；在汇报里写明为已接受的视觉简化）。
- **敌弹**：沿用主战场的红色 `diamond`（半径 12，无阴影）外观，烘 16 朝向帧；朝向取 `facingIndex(dx, dy, 16)`。不采用旧 `horde/atlas.ts` 的箭头形，避免敌弹外观与现状不一致。`fromCut` 的敌弹与普通敌弹现状同形，保持。
- 敌弹继续停在 `warnings` 层、人群之上、精英之下（它在 `actors` 之下）。

**KTD6. 共享真实管线：`createStage` 就是唯一入口，压测页在 `devtools` 里做外壳**（Governs R4；Resolves Deferred 2）

- **渲染入口不变且唯一**：`src/render/stage.ts` 的 `createStage(canvas)`（`show/fire/animate/render/configure/stats`）。游戏与压测页都调它，压测页**不复制**任何绘制逻辑。
- **共享的 Run 配置抽到 `app` 层**：新建 `src/app/run-config.ts`，导出 `buildRunConfig(seed): RunOptions-without-character`（把 `game-app.ts` 里的 `runConfig` 字面量原样搬过去），`src/app/index.ts` 导出它；`game-app.ts` 改为调用它。**纯搬移，行为零变化**，现有 E2E 与单测零修改通过是硬条件。
- **边界**：`devtools` 可以导入 `app`、`game`、`render`、`content`（BF16），所以压测页 `import { buildRunConfig } from '../../app'`、`createStage` 来自 `'../../render'`、`createRun/stepRun/...` 来自 `'../../game'`。**生产模块不得导入 `src/devtools`，无需任何放宽。**
- **压测页的每帧序列与游戏一致**：`stepRun`（固定步长）→ `stage.fire(run)` → `run.events.clear()`（与 `game-app.ts` 的 `step()` 事件处理一致，复核时对照 `step()` 逐行）→ `stage.animate(dt, run)` → `stage.show('play', run)` → `stage.render()`。分部计时 `step / fire / animate / show / render` 五段。
- **负载保持器**（压测页内的纯函数 `keepLoad(run, load)`，每个固定步前调用一次，只用 `src/game` 已导出的接口）：
  - 普通怪：把 `run.t` 设到该层 `targetCap` 达到点（见下），让 `stepSpawn` 自己补怪；开局先用 `placeEnemy` 在英雄周围环形铺到 `counts.normals`，使预热开始时就满载。
  - 精英：`spawnElite` 补到 `counts.elites`。
  - 敌弹：低于 `counts.foe_shots` 时向 `run.enemyShots` 追加（走与 `enqueueEnemyShot` 同样的结构；实现时优先用已导出的入队接口，没有导出则在压测页内直接 `push`，并用类型检查锁结构）。
  - 掉落：`spawnPickup` 补到 `counts.pickups`。
  - 预警：向 `run.boss.warnings` 的现有结构里补 `counts.warnings` 个地面圈（实现时对照 `src/render/warnings.ts` 的读取字段）。
  - 召唤：给英雄一套**压测构筑**（`data/devtools_stress.json` 的 `build`：卡牌 id 列表，经 `applyOffer` 走升级拿卡同一路径，含若干召唤卡与弹幕/范围/环绕卡），让伤害数字、纸屑、飞剑、召唤、受击闪白由真实规则自然产生。M2 再把 `load.hostile_summons` 打开，经 `enqueueSpawn({ kind: 'summon', owner: 'boss', … })` 走与 `cutexec.ts` 相同的路径补敌方召唤（受 `boss.tuning.caps` 约束，到期后保持器补回）。
  - **英雄不死**：每步在 `stepRun` 之后把 `run.player.hp` 恢复到 `maxHp`（只是测试外壳，规则层照常算受击）。
  - `run.t` 的设置需要“`targetCap` 达到时间”：在 `src/game/layers/spawner.ts` 新增纯函数 `timeAtTargetCap(layer)` 并从 `src/game/index.ts` 导出（仅加导出，复用 `rageMultipliers` 的同一公式，Vitest 断言在该时刻 `rageMultipliers(layer, t).targetCount === layer.rage.targetCap` 且此前一个步长上小于）。**这是整个 Area D 在 `src/game` 里唯一的新增，且只是只读辅助函数。**
- **页面状态**：沿用 `window.stressResult`、`window.game`（`scene: free|measuring|done`）、`manual=1`（只由 `step()` 推进）、`run=1`、`expect=`。`window.game.state` 返回 `{ steps, hero, kills, onField, gpu, batch }`，`onField` 里的键与旧页保持一致（`normals/elites/foeShots/xp/...`），使 `tests/integration/stress.spec.ts` 的断言只需小改。
- 新增查询参数 `?shake=0&numbers=0`：调用 `stage.configure(...)`，供 AE1 的开关断言。

**KTD7. 压测判定与证据：加“拒绝软件渲染”和分部耗时**（Governs R4, R5）

- `judge.ts` 的 `Seen` 增加 `software: readonly string[]`（`data/devtools_stress.json` 的 `pass.software_renderers`，初值 `["swiftshader","llvmpipe","software"]`）：显卡名命中任一词即 `invalid`（“用了软件渲染，结果不算数”）。**两个平台都生效**，因为 Mac 上 Chrome 回退到软件渲染时也会给出看似正常的帧率。`judge.test.ts` 补三条用例。
- 门槛数值**不动**（仍是 59 / 20ms 与 1% / 30ms 与 3 次 / 50ms）。`warmup` 与 `seconds` 不提供命令行覆盖，避免被缩短后仍当证据。
- 结果对象新增 `pipeline: 'main-stage'`（旧页没有此字段，用来在归档里一眼区分旧 `Horde` 结果与新结果）、`parts` 的键改为 `step/fire/animate/show/render`、`batch`（KTD4 的计数）。
- **性能预测量（M1 U1）**：在写任何渲染代码之前，先在 Node 里用 `createRun + placeEnemy ×2000 + stepRun` 测 `stepRun` 的单步耗时（一次性脚本，不进仓库，只把数字写进汇报）。若 p99 已超过 `1000/60 − 渲染预算`，触发 Stop condition（RK1）。

**KTD8. `tools/stress.mjs`：按平台选档案，探测与启动参数全部可注入**（Governs R5；Resolves Deferred 3）

- **档案表** `PROFILES`（只放在 `tools/stress.mjs`，不进 `data/`，因为它是命令行工具而非游戏数据）：

| 平台 | 显卡档 | 启动参数 | `expect` | 电源探测 |
|---|---|---|---|---|
| `win32` | `intel`（`--force_low_power_gpu`）、`nvidia`（`--force_high_performance_gpu`） | 同现状 | `intel` / `nvidia` | PowerShell（同现状） |
| `darwin` | `apple`（不带显卡参数） | 空 | 空（任意真实显卡）；M 系列实测名含 `apple`，实现时用实机名核对后写入 | `pmset -g batt` |
| 其他 | 不支持：直接报“只支持 Windows 与 macOS”，退出码 1，不启动浏览器 | — | — | — |

- **纯函数（Vitest 可测，不依赖本机平台）**：
  - `profileFor(platform) → { cards, power }`：返回上表，未知平台返回 `null`。
  - `parsePower(platform, output) → 'plugged' | 'battery' | 'unknown'`：`win32` 解析 `Online/Offline`；`darwin` 解析 `pmset -g batt` 输出里的 `'AC Power'` / `'Battery Power'`（台式 Mac 只有 `AC Power`）。空输出或无法识别为 `unknown`。
  - `parseArgs(argv) → { card, build, dryRun, label }`。
  - `evidenceName({ time, platform, card, label, ext })`。
- **CLI**（`npm run stress -- <参数>`）：
  - `--card=<名>|all`（默认 `all` = 当前平台全部显卡档；名字不在当前平台档案里则报错并列出可选项）。
  - `--no-build`：跳过 `npm run build:stress`，要求 `dist-stress/stress.html` 已存在（否则报错）。
  - `--dry-run`：只打印探测到的平台、架构、将测的显卡档、电源状态、证据目录，**不启动浏览器**。这是在没有对应硬件的机器上验证命令行逻辑的唯一手段。
  - `--label=<文本>`：写进证据文件名与结果（如 `m1`、`m2`），用来区分 M1 与 M2 两次验收。
- **证据命名**：`production/qa/evidence/horde-stress/<YYYYMMDD-HHMMSS>-<platform>-<card>[-<label>].json|png`。旧文件（`…-intel.json`）原样保留，不重命名。
- **报告新增字段**：`platform`、`arch`、`osRelease`、`chrome`（`browser.version()`）、`commit`（`git rev-parse --short HEAD`，失败写 `unknown`）、`label`、`pipeline`（从页面结果带出）。
- **macOS 全屏**：先沿用 CDP `Browser.setWindowBounds fullscreen` 并等待 `innerWidth === screen.width && innerHeight === screen.height`（原判据，超时 10s）；超时则改用 `--kiosk` 重新启动同一档并在报告里记 `fullscreen: 'kiosk'`。**这条回退需要在 Mac 实机上验证**，计划里没有 Mac 实机时不得声称已验证（见 *Verification Contract* 的“未验证项”要求）。Retina 下画布是 `fitted × DPR` 设备像素，`judge` 的画布尺寸校验已用 `devicePixelRatio`，无需改。
- **`stressRun` 的注入签名不变**，`tests/unit/tools/stress.test.ts` 现有 6 条用例零修改通过；新增用例覆盖 `darwin` 单档、`win32` 双档、未知平台拒绝、`parsePower` 各分支、`evidenceName`。

**KTD9. 压测验收的“权威环境”与可重复性**（Governs R5, R10）

- 验收环境：用户本机 Apple Silicon Mac，插电，系统省电模式关闭，关闭其他重负载应用，Chrome 硬件加速开启。命令自动记录电源与显卡；电池供电或软件渲染的结果一律 `不算数`。
- M1 与 M2 各跑一次 `npm run stress -- --label=m1|m2`，各留 `json + png`。两次必须同一台机器、同一 Chrome 版本（`chrome` 字段对账），否则 M2 的“零回退”无可比性，汇报里要写明。
- “零回退”的定义：M2 的结果仍满足全部门槛（`passed: true`），**并且** `fps`、`slowShare`、`longestMs`、`parts.show.average`、`parts.render.average` 相对 M1 的回退不超过 `data/devtools_stress.json` 里的 `regression.fps_drop`（初值 `1`）与 `regression.part_ms`（初值 `0.5`）；超出时即使 `passed` 也要在汇报里点名，由 Huangyu 判断。

**KTD10. 召唤视觉：预烘焙分层精灵 + 按状态变换，不每帧重建几何**（Governs R6, R7, R9；Resolves Deferred 4）

- 新建 `src/render/summons/`。每种召唤是一个 `FigureSpec`：若干**分层构件**（`PartSpec`），每层是一块用 `cut()` 的剪纸（手剪边 + 阴影），首次使用时经 `fx.bake` 烘成纹理，之后只是 `Sprite`。状态动画**只改精灵的 `position/rotation/scale/alpha/visible`**，永不重新生成几何。
- **池化键** `${kind}:${camp}`（`camp = ally | enemy`）。同键的实例共享烘焙纹理，每个实例有自己的一组精灵与一个小的动画状态（`prev cooldown` 等）。召唤数量有上限（`summons.max_total = 20`，敌方另有 `caps`），精灵总数是个位数百以内，不需要进粒子图集。
- **构件类型**：`shadow`（地面投影，**不随 `hopZ` 抬升**）、`body`、`detail`、`fx`（短时特效，如冲锋残影、火舌、霜环）。每个构件声明 `follow: 'facing' | 'upright' | 'fixed'`：随朝向转、保持竖直（如炮台底座）、固定不动。
- **体量、颜色、动画参数全部数据化**到 `data/summon_looks.json`（KTD14），代码里没有魔数。
- **数据覆盖由测试强制**：`summon_looks.json` 的 id 集合必须**恰好等于** `cards_summon.json` 里 `template: "summon"` 的 11 张卡；缺一张或多一张即失败。未知 `kind`（例如测试夹具）回退到一个中性的通用造型，不崩溃。

**KTD11. 11 种召唤的构件规格**（Governs R6, R7；Resolves Deferred 4）

所有构件颜色只用调色板。我方：主体 `SAGE`，细节 `INK`/`CARD`，点缀按种类取 `GOLD/ORANGE/BLUE`。朝向 `+x` 为前。`体量`为相对基准半径（`default_radius = 12`）的缩放。

| 召唤 | 轮廓与构件（自下而上） | 体量 | 状态反馈（只读 `SummonInstance`） |
|---|---|---|---|
| `w_drone` 无人机 | 小六边形机身 + 4 根斜臂 + 4 个小圆旋翼（旋翼是两帧半透明圆交替） | 0.9 | 移动：整体轻微上下浮动；旋翼持续旋转 |
| `w_turret` 炮台 | 八边形底座（`follow: upright`，不转）+ 方形炮塔 + 长炮管（转向 `facing`） | 1.1 | `speed = 0` → 固定姿态：无浮动、底座下加一圈固定“地钉”片；`cooldownLeft` 突增（刚开火）→ 炮管后坐 |
| `s_bull` 冲锋牛 | 宽椭圆身（多边形）+ 两只前伸的弯角（`arrow` 尖）+ 尾簇 | 1.4 | `phase === 'charge'` → 车身前倾拉长、身后 3 条渐隐残影条；冲锋前 `cooldownLeft / row.chargeInterval` 低于 `windup_share` → 下蹲并轻微抖动 |
| `s_duck` 战地鸭 | 圆身 + 橙黄三角喙 + 两片翅 | 0.8 | 摇摆步态：身体左右 ±偏转；`cooldownLeft` 突增（刚啄）→ 喙向前突刺 |
| `s_firefly` 分裂萤 | 小圆身 + 两片半透明翅（上下扇动）+ 金色发光尾点（脉动） | 0.7 | `splitDone === true`（子体）→ 缩到 `split_child_share` 倍（读 `data/constants.json` 的 `summons.split_child_share`，经 content 读取，不另写一份数）、只剩单翅、无尾光；本体与子体一眼可分 |
| `s_mistletoe` 灵植 | 6 瓣星形叶盘 + 茎 + 底部根盘 | 1.0 | `speed = 0` → 固定：无浮动、有根盘；`cooldownLeft` 突增（刚抽打）→ 叶瓣张开再收回 |
| `s_imp` 小鬼 | 三角身 + 两只尖角 + 细尾 + 头顶引信火花 | 0.8 | 引信火花持续闪动；`timeLeft / maxTime` 低于 `imp_alarm_share` → 车身 `RED`/`CARD` 交替闪烁，闪频随剩余时间升高（**不依赖规则层没有的“即将自爆”状态**，见 BF23） |
| `s_hopper` 跳跃兔 | 椭圆身 + 两只长耳 + 白色尾球 | 0.9 | `hopZ > 0` → 本体抬高 `hopZ`、拉长、耳朵后压；**地面投影留在原地**，随 `hopZ / hopHeight` 变小变淡（`hop_shadow_min`）；落地帧轻压扁 |
| `s_boar` 寒冰猪 | 圆胖身 + 吻部 + 两根象牙（`CARD`）+ 一圈 `BLUE`/`CARD` 冰晶片 | 1.2 | `speed = 0`（脉冲型）→ 固定：无浮动；冰晶环缓慢旋转；`cooldownLeft` 突增（刚喷）→ 冰晶环瞬时外扩 |
| `s_hero` 英灵 | 大菱形盾身 + 圆盔 + 前举长剑（`arrow`）+ 身后披风层 + `GOLD` 光环 | 1.9 | 大型体量；`cooldownLeft` 突增（刚挥）→ 长剑 ±挥摆 |
| `s_cerberus` 三首犬 | 大圆身 + **头数 = `row.headCount ?? 3`** 个头（沿圆周均分，随 `facing` 转，与引擎射击角度一致）+ 脊背锯齿 | 1.8 | `speed = 0` → 固定；`cooldownLeft` 突增（刚吐火）→ 各头前端 `ORANGE` 火舌短闪 |

- **“刚开火/刚挥击”的判定**：每个实例记住上一帧的 `cooldownLeft`，本帧大于上一帧即视为刚触发（一次性短动画，时长读 `states.kick_seconds`）。这是纯渲染侧的相邻帧比较，**不新增规则层状态**。
- **固定 vs 移动**：统一用 `(summon.speed ?? 0) > 0` 判定（BF22），不查卡牌 id、不查原型。
- **敌方变体（R8）**：仅 `w_drone`、`w_turret`、`s_duck`、`s_firefly`、`s_hero`、`s_cerberus` 六种（BF25）。复用**同一份构件轮廓**，换成敌方样式（KTD12）。敌方的 `row` 为 `{}`，所以所有读 `row` 的状态（`headCount`、`chargeInterval`）都有默认值；敌方 `archetype` 只作为炮台/射手/近战的辅助判断，不改变轮廓。

**KTD12. 敌方红纸样式**（Governs R8；Resolves Deferred 4）

- **统一规则**（数据 `camps.enemy`）：主体 `RED`、阴影层 `WINE`、整体叠 2 道斜向 `INK` 剪痕、外缘加一圈 `WINE` 锯齿边（一层比本体略大的锯齿多边形垫在下面）。**不使用 `SAGE`。**
- **我方**（`camps.ally`）：主体 `SAGE`，外缘 `CARD` 细边，无剪痕。
- **区分度的测试**：敌方每个构件颜色集合与我方不相交（除 `INK` 细节外），Vitest 断言。

**KTD13. 轮廓互不碰撞：用栅格化签名做硬拦截**（Governs R6；Resolves Deferred 4）

- `src/render/summons/silhouettes.ts` 暴露纯函数 `silhouetteMask(figure, size = 32) → Uint8Array`：把该造型所有 `body` 层多边形归一化到单位圆后栅格化成 `size×size` 掩码（点在多边形内判定，纯计算，不需要 canvas）。
- 测试：11 种两两 `IoU < silhouette_max_iou`（初值 `0.75`，由 M2 截图标定后写进数据），且每种都与旧的 8 种通用形状（`SUMMON_SHAPES`）各自的掩码 `IoU < 0.75`。这样“不再哈希撞车”（AE4）与未来新增造型的撞车都由单测拦住，而不只靠人眼。
- `summonShape()` 在 M2 完成后无引用，删除（连同 `tests/unit/render/summons.test.ts` 里对它的两条断言，替换为对新注册表的等价断言：同 kind 稳定、从不是主角/BOSS 形、至少 11 种互不相同）。

**KTD14. 数据文件与读取器**（Governs R9, R12）

- **`data/render_looks.json`（M1）**：`crowd`（`body_scale`、`fade_share`、`lift`、`crowd_headroom`、`atlas_max_scale`、`facings`）、`pickups`（`bob_amp`、`bob_hz`、`gold_spin_hz`、`gold_frames`）。读取器 `src/content/render-looks.ts`，缺键抛错，经 `src/content/index.ts` 导出；`render` 可导入 content（BF16）。
- **`data/summon_looks.json`（M2）**：`figures`（每张召唤卡 id → `{ scale }`）、`camps`（`ally`/`enemy` 的调色板**名字**，如 `"red"`，由读取器映射到 `src/core` 的常量，名字不在调色板内即抛错）、`states`（`kick_seconds`、`windup_share`、`imp_alarm_share`、`hop_shadow_min`、`charge_lean`、`bob_amp`、`bob_hz`、`silhouette_max_iou`）。读取器 `src/content/summon-looks.ts`。
- 键名全部 `snake_case`，每个键在读取器里有注释说明含义与单位（遵守 `.claude/rules/data-files.md`）；每个键都被代码引用（不留孤儿键）。
- 以上都在 `src/render` / `src/content`，**`src/game` 一行不加玩法字面量**，也不引入 PixiJS。

**KTD15. 召唤预览页：扩展 `fx.html`，不新增页面**（Governs R9；Resolves Deferred 4）

- `src/devtools/fx/main.ts` 增加 `?view=summons`：新文件 `src/devtools/fx/summons.ts` 导出 `runSummonPreview(stage)`，在纸面上排一张 **11 行 × 状态列** 的对照表：每行 = 一种召唤，列 = `我方静态`、`我方状态`（跳跃升空/冲锋/下蹲/子体/刚开火等，由合成的 `SummonInstance` 驱动）、`敌方静态`（仅 6 种有）。下方再放一排“压淡怪潮背景”（用 M1 的粒子层铺 ~300 只普通怪），用来目视校对对比度。
- `fx/main.ts` 现有脚本化场景整体包进 `runScene()`，默认行为不变；`?view=summons` 时只跑预览。
- 用 `vite dev`（`npm run dev`，打开 `/fx.html?view=summons`）与**有头**浏览器出图（BF29）。预览页不进任何生产构建、不进朋友版（与现有 `fx.html` 一样）。

**KTD16. `show()` 里召唤的接入点**（Governs R6, R7）

- `stage.ts` 的召唤循环改为：`const fig = summons.acquire(summon)`（按池化键取一个实例）→ `fig.update(summon, dt)`（只读 `summon` 与累积时间，写精灵变换）。`y - hopZ` 的抬升交给 figure 内部（投影不抬）。池未用完的 `visible = false`。
- 动画时间 `t` 与现状一致，只在 `animate(dt)` 且未冻结时前进（暂停/结算时保持）。

### Assumptions

- AS1. 压淡的 `fade_share`、体型 `body_scale` 的初值是**起点**，最终值由 M1 截图在压淡怪潮 + 精英 + 预警 + 主角的画面里标定（AE2）。标定范围写在 KTD2；超出范围需要停下呈报。
- AS2. 敌方剪牌召唤没有 `row`，所以我方独有的状态（`headCount`、`chargeInterval`）在敌方变体上用默认值。
- AS3. 小鬼的“自爆警示”只用 `timeLeft / maxTime` 与固定引信动画表达；若 Huangyu 希望“贴近敌人时才警示”，需要规则层暴露接触状态，属于改规则，不在本期。
- AS4. 非金币掉落物的缩放脉动取消（KTD5）。
- AS5. 图集不随窗口缩放重烘（KTD3）。
- AS6. 压测的“英雄不死”与“压测构筑”只是测试外壳，不代表真实对局的存活与构筑。

### High-Level Technical Design

```mermaid
flowchart TD
  subgraph content
    RL["render-looks.ts ← data/render_looks.json"]
    SL["summon-looks.ts ← data/summon_looks.json (M2)"]
  end
  subgraph game["game (read-only addition)"]
    RUN["createRun / stepRun"]
    TC["timeAtTargetCap (new pure helper)"]
  end
  subgraph render
    AT["batch/atlas + layout.ts (paint once)"]
    BP["batch/particles: crowd / loot / foeShots"]
    SM["summons/ figures (M2)"]
    ST["stage.ts createStage"]
  end
  subgraph app
    RC["run-config.ts buildRunConfig"]
    GA["game-app.ts"]
  end
  subgraph devtools
    SP["stress/page.ts harness + keepLoad"]
    PV["fx/summons.ts preview (M2)"]
  end
  RL --> AT --> BP --> ST
  SL --> SM --> ST
  RUN --> ST
  RC --> GA --> ST
  RC --> SP --> ST
  TC --> SP
  ST --> PV
  SP --> TOOL["tools/stress.mjs (mac / win profiles)"]
```

层方向不变：`game` 不引 `content` 的值；`render` 可引 `content/game/core`；生产模块不引 `devtools`。

---

## Implementation Units

### Unit Index

| ID | 里程碑 | 标题 | 主要文件 | 依赖 |
|---|---|---|---|---|
| U1 | M1 | 性能预测量与分支就绪 | （只读，无仓库改动） | — |
| U2 | M1 | 渲染数据、读取器与纯函数 | `data/render_looks.json`、`src/content/render-looks.ts`、`src/render/batch/{facing,layout,fade}.ts` | U1 |
| U3 | M1 | 粒子池增长与图集烘焙 | `src/render/horde/particles.ts`、`src/render/batch/atlas.ts` | U2 |
| U4 | M1 | 主战场切换到合批层 | `src/render/stage.ts`、`src/render/looks.ts`、`src/render/fx/stage.ts` | U3 |
| U5 | M1 | 共享 Run 配置与规则层只读辅助 | `src/app/run-config.ts`、`src/game/layers/spawner.ts` | — |
| U6 | M1 | 压测页改驱动真实主战场管线 | `src/devtools/stress/{page,judge}.ts`、`data/devtools_stress.json` | U4, U5 |
| U7 | M1 | `tools/stress.mjs` 双平台 | `tools/stress.mjs` | U6 |
| U8 | M1 | M1 回归、证据与压测验收 | `tests/integration/*`、`production/qa/evidence/` | U4, U6, U7 |
| U9 | M2 | 召唤数据、读取器与轮廓守卫 | `data/summon_looks.json`、`src/content/summon-looks.ts`、`src/render/summons/silhouettes.ts` | M1 |
| U10 | M2 | 召唤构件与烘焙 | `src/render/summons/{parts,figures,index}.ts` | U9 |
| U11 | M2 | 状态驱动与敌方变体接入 `show()` | `src/render/summons/figure.ts`、`src/render/stage.ts` | U10 |
| U12 | M2 | 召唤预览页 | `src/devtools/fx/{main,summons}.ts` | U11 |
| U13 | M2 | 召唤端到端回归与 M2 压测复跑 | `tests/integration/*`、压测证据 | U11, U12 |

### 通用约定

- **Owner：** M1 = 第三方开发 AI（`ce-work`），审查 = Claude Code 只读 `ce-code-review`；M2 = Claude Code，复核 = 另一独立只读会话。
- 测试先行；**每个缺陷类回归先看到失败**（`.claude/rules/test-standards.md`）。不得 `skip`/`only`。
- 新测试标题带 `Covers D-AEn.`（AE 编号用 `D-` 前缀，避免与 `full-pool.test.ts` 的 `Covers AE1.` 与 Area C 的 `C-AEn.` 混淆）。
- 跨模块只经 `src/<mod>/index.ts` 引入；公开 API 写文档注释。
- **不按卡牌 id 分支**（`if (card.id === …)`）。召唤造型注册表是 id → 数据的查表，且由覆盖测试锁定；状态判断一律读实例字段（`speed`、`phase`、`hopZ`、`splitDone`、`cooldownLeft`）。
- 颜色只取 `src/core` 调色板常量；压淡色由 `fadePaper` 混合得到。
- 不改 `ACTOR_ORDER`、`LAYER_ORDER`、`stepRun` 五阶段顺序。
- 每个涉及画面的单元在 `production/qa/evidence/` 留 `d-m{n}-*.png`（1600×900 或实机分辨率，文件名注明）。
- 凡依赖 canvas 绘制的部分只能由 Playwright 验证（BF31）；纯计算必须拆成纯函数在 Vitest 测。

### M1

#### U1. 性能预测量与分支就绪

- **Goal:** 在写渲染代码前确认 `stepRun` 在 2000 怪下的单步成本，避免做完合批才发现瓶颈在规则层。**Covers:** R4（风险前置）。**Dependencies:** 无。
- **Work:** 一次性脚本（不进仓库）：`createRun(buildRunConfig 等价参数)`、`placeEnemy ×2000`、跑 600 步 `stepRun`，输出单步耗时的平均与 p99。把数字写进汇报。
- **Decision rule:** 若 p99 已超过 `1000/60 − 5`（毫秒，留 5ms 给渲染），**触发 Stop condition**，把热点函数与可行优化（不改规则结果）呈报，等 Huangyu 决定。否则继续。
- **Verification:** 数字入汇报；无仓库改动。

#### U2. 渲染数据、读取器与纯函数

- **Goal:** 把压淡、体型、预算、掉落动画参数数据化，并把可单测的纯计算先落地。**Covers:** R2, R12。**Dependencies:** U1。
- **Files:** create `data/render_looks.json`、`src/content/render-looks.ts`、`src/render/batch/facing.ts`、`src/render/batch/layout.ts`、`src/render/batch/fade.ts`、`tests/unit/content/render-looks.test.ts`、`tests/unit/render/batch-layout.test.ts`、`tests/unit/render/batch-facing.test.ts`、`tests/unit/render/batch-fade.test.ts`；modify `src/content/index.ts`。
- **Contract:** `RENDER_LOOKS`（类型化）与 `readRenderLooks(raw)`，缺键/类型错抛错；`facingIndex(dx, dy, facings)`；`planAtlas(cells, scale, side)`；`fadePaper(color, share)`。
- **Reuse:** `src/render/horde/paper.ts` 的 `ring/place`；`horde/stage.ts` 的 `facing()` 逻辑（抽成纯函数，旧页继续用自己的，不改）。
- **Tests:**
  - 读取器：缺键、负数、`body_scale ∉ (0, 1.5]`、`fade_share ∉ [0, 0.6]` 抛错；每个键都被代码引用（用一个读取所有键的断言防孤儿）。
  - `facingIndex`：四个轴向、对角线、`dx=dy=0`、负角回绕，结果总在 `[0, facings)`。
  - `planAtlas`：真实 9 敌（形状边长按 KTD3 公式由 `EnemyDef.radius` 计算）+ 掉落 + 敌弹的件清单在 `atlas_max_scale` 下 `fits === true`；故意放大一倍则 `fits === false`；不同缩放下摆放不重叠。
  - `fadePaper`：对 `RED/ORANGE/WINE` 结果更接近 `PAPER`、通道在 `[0,255]`、`share=0` 返回原色。
- **Verification:** `npm run typecheck && npx vitest run tests/unit/content tests/unit/render`。

#### U3. 粒子池增长与图集烘焙

- **Goal:** 能增长的粒子池与一张含 9 敌、掉落、敌弹的图集。**Covers:** R1, R2, R9（预烘焙原则）。**Dependencies:** U2。
- **Files:** modify `src/render/horde/particles.ts`（增加 `ensure(n)` 与“已用游标”停放，保持现有 `sheet()` 调用兼容）；create `src/render/batch/atlas.ts`（`paintBatchAtlas(scale, looks, enemyDefs) → BatchAtlas`）、`src/render/batch/containers.ts`（`makeBatch(atlas, caps, layers, pickupSlot) → { crowd, loot, foeShots, stats }`）、`tests/unit/render/batch-containers.test.ts`。
- **Design:** KTD2、KTD3、KTD4、KTD5。图集绘制用 `horde/paper.ts` 的 `piece()`（手剪毛边 + 薄阴影）+ 折痕半平面 + 闪白帧。`makeBatch` 接受**注入的纹理**（测试里用 `Texture.EMPTY`），不依赖 DOM，所以容器与层位逻辑可在 Node 测。
- **Tests（Node，注入空纹理）:**
  - `ensure` 增长后粒子数 ≥ 请求、只增不减、旧粒子引用不变。
  - 写入 `n` 个后 `n..上一帧n` 被停放，其余不被改。
  - 人群容器挂在 `layers.crowd` 下、掉落容器取代指定槽位、敌弹容器在 `layers.warnings` 里位于 `hazards`/`pulls` 之后；三者之外这些层里**没有任何 `Sprite` 子节点**（`leaks === 0`）。
  - 人群/敌弹容器动态属性不含 `rotation`/`color`/`vertex`。
- **Verification:** `npm run typecheck && npx vitest run tests/unit/render`。（图集画面本身在 U4/U8 用 Playwright 截图验证。）

#### U4. 主战场切换到合批层

- **Goal:** `createStage` 用合批层替代逐实体精灵/容器，同时落实压淡与闪白。**Covers:** R1, R2, R3；F1；AE1, AE2。**Dependencies:** U3。
- **Files:** modify `src/render/stage.ts`、`src/render/looks.ts`（新增 `crowdPaper(kind)`，删除 `HEAVY_KINDS`）、`src/render/fx/stage.ts`（暴露 `resolution()`）、`src/render/fx/index.ts`、`src/hook.ts`（`stats` 可选类型扩展）、`tests/unit/render/layers.test.ts`（仅适配）；删除 `stage.ts` 里的 `Piece`/`pools`/`looks`/`used`/`shotPool`/`shotTexture`/`paper()`/`look()`/`piece()` 与掉落 `pickupPools`。
- **Design:** KTD1–KTD5。`show()` 里：人群循环写 `crowd` 粒子（跳过 BOSS/精英/附着体，规则同现状）；`flash > 0` → 闪白帧；`facingIndex(hero − enemy)`；掉落写 `loot`（漂浮 + 金币帧）；敌弹写 `foeShots`。`animate(dt)` 累积 `t`。`stats()` 增加 `batch`。`fire()` 的 `colorOf` 改 `crowdPaper`。召唤、精英、BOSS、预警、飞剑、数字不动。
- **Regression guards（硬拦截）:**
  - 现有 `layers.test.ts`、`summons.test.ts` 的层序与 `ACTOR_ORDER` 断言**零修改通过**。
  - `rg -n "new Sprite" src/render/stage.ts` 无命中（人群/敌弹不再有独立精灵）。
  - 开关：`configure({ screenShake:false, damageNumbers:false })` 后 `stats()` 的 `numbers/trauma` 仍为 0（Area C 的 C-AE2 照常通过）。
- **Tests:**
  - 纯函数部分（`crowdPaper` 与 `kind → 颜色` 一一对应且保持原色相、`facingIndex` 接入）在 Vitest。
  - E2E（`tests/integration/batching.spec.ts`，新建）见 *Verification Contract* 的 D-AE1/D-AE2。
- **Verification:** 全套门禁（见 *Verification Contract*）。

#### U5. 共享 Run 配置与规则层只读辅助

- **Goal:** 让压测页能用与游戏同一份配置创建 `Run`，并能把 `run.t` 放到 `targetCap` 达到点。**Covers:** R4。**Dependencies:** 无。
- **Files:** create `src/app/run-config.ts`、`tests/unit/app/run-config.test.ts`；modify `src/app/index.ts`、`src/app/game-app.ts`（改调用，纯搬移）、`src/game/layers/spawner.ts`（新增 `timeAtTargetCap`）、`src/game/index.ts`（导出）、`tests/unit/game/spawner.test.ts`（若不存在则新建）。
- **Contract:** `buildRunConfig(seed)`；`timeAtTargetCap(layer) → number`。
- **Tests（先写，先看失败）:**
  - `buildRunConfig` 与 `game-app` 改动前的字面量逐键相等（用 git 旧版本的键集合做快照断言：键名集合一致、`layers/enemies/cards` 引用相等）。
  - `timeAtTargetCap`：对三层数据，在该时刻 `rageMultipliers(layer, t).targetCount === layer.rage.targetCap`，且 `t − 步长` 时小于；`timeAtTargetCap` 不依赖层号常量。
  - 现有全部单测与 E2E 零修改通过（纯搬移的证明）。
- **Verification:** `npm run typecheck && npm run test:unit`。

#### U6. 压测页改驱动真实主战场管线

- **Goal:** `stress.html` 压的是 `Run + createStage`，满载 2000 怪与全部配套负载，并拒绝软件渲染。**Covers:** R4, R5；F2；AE3。**Dependencies:** U4, U5。
- **Files:** modify `src/devtools/stress/page.ts`（重写为 KTD6 的外壳）、`src/devtools/stress/judge.ts`（`software` 检查）、`data/devtools_stress.json`（新增 `build`、`load`、`pass.software_renderers`、`regression`；保留 `measure/pass/frame/route` 原值）、`tests/unit/devtools/judge.test.ts`、`tests/integration/stress.spec.ts`（适配）；create `src/devtools/stress/load.ts`（`keepLoad`）、`tests/unit/devtools/load.test.ts`。
- **Design:** KTD6、KTD7。`keepLoad` 放独立文件使其可在 Node 单测：给它一个真实 `Run`（`createRun(buildRunConfig)`）与目标数量，断言若干步后各类实体数量达到并保持目标。旧 `Horde` 与 `createHordeStage` **不再被压测页引用**（不删除，见 Scope Boundaries）。
- **Tests:**
  - `judge`：显卡名含 `SwiftShader` 时 `valid === false` 且 `passed === false`；含 `Apple` 时不受影响；`software` 为空数组时不检查。
  - `keepLoad`（走真实 `stepRun`）：`normals` 数量在 120 步后 ≥ 目标的 99% 并保持；`elites/foeShots/pickups/warnings` 达到目标；英雄 `hp` 始终等于 `maxHp`；`Run` 没有被保持器破坏（`stepRun` 不抛错、事件不溢出）。
  - 结果对象含 `pipeline === 'main-stage'`、`parts` 五段键、`batch`。
- **E2E（改造 `stress.spec.ts`）:** `manual=1` 下推进 300 步后 `onField.normals` 约 2000（允许 ±1%）、`elites/foeShots/xp/scraps/numbers` 均 > 0、`batch.leaks === 0`、`batch.overflow === 0`、无 `pageerror`；方向键行为与测量中固定路线的原断言保留。
- **Verification:** `npm run typecheck && npx vitest run tests/unit/devtools && npm run build:stress && npx playwright test tests/integration/stress.spec.ts`。

#### U7. `tools/stress.mjs` 双平台

- **Goal:** Mac 上不再因 Windows 专属检测报错，Windows 行为保持。**Covers:** R5；F2；AE3。**Dependencies:** U6。
- **Files:** modify `tools/stress.mjs`、`tests/unit/tools/stress.test.ts`。
- **Design:** KTD8。把 `CARDS` 换成 `PROFILES`，抽出 `profileFor / parsePower / parseArgs / evidenceName` 为导出的纯函数；`powerSource` 与 `measureInChrome` 接收 `profile`；`--dry-run` 不启动浏览器；macOS 全屏超时回退 `--kiosk`；报告新增字段。
- **Tests:** 现有 6 条零修改通过；新增：`profileFor('darwin')` 单档 `apple` 且无启动参数；`profileFor('win32')` 双档与旧参数一致；`profileFor('linux') === null`；`parsePower` 的 `win32`（`Online/Offline/空`）与 `darwin`（`AC Power/Battery Power/无法识别`）；`parseArgs` 的默认值、`--card=apple`（在 `win32` 上报错并列可选项）、`--no-build`、`--dry-run`、`--label`；`evidenceName` 含平台与标签且旧格式不被改变；`--dry-run` 路径用注入的假 `measure` 断言**一次也没调用**。
- **Verification:** `npx vitest run tests/unit/tools/stress.test.ts && node tools/stress.mjs --dry-run`（在本机 Mac 上应打印 `darwin / arm64 / apple`，不报错）。

#### U8. M1 回归、证据与压测验收

- **Goal:** AE1–AE3 端到端全绿、截图齐备、Mac 压测达标并留档。**Covers:** R1–R5, R10；AE1–AE3。**Dependencies:** U4, U6, U7。
- **Files:** create `tests/integration/batching.spec.ts`；modify `tests/integration/readability.spec.ts`（仅在需要时适配）；`production/qa/evidence/` 新增截图与压测报告。
- **Verification:** 见 *Verification Contract* 的 M1 门禁与证据清单。**标定动作：** 在压淡怪潮 + 精英 + 预警 + 主角的同一画面里，按 KTD2 的范围调 `body_scale` 与 `fade_share`，定稿后写入 `data/render_looks.json` 并留前后对比截图。

### M2

#### U9. 召唤数据、读取器与轮廓守卫

- **Goal:** 数据先行，并用测试把“11 种互不碰撞”“颜色在调色板内”“覆盖恰好 11 种”写成硬拦截。**Covers:** R6, R8, R12；AE4。**Dependencies:** M1。
- **Files:** create `data/summon_looks.json`、`src/content/summon-looks.ts`、`src/render/summons/silhouettes.ts`、`tests/unit/content/summon-looks.test.ts`、`tests/unit/render/summon-silhouettes.test.ts`；modify `src/content/index.ts`。
- **Tests（先写，先看失败）:**
  - 读取器缺键/未知调色板名抛错；`figures` 的 id 集合 = `cards_summon.json` 中 `template: "summon"` 的卡 id 集合（缺/多都失败）。
  - 有敌方变体的集合恰为 `boss.prototype === 'summon'` 的卡（目前 6 张，BF25）。
  - 每个构件颜色 ∈ 11 色集合；敌方构件颜色集合与我方不相交（除 `INK`）。
  - 11 种两两 `IoU < silhouette_max_iou`；与旧 8 种通用形各自 `IoU < 0.75`。
- **Verification:** `npm run typecheck && npx vitest run tests/unit/content tests/unit/render`。

#### U10. 召唤构件与烘焙

- **Goal:** 11 种我方造型与 6 种敌方变体的分层构件与烘焙。**Covers:** R6, R8, R9。**Dependencies:** U9。
- **Files:** create `src/render/summons/parts.ts`（构件工具：`paperPart/ellipse/limb/zigzag` 等，复用 `cut()` 与 `outline/regular/star`）、`src/render/summons/figures.ts`（11 个 `FigureSpec`，按 KTD11 表）、`src/render/summons/index.ts`、`tests/unit/render/summon-figures.test.ts`。
- **Tests:** 每个 `FigureSpec` 的层数 ≥ 3（“多层”）；`body` 层多边形在单位圆内；敌方变体存在于且仅存在于那 6 种；构件 `follow` 取值合法；烘焙函数对同一键只调用一次（注入假 `bake` 计数）。
- **Verification:** `npm run typecheck && npx vitest run tests/unit/render`。

#### U11. 状态驱动与敌方变体接入 `show()`

- **Goal:** 让造型随实例状态变化，并替换 `show()` 里的通用召唤。**Covers:** R7, R8, R9；F3；AE5, AE6。**Dependencies:** U10。
- **Files:** create `src/render/summons/figure.ts`（实例：`acquire/update`，相邻帧 `cooldownLeft` 比较、投影分离）、`tests/unit/render/summon-states.test.ts`；modify `src/render/stage.ts`（召唤循环改为 KTD16）、`src/render/looks.ts`（删除 `summonShape` 与 `SUMMON_SHAPES`/`summonHash`）、`tests/unit/render/summons.test.ts`（替换断言，见 KTD13）、`src/render/fx/things.ts`（`makeSummon` 若无其他引用则删除）。
- **Design:** KTD10、KTD11、KTD12、KTD16。状态计算做成**纯函数** `figurePose(summon, prev, t, looks) → Pose`（偏移、缩放、旋转、各构件可见性与透明度、投影缩放），Vitest 直接断言；精灵只负责套用 `Pose`。
- **Tests（纯函数 `figurePose`，用合成 `SummonInstance`）:**
  - 兔：`hopZ = 0` 时投影缩放 = 1 且身体不抬；`hopZ = hopHeight` 时本体抬高 `hopZ`、投影缩放 = `hop_shadow_min`、投影位置不变。
  - 牛：`phase = 'charge'` 时前倾缩放；`cooldownLeft / chargeInterval` 低于 `windup_share` 时下蹲；两者之外为常态。
  - 萤：`splitDone = true` 时缩放 = `split_child_share` 倍、尾光构件隐藏。
  - 小鬼：`timeLeft / maxTime` 高于阈值时无闪烁；低于时闪烁相位随 `t` 变化且频率随剩余时间升高。
  - 三首犬：`row.headCount = 4` 与缺省（敌方 `row = {}`）分别画 4 与 3 个头。
  - 炮台/灵植/寒冰猪/三首犬：`speed = 0` → 无浮动；`speed > 0` 的有浮动。
  - 刚开火：`cooldownLeft` 本帧 > 上一帧触发一次踢动画，持续 `kick_seconds` 后恢复。
  - 暂停（`animate` 冻结）时 `t` 不前进，姿态保持。
  - 敌方变体：同一 `kind` 的 `camp: 'enemy'` 与 `ally` 构件轮廓相同、颜色集合不同。
  - 层序：`ACTOR_ORDER` 断言零修改通过（召唤仍在 `summonLayer`，高于掉落、低于精英与英雄）。
- **Verification:** 全套门禁。

#### U12. 召唤预览页

- **Goal:** 集中检视 11 种（含 6 种敌方变体与关键状态）。**Covers:** R9；AE4。**Dependencies:** U11。
- **Files:** modify `src/devtools/fx/main.ts`（现有场景包进 `runScene()`，加 `?view=summons` 分支）；create `src/devtools/fx/summons.ts`。
- **Design:** KTD15。预览页复用生产的 `src/render/summons`，只合成 `SummonInstance`；背景用 M1 的合批层铺怪潮。
- **Verification:** `npm run typecheck && npm run build`（确认预览页不影响生产构建）；`npm run dev` 后用**有头** Chrome 打开 `/fx.html?view=summons` 与不带参数的 `/fx.html`（原场景不回归）。留证截图见 *Verification Contract*。

#### U13. 召唤端到端回归与 M2 压测复跑

- **Goal:** AE4–AE6 端到端全绿；M2 在同一台 Mac 复跑压测并对账 M1。**Covers:** R6–R10；AE4–AE6。**Dependencies:** U11, U12。
- **Files:** create `tests/integration/summons-look.spec.ts`；modify `data/devtools_stress.json`（打开 `load.hostile_summons`，仅 M2）；压测证据。
- **Verification:** 见 *Verification Contract* 的 M2 门禁。M2 压测需**同时**有友方召唤与敌方召唤在场（KTD6 的 `hostile_summons`），否则“零回退”不覆盖新增开销。

---

## Verification Contract

### 每个里程碑的门禁（M1、M2 各跑一遍，全部为阻断）

| 顺序 | 命令 | 通过标准 |
|---|---|---|
| 1 | `npm run typecheck` | 两份 tsconfig 零错误 |
| 2 | `npm run test:unit` | 全绿、无 skip |
| 3 | `npx vitest run tests/unit/architecture/boundaries.test.ts` | `tools/boundaries.mjs` 层边界零违规（无生产模块导入 `src/devtools`；`src/game` 无 PixiJS） |
| 4 | `npx vitest run tests/unit/tools` | 无硬编码常量、无跳过、文档结构全绿（含 `stress.test.ts`） |
| 5 | `npm run build:single` | 产出 `dist-single/index.html` |
| 6 | `npm run build:stress` | 产出 `dist-stress/stress.html` |
| 7 | `npm run test:e2e` | Playwright 全绿（含新旧用例） |
| 8 | `node tools/stress.mjs --dry-run` | 在 Mac 上打印 `darwin / arm64 / apple`，不报错，不启动浏览器 |
| 9 | `npm run stress -- --label=m1`（M2 为 `--label=m2`） | 见下“压测验收”；**在用户本机 Mac 上由 Huangyu 或在其授权下运行**，约 70 秒，期间保持插电并不要操作电脑 |

`tools/boundaries.mjs` 没有命令行入口，必须经第 3 行执行。

### 端到端断言矩阵

入口：`dist-single/index.html?manual=1&seed=7&scene=play`（游戏）或 `dist-stress/stress.html?manual=1`（压测页，同一个 `createStage`）。用 `window.game` 的 `press/hold/step` 驱动，断言真实状态或 DOM，不只断言中间结构。Playwright 默认走 SwiftShader（BF28），**这些用例只验证正确性，不验证帧率**。

| AE | 里程碑 | 步骤 | 必须断言 |
|---|---|---|---|
| D-AE1 | M1 | 压测页 `manual=1` 推进到满载；再以 `?shake=0&numbers=0` 重开；游戏页走 Area C 的设置开关用例 | `batch.leaks === 0`、`batch.overflow === 0`；人群/敌弹/掉落都由粒子容器绘制；`stats().numbers` 与 `trauma` 在开关关闭时为 0、开启后非零；`ACTOR_ORDER` 与层序的单测仍绿；精英/BOSS/传送门/主角仍在人群之上（截图佐证） |
| D-AE2 | M1 | 满载画面中命中一批普通怪 | 受击帧为白色帧而非半透明：`flash > 0` 的怪使用闪白纹理（经 `stats().batch` 暴露闪白帧计数 > 0，常态怪为 0 之外）；截图显示常态压淡、受击锐利白；精英、预警、主角对比度保持 |
| D-AE3 | M1 | Mac 实机 `npm run stress -- --label=m1` | 退出码 0；JSON 含 `platform: 'darwin'`、`pipeline: 'main-stage'`、`gpu` 非软件渲染；`passed: true`，`fps ≥ 59`、`slowShare ≤ 0.01`、`hitches ≤ 3`、`longestMs ≤ 50`；同目录有 `.png` |
| D-AE4 | M2 | 预览页 `?view=summons` | 11 行齐全；`silhouetteMask` 两两 IoU 单测已绿；人工截图确认无撞车、无色板越界 |
| D-AE5 | M2 | 合成实例分别置于 兔升空 / 牛冲锋 / 牛下蹲 / 萤子体 / 小鬼低剩余 / 英灵与三首犬 | `figurePose` 单测全绿；截图中兔投影与本体分离、牛前倾、子体明显更小、小鬼闪烁、英灵与三首犬体量显著大于小型召唤 |
| D-AE6 | M2 | 游戏内由 BOSS/精英剪牌生成敌方召唤（真实流程，必要时用 `manual=1` 现有入口）；`npm run stress -- --label=m2` | 敌方召唤用红纸 + 剪痕且与我方同种并排可辨；M2 压测 `passed: true`，且对 M1 的回退在 `regression` 阈值内（KTD9） |

若某个节点在合理步数内走不到，必须由单元测试走真实 `stepRun` 覆盖，并在汇报中注明哪些节点**没有**经浏览器端到端验证。

### 压测验收（M1 与 M2 各一次）

- 通过标准沿用既定门槛：预热 5 秒、采样 60 秒、`fps ≥ 59`、慢帧（>20ms）占比 ≤ 1%、卡顿（>30ms）≤ 3 次、最长帧 ≤ 50ms。
- 结果必须是有效的：非软件渲染、画布铺满全屏、插电。`不算数` 的结果不能当证据。
- 证据：`production/qa/evidence/horde-stress/<stamp>-darwin-apple-m1.json|png` 与 `…-m2.json|png`。
- **如果当前开发环境没有 Mac 实机**，这一行必须在汇报里写“未验证：需要在 Mac 上跑 `npm run stress -- --label=<m1|m2>`”，不得声称已验证。

### 守卫必须保持

`tests/unit/architecture/boundaries.test.ts`、`tests/unit/tools/no-hardcoded-constants.test.ts`、`no-skipped-tests.test.ts`（`DEBT` 保持空）、`docs-structure.test.ts`、`tests/unit/game/full-pool.test.ts`、`tests/unit/render/layers.test.ts`、`tests/unit/render/summons.test.ts`（M2 按 KTD13 替换断言，不放宽）。

### 必留截图（`production/qa/evidence/`）

- **M1：** `d-m1-crowd-faded.png`（压淡怪潮 + 精英 + 预警 + 主角）、`d-m1-hit-flash.png`（受击白帧特写）、`d-m1-before-after.png`（标定前后对比）、`d-m1-loot-and-shots.png`（掉落与敌弹合批后）、`d-m1-stress-full.png`（压测满载实拍，由命令自动生成并复制/引用）。
- **M2：** `d-m2-summon-gallery.png`（预览页 11 行）、`d-m2-summon-states.png`（状态列）、`d-m2-enemy-variants.png`（6 种敌方对照）、`d-m2-in-horde.png`（压淡怪潮里的混战）、`d-m2-stress-full.png`。
- 召唤与文字相关截图用**有头** Chrome 拍（BF29）。

### 回归检查

- `git diff main -- data/card_roster.json` 为空；`git diff main -- data/constants.json` 为空（只读引用 `split_child_share`）。
- `rg -n "card\.id ===|cardId === '" src` 无新增命中。
- M1 后：`rg -n "new Sprite" src/render/stage.ts` 无命中；`rg -n "HEAVY_KINDS" src tests` 无命中；`rg -n "alpha = e.flash" src` 无命中；`rg -n "from '.*devtools" src --glob '!src/devtools/**'` 无命中。
- M2 后：`rg -n "summonShape|SUMMON_SHAPES|summonHash" src tests` 无命中。
- `git diff main -- src/game` 在 Area D 全部完成后**只有** `spawner.ts` 的 `timeAtTargetCap` 与 `index.ts` 的一行导出。
- 新增代码中无调色板以外的颜色字面量（`fadePaper` 的结果除外，它由常量计算）。
- `git status` 在 M1/M2 汇报时不含 `docs/brainstorms/*` 的改动。

---

## Definition of Done

### 全局

- R1–R12 均有对应实现与断言；AE1–AE6 矩阵全绿；M1、M2 各自门禁全绿（第 9 行在无 Mac 时按“未验证”处理并如实汇报）。
- 每个里程碑的独立只读审查 0 个 P0/P1 后才合入并开始下一段（M1 由 Claude Code 审，M2 由另一独立只读会话审）。
- 每个审查缺陷固化为真实结算回归测试（`stepRun`/`figurePose` 级，不只测中间结构）。
- 无死代码、无调试输出；`fx.html` 原场景与预览页都能运行。
- 汇报写明：实跑的命令与结果、未验证项、AS1–AS6 的取舍、旧 `Horde` 管线“已无生产引用”的清单、`body_scale/fade_share/silhouette_max_iou` 的最终定稿值。

### 按单元

| 单元 | 完成判据 |
|---|---|
| U1 | 数字入汇报；p99 未超预算，或已按 Stop condition 呈报 |
| U2 | 读取器缺键即失败；`planAtlas` 对真实件清单 `fits`；纯函数测试绿 |
| U3 | 粒子池增长/停放/层位测试绿；层里无 `Sprite` |
| U4 | D-AE1/D-AE2 绿；层序与开关测试零修改通过；`new Sprite` 已从 `stage.ts` 消失 |
| U5 | 纯搬移零回归；`timeAtTargetCap` 与 `rageMultipliers` 对账 |
| U6 | 压测页驱动 `Run + createStage`；`keepLoad` 达到并保持目标；软件渲染被判无效 |
| U7 | Mac `--dry-run` 不报错；Windows 档与旧参数一致；`stress.test.ts` 新旧用例全绿 |
| U8 | D-AE3 绿或明确标“未验证”；M1 截图齐；`body_scale/fade_share` 已标定 |
| U9 | 11/6 覆盖、调色板、轮廓互斥三类测试绿 |
| U10 | 11 造型 + 6 变体的构件与烘焙测试绿 |
| U11 | `figurePose` 全部状态用例绿；`show()` 已替换通用召唤；`summonShape` 已删除 |
| U12 | 预览页可开、原场景不回归、生产构建不含预览页 |
| U13 | D-AE4–D-AE6 绿；M2 压测对账 M1 在阈值内（或点名回退项） |

---

## Risks & Dependencies

| ID | 风险 | 应对 |
|---|---|---|
| RK1 | 2000 怪下规则层 `stepRun` 本身已吃掉帧预算，合批做完也过不了 | U1 先测；超预算触发 Stop condition；压测分部耗时（`step/fire/animate/show/render`）在失败时直接指出瓶颈在哪一段 |
| RK2 | 压测页的负载保持器与真实对局不一致，压测通过但玩家实机仍卡 | 保持器只用真实 `Run`、真实 `stepRun`、真实 `createStage`；英雄不死与压测构筑是唯一的外壳差异（AS6），汇报里写明；M2 打开敌方召唤负载 |
| RK3 | Playwright 默认走 SwiftShader，误把软件渲染帧率当结论 | `judge` 拒绝软件渲染；E2E 只断言正确性 |
| RK4 | 图集不随窗口缩放重烘、缩放上限下高分屏略糊 | 已接受（AS5）；`atlas_max_scale` 在 `data/` 可调；`planAtlas` 单测保证预算内 |
| RK5 | Mac 全屏判定（CDP `fullscreen`）可能不稳 | 超时回退 `--kiosk`；报告记录 `fullscreen` 方式；无 Mac 时不声称已验证 |
| RK6 | 压淡/体型初值不理想，影响 AE2 | 初值只是起点；M1 截图标定，范围受限，超范围停下呈报 |
| RK7 | 非金币掉落物取消缩放脉动被视为回退 | 汇报里明确为已接受取舍；需要时再为掉落容器单开 `vertex` 动态属性 |
| RK8 | 粒子顺序写入改变同位置怪的上下覆盖顺序 | 与现状等价（现状也按数组下标分配）；截图核对 |
| RK9 | 11 种造型在 32×32 掩码下仍互相像，或人眼上仍混淆 | `silhouette_max_iou` 单测 + 人工截图双重验收；阈值由 M2 标定 |
| RK10 | 小鬼“自爆警示”只能靠剩余时间闪烁，无法表达“贴近敌人” | AS3：需要规则层暴露状态才能做，已划出范围，汇报里提示 |
| RK11 | 旧 `Horde` 管线成为无人使用的代码 | 不在本期删除；M1 汇报列清单，由 Huangyu 决定是否另立项退役 |
| RK12 | M2 由 Claude Code 实现又不得自审 | 复核由另一个独立只读会话执行；不使用实现会话的结论做预填 |

**Dependencies:** `main` 为 `9460ba3` 或其后继，且含 `origin` 与本计划；无新增 npm 依赖；`pixi.js 8.22.0` 的 `ParticleContainer` 仍标为实验性接口（旧压测页已在同版本上使用）。
