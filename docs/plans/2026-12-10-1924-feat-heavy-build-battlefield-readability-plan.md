---
title: Heavy-Build Battlefield Readability and Effect Budget - Plan
type: feat
date: 2026-12-10
topic: heavy-build-battlefield-readability
origin: docs/brainstorms/2026-12-10-heavy-build-battlefield-readability-requirements.md
artifact_contract: ce-unified-plan/v1
artifact_readiness: implementation-ready
product_contract_source: ce-brainstorm
execution: code
---

# Heavy-Build Battlefield Readability and Effect Budget - Plan

## Goal Capsule

- **Objective:** 后期满屏混战里，玩家始终能一眼找到主角，分清自己的攻击和敌方危险；带技能构筑时，在 Intel 集成显卡、NVIDIA 独显和 Apple M1 上仍通过现有压测门槛。
- **Means:** 只改"怎么画"：玩家效果改归属、下移层级（KTD1、KTD2），主角加常驻双色轮廓（KTD3），同屏大面积玩家特效按面积设预算并在主角附近压淡（KTD4–KTD6），特效图形全部复用、上限进数据表（KTD7）。
- **Product Authority:** 只覆盖 `origin` 的 **Area G**。高潮节拍、战场生气、声音等候选区不在本计划内。
- **Open Blockers:** 无。Open Questions 都附了默认做法。
- **Execution profile:**
  - 由唯一编码方按 `ce-work` 分两段串行交付（M1 → M2），每段从上一段合入后的干净 `main` 切特性分支（`AGENTS.md` §2.C）。
  - 每段本地门禁全绿后停下，由 Claude Code 做只读 `ce-code-review`；阻断级清零后快进合入 `main`。
  - Apple M1 复测需在 Mac 上执行，放在 M2 收口。

---

## Product Contract

需求全文见 `origin`（R1–R8、F1、AE1–AE7、Success Criteria、Scope Boundaries）。本计划不复述规则，只做需求到实现单元的追踪，并对几处字面要求给出落地解释。

Product Contract preservation：R1–R8 的 ID 不变；R4、R5、R7 按下文 Interpretation Notes 收窄落地，其余含义不变。

### Requirements Trace

| R | 要点 | 实现单元 |
|---|---|---|
| R1 | 玩家特效只用玩家配色，敌方危险色只留给敌方 | U2 |
| R2 | 玩家特效在主角和敌方预警之下，敌方冲击在最上 | U2 |
| R3 | 主角常驻轮廓，在所有玩家特效之上 | U3 |
| R4 | 同屏大面积玩家特效有预算，超出变淡变小但仍可见，主角附近额外压淡 | U6、U7 |
| R5 | 系统"减少动态"时用更低预算 | U6、U7 |
| R6 | 特效图形复用，写死的上限进数据表 | U1、U4 |
| R7 | 对局结果不变 | U5 |
| R8 | 压测记录特效字段，三台机器通过 | U0、U8、U9 |

### Interpretation Notes

- **R7「平衡指纹不变」按字面做不到。** 指纹对 `data/` 下所有 json 计算（`tools/balance-fingerprint.mjs:12-21`），`data/render_looks.json` 一改，指纹必变。落地验收改为四条：`src/game/` 与全部玩法数据文件零 diff；同一种子下对局记录逐项一致（U5）；重跑 `npm run balance` 后 G1–G8 全绿；`summary.md` 与改动前相比只有指纹和时间两行不同。出包门槛（`tools/package.mjs:50-53`）不改。(session-settled: user-approved — chosen over 把纯画面数据文件排除出指纹: 不为这一轮改动出包门槛)
- **R4「降低不透明度和尺寸」只对爆炸类缩小：** 尺寸系数只作用于 `blast` 和玩家冲击；扩散圈、落点、满层爆裂只变淡，以守住 Area F"画出的范围就是命中范围"（KTD4）。主角附近的额外压淡按 R4 原句"超出后……再额外压淡"，只在预算超出时生效（KTD5）。
- **AE4「数量明显少于」与 R4「每次触发仍可见」同时成立的方式：** 开启"减少动态"时不丢特效，而是降低预算并缩短大面积特效的播放时长，同屏峰值数量因此下降（KTD6）。(session-settled: user-approved — chosen over 直接丢弃超出的特效: 丢弃会让玩家以为技能没触发)

---

## Planning Contract

### Architecture Guardrails

1. `src/game/` 零改动；`data/card_roster.json` 和全部玩法 json 零 diff。只允许改 `data/render_looks.json`。
2. 新数值的路径：`data/render_looks.json` → `src/content/render-looks.ts` 校验 → 注入 render 层。fx 工厂函数不再带数值默认参数。
3. 不新增颜色：只用 `src/core` 现有的 `CARD/INK/RED/ORANGE/GOLD/BLUE` 以及 `SCHOOL_COLORS`、`ENEMY`。
4. 不加滤镜，不换引擎，不改特效造型。
5. 用 PixiJS API 前，先核对 `docs/engine-reference/web/pixijs.md` 和已安装的 `pixi.js` 8.22.0。

### Baseline Facts

- **BF1 层级：** `LAYER_ORDER = zones, crowd, strikes, warnings, actors, bursts, numbers`（`src/render/fx/layers.ts:13`）。主角是 actors 层的最后一项（`src/render/stage.ts` 的 `ACTOR_ORDER`）。`attacks/trails/flight/marks` 已经在 strikes 层（`src/render/fx/stage.ts:99`），也就是说玩家攻击本体本来就在主角之下。**真正盖住主角的是 bursts 层**（`fx/stage.ts:101`）：敌方冲击和玩家碎屑都放在这一层。
- **BF2 火球误用敌方冲击：** `EVT_BURST` 先调 `attacks.blast(..., ORANGE)`，再调 `bursts.impact(x, y, Math.max(24, value))`（`src/render/fx/events.ts:84-88`）。`impact` 用 `ENEMY.warning` 填色，碎屑里混入 `ENEMY.shot_core`（`src/render/fx/bursts.ts:61-64`）。`EVT_BURST` 只由 `src/game/combat/bullets.ts:216` 发出，值是规则半径，不带来源卡。
- **BF3 BOSS 落点冲击：** `EVT_HAZARD_IMPACT` → `bursts.impact(x, y, EVENT_LOOK.impact)`（`events.ts:76-78`），配色正确。`impact` 一共只有这两个调用方（开发工具页面除外）。
- **BF4 每次新建：** `attacks.play()` 每次 `new Graphics()`，满了就 `shift().destroy()`，到期也 `destroy()`（`attacks.ts:33-45`）。冲击波圈每次 `new Graphics()`，播完 `destroy()`，没有上限（`bursts.ts:46-51, 97-103`）。抛纸碎片已经在复用（`bursts.ts:24-29`）。
- **BF5 写死的上限：**
  - `makeAttacks(max = 160)`
  - `makeBursts(capacity = 700)`
  - `numbers.ts` 中的 `max = 48`
  - `render/stage.ts` 的 `makeBlades(8)`
  - `EVENT_LOOK.critSlashes = 6`
  - `Math.max(24, value)`

  可以照着做的先例：拖尾上限从数据表读取（`src/render/fx/trails.ts`）。
- **BF6 主角：** 外层是白纸 `cut(outline('hero', 23), CARD, 9)`，只有一层淡投影（`cut.ts:12-14`），没有描边。子节点顺序是 `shield, body, feet, bar`。受击无敌期间，`body.alpha` 在 0.35 和 1 之间闪烁（`figures.ts:21-56`）。
- **BF7 减少动态：** `render/stage.ts:127` 读取 `prefers-reduced-motion`，但读取发生在 `createFxStage` 之后，目前只用来关闭拖尾。
- **BF8 压测：**
  - `npm run stress -- --skills` 会加载 `&skills=1`（`tools/stress.mjs:73, 302`），追加 `skill_build`（`src/devtools/stress/page.ts:64`）。
  - 结果的 `summary()` 写在 `page.ts:212-224`。
  - `tools/stress.mjs:19-20` 分别在 Intel 和 NVIDIA 上跑。
  - Mac 基线：技能构筑的提交绘制平均 1.20 ms，不带技能 0.94 ms（`production/qa/evidence/horde-stress/20261210-173505-darwin-gpu-m3-skills2.json`、`…-173352-…-m3-ac2.json`）。
  - Intel 最后一次实测在合批改造之前（`20261206-004822-intel.json`）。
- **BF9 可单测：** Vitest 可以不建画布，直接构造 Pixi 的 `Container` 和 `Graphics`（`tests/unit/render/layers.test.ts` 用了 `makeHero()`、`makeLayers()`）。`createFxStage` 需要 WebGL，只能走 E2E。
- **BF10 同级调用方：** `src/devtools/fx/main.ts` 直接调用 `stage.bursts.*` 和 `stage.attacks.*`，要一起改。

### Key Technical Decisions

- KTD1. **两份抛纸，不加新图层。** `createFxStage` 建两个 `makeBursts` 实例：`scraps` 挂在 strikes 层、位于 `attacks` 和 `marks` 之上；`bursts` 仍在 bursts 层。用导出的常量 `EFFECT_PLACEMENT` 描述挂载位置，并用单测钉住。
  - 分派到 `scraps`：`EVT_BURST` 的冲击、普通怪击杀碎屑、`EVT_PICKUP`、`EVT_CUT`、`EVT_SHIELD_BREAK`、`EVT_MARK_BURST` 的碎屑。
  - 分派到 `bursts`：`EVT_HAZARD_IMPACT`、精英和 BOSS 碎裂、BOSS 死亡碎屑、`levelUp`。这些出现得少，又是高潮时刻，所以留在顶层。(session-settled: user-approved — chosen over 所有碎裂都下移: BOSS/精英碎裂与升级短暂盖住主角可以接受)
  - 同步更新 `layers.ts` 的头注释和 R16 单测的文字描述。
  - Governs R1, R2.
- KTD2. **冲击的配色由调用方传入。** `impact` 增加一个配色参数 `tones = { edge, core, scraps }`，`bursts.ts` 不再 import `ENEMY`。分派层提供两组配色：`ENEMY_IMPACT`（取 `ENEMY.warning`、`CARD`、`[warning, shot_core, CARD]`）和 `friendlyImpact(color)`（取 `color`、`CARD`、`[color, CARD, RED]`）。火球沿用 `ORANGE`，和 `data/attack_looks.json` 里 `w_fireball` 的配色一致；事件不带来源卡，所以不改 game 层。最小显示半径 24 移进数据表（`effects.impact_min_radius`）。Governs R1.
- KTD3. **主角双色轮廓用两圈空心环。** `makeHero(look)` 新增 `rim`，位于 `shield` 之后、`body` 之前，用现有 `cutHollow`（`src/render/fx/cut.ts`）画两圈中间挖空的环：
  - 外圈：纸色，外沿 `outline('hero', 23 + rim_ink + rim_paper)`，内洞 `outline('hero', 23 + rim_ink)`。
  - 内圈：墨色，外沿 `outline('hero', 23 + rim_ink)`，内洞 `outline('hero', 23)`。
  - 环是空心的，主角身体背后没有墨色填充，所以受击无敌期间 `body.alpha` 降到 0.35 时，身体仍像现在一样透出桌面，而不是变成一团黑影。
  - `rim` 每帧跟随 `body` 的朝向、缩放和 `y`，但 alpha 恒为 1，不随无敌闪烁。
  - 不用描边对齐参数，也不用滤镜。墨色在纸面、白芯和橙色爆炸上都能辨认；纸色外圈让它在墨黑的怪群里也能看出来。
  - 这一点已和 Huangyu 确认：轮廓常驻（Product Key Decision）。Governs R3.
- KTD4. **预算按近似面积计算。** 新建纯函数模块 `src/render/fx/budget.ts`，带少量内部状态，不 import Pixi。
  - 每个大面积特效的占用：`cost = clamp((r / ref_radius)², cost_min, cost_max)`。中心在镜头视口外的特效占用记 0。
  - `admit(r)` 把 cost 累加到 `load`，返回系数 `k = min(1, limit / load)`；`k < 1` 时 `hits` 加 1。特效到期或被替换时，`release` 把占用还回去。
  - 不透明度乘以 `lerp(alpha_floor, 1, k)`。尺寸乘以 `lerp(size_floor, 1, k)`，**只对爆炸类生效**，也就是 `blast` 和 `scraps.impact`。
  - `pulse`、`ring`、`strike`、`markBurst` 只变淡不缩小，守住 Area F "画出的范围就是命中范围"的约定（`docs/solutions/logic-errors/area-f-ui-polish-palette-icons-and-skill-fidelity-invariants.md`）。(session-settled: user-approved — chosen over 所有大面积特效一律缩小: 缩小范围类特效会误导玩家)
  - `slash`、`fan`、`bolt`、`beam`、`block` 不计入预算。
  - 分类表写成类型常量，属于结构而不是数值。
  - 按面积而不按个数，是因为按个数会把小扩散圈和满屏大爆炸算成一样，而按面积每次只多一次乘法。Governs R4.
- KTD5. **主角附近压淡逐帧计算。** `render/stage.ts` 每帧把主角位置传进预算（`focus`）。每个大面积特效先算 `d = max(0, |中心 − 主角| − 半径 × 0.5)`，再由 `nearDim(d)` 得到压淡系数：`near_radius` 以内取 `near_alpha`，到 `near_radius + near_fade` 线性回到 1。压淡只在预算超出（当前 `load > limit`）时生效；预算未满时压淡系数为 1，主角自己放出的扩散圈在空场上保持原样。最终不透明度 = 特效自身动画的不透明度 × 预算系数 × 压淡系数，在每帧动画步进之后乘一次。Governs R4.
- KTD6. **减少动态。** 把 `prefers-reduced-motion` 的读取提到 `createFxStage` 之前，作为参数传进去。开启时，预算改用 `reduced_limit`，大面积特效的播放时长乘以 `reduced_life`；主角轮廓不受影响。不加游戏内开关。(session-settled: user-approved — chosen over 丢弃超出预算的特效: 保证每次触发仍可见) Governs R5.
- KTD7. **复用和上限进数据表。**
  - `makeAttacks({ capacity })` 开局一次建好全部 `Graphics`。`play()` 先取空闲的；池满时复用最旧的一个：先 `release` 它的占用、`clear()`，再重置位置、旋转、缩放和不透明度后改写成新特效。取到的节点用 `view.addChild(node)` 移回容器最上面，保持"新特效画在旧特效之上"。到期的特效 `clear()` 后设为不可见。
  - 冲击波圈同样预建（`wave_capacity`），取用时重画几何。
  - `render_looks.json` 新增 `effects` 一节：`attack_capacity`、`burst_pieces`、`scrap_pieces`、`wave_capacity`、`number_capacity`、`crit_slashes`、`orbit_blades`、`impact_min_radius`、`budget{…}`；另加 `hero{ rim_ink, rim_paper }`。
  - 各模块的 `stats()` 增加 `created` 字段，表示开局之后新建的图形数量，按设计应恒为 0。
  - 加一条静态检查，防止上限和 `new Graphics(` 再写回代码。
  - Governs R6.

### Initial Values

交付后由 Huangyu 实机试玩，只改 `render_looks.json` 来微调。

| 分组 | 键 | 初值 |
|---|---|---|
| effects | `attack_capacity` | 160 |
| effects | `burst_pieces` | 700 |
| effects | `scrap_pieces` | 700 |
| effects | `wave_capacity` | 48 |
| effects | `number_capacity` | 48 |
| effects | `crit_slashes` | 6 |
| effects | `orbit_blades` | 8 |
| effects | `impact_min_radius` | 24 |
| budget | `ref_radius` | 120 |
| budget | `cost_min` | 0.25 |
| budget | `cost_max` | 4 |
| budget | `limit` | 10 |
| budget | `reduced_limit` | 5 |
| budget | `alpha_floor` | 0.35 |
| budget | `size_floor` | 0.7 |
| budget | `near_radius` | 90 |
| budget | `near_fade` | 60 |
| budget | `near_alpha` | 0.4 |
| budget | `reduced_life` | 0.6 |
| hero | `rim_ink` | 3 |
| hero | `rim_paper` | 4 |

校验规则：
- 容量必须是不小于 1 的整数。
- `0 < reduced_limit ≤ limit`。
- `alpha_floor`、`size_floor`、`near_alpha`、`reduced_life` 都在 (0, 1] 区间内。
- `cost_min ≤ cost_max`。
- 距离类数值必须大于 0。

### High-Level Technical Design

```mermaid
flowchart TB
  E[本步事件 run.events] --> D[dispatchEvents]
  D -->|玩家效果| S[scraps 抛纸<br/>strikes 层]
  D -->|玩家攻击| A[attacks<br/>strikes 层]
  D -->|BOSS 冲击 / 碎裂 / 升级| B[bursts 抛纸<br/>bursts 层]
  S --> G[budget: admit / release / nearDim]
  A --> G
  H[主角位置 focus] --> G
  G -->|不透明度与尺寸系数| S
  G -->|不透明度与尺寸系数| A
```

最终画面自下而上：玩家攻击和玩家碎屑（strikes）→ 敌方预警（warnings）→ 主角轮廓和主角（actors）→ BOSS 冲击、碎裂、升级（bursts）→ 伤害数字（numbers）。

### Risks

- **RK1 绘制开销：** strikes 层多出一套抛纸池，主角多两个多边形。它们都是预建的，不可见时不绘制。用 U0 的基线比较提交绘制时间；如果 Intel 上变慢，先下调 `scrap_pieces`。
- **RK2 占用记账出错会让预算永久偏高：** 单测覆盖"池满后替换 1000 次，`load` 回到 0"。
- **RK3 E2E 像素判定不稳定：** 只在火球圆盘内部采样，并与 BOSS 冲击分开摆放；设色差容差；判定失败时保存截图，供人工核对。
- **RK4 Mac 只能换机测：** M2 收口前在 Mac 上拉取 `main`，跑一次 `npm run stress -- --skills`。

---

## Implementation Units

### M1：归属、层级、主角轮廓、复用与上限进数据表

### U0. 改动前基线

**Goal:** 为"不退步"和改动前后对比留下证据。

**Requirements:** R8，Success Criteria

**Dependencies:** 无

**Files:**
- 输出：`production/qa/evidence/horde-stress/*-g-base.json` 及对应 `.png`
- 输出：`production/qa/evidence/area-g-before.png`
- 输出：`production/qa/evidence/balance/` 下当前 `summary.md` 的副本

**Approach:**
1. 在 `81cfb68` 上运行 `npm run stress -- --skills --label=g-base`，覆盖 Intel 和 NVIDIA 两块显卡。全屏约 3 分钟，期间不能碰电脑。
2. 用压测页面 `?manual=1&skills=1` 走到满屏爆炸的画面，截一张主角被盖住的图。
3. 保留当前平衡汇总，作为 R7 的对比底稿。

**Test expectation:** none -- 这是取证，不涉及行为变化。

**Verification:** 两份基线 JSON 和对比截图都已入库；Mac 继续用 BF8 的基线。

### U1. 数据表 `effects` 与 `hero`

**Goal:** 所有新数值和原来写死的上限都从数据表读取，并经过校验。

**Requirements:** R4, R5, R6

**Dependencies:** 无

**Files:**
- 修改 `data/render_looks.json`
- 修改 `src/content/render-looks.ts`（新增 `EffectLooks`、`BudgetLooks`、`HeroLooks` 类型和校验，`RenderLooks` 增加对应字段）
- 修改 `src/content/index.ts`（导出新类型）
- 测试 `tests/unit/content/render-looks.test.ts`

**Approach:** 照着 `readRenderLooks` 现有的逐字段校验写法来做，取值采用 Initial Values 表。

**Patterns to follow:** `src/content/render-looks.ts` 中 `crowd`、`motion` 两节的读取与校验。

**Test scenarios:**
- 当前数据表能完整读出 Initial Values 表中的每个值。
- 缺少 `effects`、`budget` 或 `hero` 中任意一个 key 时抛错，并在错误信息里写出 key 名。
- 容量为 0 或小数时抛错。
- `reduced_limit > limit` 时抛错。
- `alpha_floor` 为 0 或大于 1 时抛错。
- `cost_min > cost_max` 时抛错。

**Verification:** 内容层测试全绿，类型检查通过。

### U2. 冲击配色注入与两份抛纸

**Goal:** 火球及所有玩家效果不再带敌方颜色，并画在主角之下；BOSS 冲击保持原样，留在最上层。

**Requirements:** R1, R2；KTD1, KTD2；F1

**Dependencies:** U1

**Files:**
- 修改 `src/render/fx/bursts.ts`（`impact` 增加配色参数，删除 `ENEMY` import）
- 修改 `src/render/fx/events.ts`：
  - `EventSinks` 增加 `scraps`。
  - 新增 `ENEMY_IMPACT`、`friendlyImpact`。
  - 按 KTD1 分派。
  - `crit_slashes`、`impact_min_radius` 通过 `EventContext` 注入。
- 修改 `src/render/fx/stage.ts`（新增 `EFFECT_PLACEMENT` 与 `scraps`，`FxStage` 暴露 `scraps`）
- 修改 `src/render/fx/layers.ts`（头注释）
- 修改 `src/render/fx/index.ts`、`src/render/stage.ts`（传入 sinks 与 context）
- 修改 `src/devtools/fx/main.ts`（同级调用方）
- 测试：更新 `tests/unit/render/layers.test.ts`，新建 `tests/unit/render/bursts.test.ts`

**Approach:** 分派表只在 `events.ts` 定义一次。开发工具页沿用同一套分派，避免出现第二份分派表。

**Test scenarios:**
- Covers AE1。`EVT_BURST` 只调用 `scraps.impact`，传入的配色里没有任何 `ENEMY.*` 颜色，也不调用 `bursts.impact`。
- `EVT_HAZARD_IMPACT` 只调用 `bursts.impact`，配色为 `ENEMY_IMPACT`。
- 普通击杀、拾取、剪卡、破盾、满层爆裂的碎屑只走 `scraps`；精英和 BOSS 碎裂、BOSS 死亡碎屑只走 `bursts`。
- 对真实的 `makeBursts` 实例调用 `impact(…, friendlyImpact(ORANGE))` 后，所有可见碎片的 `tint` 都属于传入的配色，冲击波圈的填色不等于 `ENEMY.warning`。
- `EFFECT_PLACEMENT` 把 `attacks` 和 `scraps` 放在 strikes 层；strikes 层的 zIndex 低于 warnings 和 actors，bursts 层的 zIndex 高于 actors。
- 显示半径不小于 `impact_min_radius`。

**Verification:** 单测全绿；在开发工具效果页里，火球冲击显示为橙色。

### U3. 主角双色轮廓

**Goal:** 主角在任何底色上都有常驻的可辨轮廓。

**Requirements:** R3；KTD3

**Dependencies:** U1

**Files:**
- 修改 `src/render/fx/figures.ts`（`makeHero(look: HeroLooks)`）
- 修改 `src/render/stage.ts`、`src/devtools/fx/main.ts`（传入 `RENDER_LOOKS.hero`）
- 测试：更新 `tests/unit/render/layers.test.ts` 中构造主角的部分

**Patterns to follow:** `cut()` 和 `turn()` 的现有用法（`src/render/fx/cut.ts`）。

**Test scenarios:**
- 子节点顺序为 `shield < rim < body < feet < bar`，debuff 小片仍在 body 之上。
- 连续多帧调用 `update({ safe: true })` 时，`rim.alpha` 始终为 1，`body.alpha` 照常闪烁。
- `rim` 两层的填色集合恰好是 `{INK, CARD}`。
- 主角转向后，`rim` 的朝向和缩放与 body 一致。
- `rim` 由两个空心环组成，环内没有填充覆盖身体所在区域。

**Verification:** 单测全绿；开发工具效果页里，主角在白色爆炸芯上能清楚看到墨边。

### U4. 攻击与冲击波复用，上限进数据表

**Goal:** 战斗中不再新建或销毁特效图形，所有上限都从数据表读取。

**Requirements:** R6；KTD7

**Dependencies:** U1, U2

**Files:**
- 修改 `src/render/fx/attacks.ts`、`src/render/fx/bursts.ts`、`src/render/fx/numbers.ts`
- 修改 `src/render/fx/figures.ts`（`makeBlades(count)` 改为必填）
- 修改 `src/render/fx/stage.ts`、`src/render/stage.ts`（`orbit_blades` 替换写死的 8；`stats()` 新增 `effects: { created }`，汇总攻击、两份抛纸和伤害数字的 `created()`）
- 测试：新建 `tests/unit/render/attacks-pool.test.ts`、`tests/unit/render/effect-caps.test.ts`

**Approach:** 复用节点时，位置、旋转（`beam` 会设旋转）、缩放和不透明度都要重置。`new Graphics(` 只允许出现在建池循环里，并用注释锚点 `// pool:` 标出。

**Patterns to follow:** `bursts.ts` 碎片池（`makePool`）。

**Test scenarios:**
- Covers AE5。`makeAttacks({ capacity: 4 })` 连续调用 `blast` 1000 次后，`view.children` 仍是同一组 4 个对象（按对象身份比较），`created()` 为 0。
- 到期的节点不可见但没有被销毁，下一次 `play` 会复用它。
- 先 `beam` 设置旋转、再复用为 `blast`，复用后旋转为 0。
- 复用的节点是容器的最后一个子节点（画在最上面）。
- 冲击波池满后替换最旧的一个，数量不超过 `wave_capacity`。
- `effect-caps.test.ts` 静态扫描以下内容，报错信息写明"上限读 render_looks.effects"：
  - `attacks.ts`、`bursts.ts`、`numbers.ts`、`figures.ts` 中这些工厂函数的签名不带数值默认值。
  - `render/stage.ts` 里不出现 `Math.min(8`。
  - `new Graphics(` 只出现在 `// pool:` 锚点处。

**Verification:** 单测全绿，`tests/unit/tools/no-hardcoded-constants.test.ts` 仍然全绿。

### U5. M1 收口与对局不变

**Goal:** 证明 M1 只改了画面、没有改对局结果，并留下 AE1 截图。

**Requirements:** R7, R1, R2；AE1, AE5, AE6

**Dependencies:** U2, U3, U4

**Files:**
- 修改 `src/devtools/stress/page.ts`：
  - 钩子的 `state` 摘要增加 `time`、`gold`、`damage`。
  - 新增仅供开发工具使用的 `inject(kind, x, y, value)`，在下一次 `fire` 之前排入事件。
  - 新增仅供开发工具使用的查询开关 `&field=empty`：跳过怪群和敌弹的铺场与补充（`data/devtools_stress.json` 的 `load` 常驻 150 发敌弹、3 个预警，它们画在 strikes 之上，会落进火球圆盘的采样）。
- 测试：新建 `tests/integration/battlefield.spec.ts`

**Approach:** `inject` 只存在于压测页，正式单文件包不包含它。

**Test scenarios:**
- Covers AE6。`?manual=1&skills=1` 下用同一种子跑 1200 步，一次绘制、一次不绘制，两次的 `{time, kills, gold, hero, damage}` 逐项相同。
- Covers AE1。在 `&field=empty` 的空场上，主角放在火球落点，同时 `inject` 一个 `EVT_BURST`（主角处）和一个 `EVT_HAZARD_IMPACT`（另一处），截图存为 `production/qa/evidence/area-g-ae1-ownership.png`。火球圆盘内的采样中没有品红族像素，主角轮廓环上的采样为墨色或纸色。
- Covers AE5。技能构筑预热后再跑 60 秒，`stats().effects.created` 为 0。

**Verification:** E2E 全绿；`git diff --stat main -- src/game data` 只列出 `data/render_looks.json`；重跑 `npm run balance` 后 G1–G8 全绿，汇总只有指纹和时间两行变化；本机 Intel 与 NVIDIA 技能压测通过（`--label=g-m1`）。

### M2：预算、主角附近压淡、减少动态、压测字段与实测

### U6. 预算模块

**Goal:** 用纯函数实现面积预算、主角附近压淡和减少动态的规则。

**Requirements:** R4, R5；KTD4, KTD5, KTD6

**Dependencies:** U1

**Files:**
- 新建 `src/render/fx/budget.ts`
- 测试：新建 `tests/unit/render/fx-budget.test.ts`

**Execution note:** 先写测试；这是纯逻辑，规则都在 KTD4–KTD6。

**Test scenarios:**
- `cost` 被夹在 `cost_min` 和 `cost_max` 之间。
- 未超预算时系数为 1；超出时为 `limit / load`，`hits` 加 1。
- 全部 `release` 之后 `load` 回到 0。
- 中心在视口外的特效占用为 0。
- `nearDim` 在 `near_radius` 以内为 `near_alpha`，在渐变区线性过渡，渐变区之外为 1。
- 尺寸系数只对 `blast` 和冲击类生效，`pulse/ring/strike/markBurst` 的尺寸系数恒为 1。
- reduced 模式使用 `reduced_limit`，并把寿命乘以 `reduced_life`。

**Verification:** 单测全绿，模块不 import Pixi。

### U7. 预算接入特效

**Goal:** 攻击和玩家冲击都经过预算，主角附近逐帧压淡。

**Requirements:** R4, R5；AE3

**Dependencies:** U4, U6

**Files:**
- 修改 `src/render/fx/attacks.ts`、`src/render/fx/bursts.ts`（只有 `scraps` 实例的冲击波计入预算）
- 修改 `src/render/fx/stage.ts`（创建共享的 `budget`，以 `FxStage.budget` 暴露）
- 修改 `src/render/stage.ts`（每帧 `focus`；提前读取 reduced-motion；`stats().effects` 在 U4 的 `created` 之上增加 `big, load, hits, nearAlpha`）
- 测试：补充 `tests/unit/render/attacks-pool.test.ts`

**Test scenarios:**
- Covers AE3。预算已满时再 `blast` 一次，节点可见，不透明度低于未满时但大于 0，尺寸不低于 `size_floor`。
- 预算超出时 `pulse`、`ring`、`strike` 的缩放为 1。
- 预算已超出时，主角走近一个正在播放的爆炸，下一帧它的不透明度下降。
- 预算未满时，以主角为中心的扩散圈不透明度不受压淡影响。
- 复用最旧的节点时，它的占用被归还。

**Verification:** 单测全绿；开发工具效果页里，连续火球会逐个变淡。

### U8. 压测记录与端到端验收

**Goal:** 压测结果记录同屏特效数据，AE2–AE4 有自动化证据。

**Requirements:** R8, R3, R4, R5；AE2, AE3, AE4

**Dependencies:** U7

**Files:**
- 修改 `src/devtools/stress/page.ts`（`Result.effects = { peakBig, meanBig, budgetHits, nearAlphaMean, created }`，热身之后才开始计入）
- 修改 `tools/stress.mjs`（每块显卡多打印一行特效数据）
- 测试：修改 `tests/unit/tools/stress.test.ts`，更新 `tests/integration/battlefield.spec.ts`

**Test scenarios:**
- Covers AE2。技能构筑、2000 怪，预热后每 300 步截一张图，共 10 张，存为 `production/qa/evidence/area-g-ae2-NN.png`。每张都满足：轮廓可见且不透明度为 1；预算超出的帧里，`nearAlphaMean` 不高于同一批特效未压淡时平均不透明度 × `near_alpha` + 0.01。`nearAlphaMean` 定义为 `d < near_radius` 的大面积玩家特效最终不透明度（动画 × 预算 × 压淡）的平均值，`stats()` 同时给出它们未压淡时的平均值。
- Covers AE3。预算已满后 `inject` 一个 `EVT_BURST`，`effects.big` 加 1，`hits` 加 1。
- Covers AE4。同一手动脚本跑两遍：一遍在打开页面之前先 `page.emulateMedia({ reducedMotion: 'reduce' })`（减少动态只在建舞台时读一次），一遍默认。热身后同一时段内，前者的 `meanBig` 低于后者的 0.7 倍，轮廓不受影响。峰值由同一步内同时触发的数量决定，不受缩短寿命影响，所以不用 `peakBig` 判定。
- 压测报告里带 `effects` 字段。

**Verification:** E2E 全绿；在与 `area-g-before.png` 相同的场景、相同步数下截图，存为 `production/qa/evidence/area-g-after.png`。

### U9. 三台机器实测、文档与出包

**Goal:** 用三台机器的实测证明"能看清"的同时没有变卡，并交出候选包。

**Requirements:** R8，Success Criteria；AE7

**Dependencies:** U8

**Files:**
- 输出：`production/qa/evidence/horde-stress/*-g-m2.json` 及对应 `.png`
- 修改 `docs/architecture/architecture.md`（补一句层级与预算的说明）
- 修改 `README.md`（现状一节补上 Area G）

**Approach:**
1. 在本机 Intel 和 NVIDIA 上运行 `npm run stress -- --skills --label=g-m2`，再在 Mac 上跑同一条命令。
2. 三份结果都要 `passed: true` 并带 `effects` 字段。提交绘制平均值不高于 U0 和 BF8 的技能构筑基线（Mac 不高于 1.20 ms）。如果超出，先下调 `scrap_pieces`，再调 `limit`。
3. M2 审查零阻断并合入后，运行 `npm run package`，把单文件包交给 Huangyu 实机试玩。

**Test expectation:** none -- 实测与文档；行为由 U5–U8 覆盖。

**Verification:** 三份压测结果入库；before 和 after 两张图可以并排对比；`release/` 下生成新的候选包。

---

## Verification Contract

| 验收 | 证据 |
|---|---|
| AE1 / R1 R2 | U2 单测；U5 E2E 的像素采样，以及 `area-g-ae1-ownership.png` |
| AE2 / R3 R4 | U3 单测；U8 的 10 张截图，以及 `nearAlphaMean` |
| AE3 / R4 | U7 单测；U8 E2E |
| AE4 / R5 | U6 单测；U8 的 `emulateMedia` 对比 |
| AE5 / R6 | U4 复用单测和静态检查；U5 的 `created === 0` |
| AE6 / R7 | U5 绘制与不绘制两次结果一致；`src/game` 与玩法数据零 diff；balance 汇总只差指纹和时间两行 |
| AE7 / R8 | 三份 `*-g-m2.json` 全部 `passed` 且带 `effects` |
| Success Criteria | `area-g-before.png` 与 `area-g-after.png` 并排；提交绘制不高于基线 |

每段收口时依次运行以下命令，汇报时贴出真实输出摘要：

| 命令 | 何时 |
|---|---|
| `npm run typecheck` | 每段 |
| `npm run test:unit` | 每段 |
| `npm run balance` | 每段（数据文件改动会改变指纹） |
| `npm run build:single` | 每段 |
| `npm run test:e2e` | 每段（含 `build:stress` 和 `battlefield.spec.ts`） |
| `npm run stress -- --skills --label=g-m1` / `g-m2` | 每段，在本机 Intel + NVIDIA 上跑；M2 另在 Mac 上跑 |
| `npm run package` | 仅 M2 合入后 |

---

## Definition of Done

**M1**
- 火球爆炸和碎屑中没有敌方颜色，并且画在主角之下；BOSS 落点冲击仍是品红，画在最上层。
- 主角有常驻双色轮廓，受击闪烁时轮廓不变淡。
- 攻击、冲击波、碎屑全部复用，`created === 0`；所有上限都从 `render_looks.effects` 读取，静态检查全绿。
- `src/game/` 与玩法数据零 diff；AE6 两次结果一致；G1–G8 全绿。
- Verification Contract 中的命令全部通过；本机两块显卡的技能压测通过；只读审查的阻断级问题已清零。

**M2**
- 面积预算、主角附近压淡、减少动态都从数据表读取，AE2–AE4 通过。
- 三台机器的技能压测都通过，提交绘制不高于基线，结果带 `effects`。
- before 和 after 对比图已入库；文档已更新；单文件包已交给 Huangyu 试玩。
- diff 里没有遗留的试验代码、未使用的导出或被跳过的测试。

---

## Scope Boundaries

- 沿用 `origin` 的 Scope Boundaries。
- 不考虑、不构建：
  - 把纯画面数据文件排除出平衡指纹（见 R7 的解释）。
  - 伤害数字下移到主角之下：数字数量有上限，而且是信息而非特效。若试玩发现数字遮挡主角，留给后续一轮处理。

### Deferred to Follow-Up Work

- 高潮节拍：BOSS 碎裂和升级演出的停顿。它们暂时留在顶层，本计划不改动。

---

## Open Questions

不阻塞实现，都按默认做法执行：

- 预算和压淡初值按 Initial Values 表执行，试玩后只改 `render_looks.json`。

---

## Sources

- `origin` 的 Sources 一节。
- `src/render/fx/{layers,stage,events,bursts,attacks,figures,numbers,trails}.ts`、`src/render/stage.ts`、`src/content/render-looks.ts`。
- `tools/balance-fingerprint.mjs`、`tools/package.mjs`、`tools/stress.mjs`、`src/devtools/stress/page.ts`。
- `tests/unit/render/layers.test.ts`、`tests/unit/render/enemy-palette.test.ts`。
- `docs/solutions/logic-errors/area-f-ui-polish-palette-icons-and-skill-fidelity-invariants.md`（画出范围等于命中范围）。
- `docs/solutions/logic-errors/area-d-batched-horde-macos-fullscreen-and-summon-visual-invariants.md`（合批与压测不变量）。
