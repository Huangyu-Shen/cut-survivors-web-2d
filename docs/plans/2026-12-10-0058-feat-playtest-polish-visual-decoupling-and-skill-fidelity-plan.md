---
title: Playtest Polish, Color-Decoupled Geometry, Open-Source Game Icons, and Skill Fidelity - Plan
type: feat
date: 2026-12-10
topic: playtest-polish-visual-decoupling-and-skill-fidelity
origin: docs/brainstorms/2026-12-10-playtest-polish-visual-decoupling-and-skill-fidelity-requirements.md
artifact_contract: ce-unified-plan/v1
artifact_readiness: implementation-ready
product_contract_source: ce-brainstorm
execution: code
---

# Playtest Polish, Color-Decoupled Geometry, Open-Source Game Icons, and Skill Fidelity - Plan

## Goal Capsule

- **Objective:** 单文件版实机游玩做到：界面不抽搐、不闪底图，敌我一眼可分，87 卡与拾取物有专属图标，技能画面与行为名实相符，前两次商人买得起东西。
- **Means:** 在 `64e1ed2` 上按 M1 → M2 → M3 三个串行里程碑交付 `origin` 的 R1–R15。
- **Product Authority:** 只覆盖 `origin` 的 **Area F**。
- **Open Blockers:** 无。Outstanding Questions 均带默认做法。
- **Execution profile:**
  - 本计划由 Claude Code `ce-plan` 产出，只新增本文件。
  - 由唯一编码 Agent 按 `ce-work` 实现。分支 `feat/f-m1-polish`、`feat/f-m2-visual-decoupling`、`feat/f-m3-skill-fidelity`，每条都从上一段合入后的干净 `main` 切出。
  - 每段本地门禁全绿后停下，等 Claude Code 唯一只读 `ce-code-review`。不自行合并、推送，无指令不 `git commit`，不越界做后续里程碑。
- **开工前置:** `origin` 与本计划须先进入 `main`（规划时 `origin` 仍未跟踪）。
- **Stop conditions（出现即停下呈报）:**
  - 需要改 `data/card_roster.json`，或打乱 `stepRun` 五阶段顺序。
  - G1–G8 只有放宽既有界限才能通过（含抬高 240 金结余上限）。
  - Mac 2000 怪压测相对基线（60.0 fps、0.00% 慢帧、0 卡顿、`overflow 0`、`leaks 0`）回退，且排除机器负载噪声后仍复现。
  - 单文件离线包出现任何外网请求，或 M2 图标使产物增长超过 300 KB。
  - 同一里程碑审查两轮未收敛。

---

## Product Contract

**Product Contract preservation:** Product Contract unchanged（见 `origin`）。

| 里程碑 | 需求 | 单元 | 验收示例 |
| :--- | :--- | :--- | :--- |
| M1 | R1 悬停零抽搐 | U1 | AE1 |
| M1 | R2 单次绘制、插值、模态停绘 | U2 | AE2 |
| M1 | R3 转场不露底 | U3 | AE2 |
| M1 | R4 剪刀光标 | U4 | F1 |
| M1 | R5 商人屏外走入、箭头显隐 | U5 | AE3 |
| M1 | R6 剪卡文案、前中期经济 | U6、U7 | AE3 |
| M2 | R7 敌我配色解耦 | U10 | AE4 |
| M2 | R8 开源图标静态抽取与致谢 | U9 | AE4 |
| M2 | R9 87 卡图标、BOSS 贴纸 | U11 | AE4 |
| M2 | R10 拾取物剪影区分 | U12 | AE4 |
| M3 | R11 技能视觉分型 | U14、U15 | AE5 |
| M3 | R12 名实相符 | U16–U19 | AE5 |
| 全程 | R13 架构红线 | 全部 | AE5 |
| 全程 | R14 串行里程碑与回归测试 | U8、U13、U20 | — |
| M3 | R15 全量门禁、压测、候选包 | U20 | AE5 |

---

## Planning Contract

### 架构红线（全程适用）

1. `src/game/` 不得出现玩法数字字面量；新参数走 `data/*.json` → `src/content/` 解析 → app 注入。`game` 只能 `import type` content（`tools/boundaries.mjs`）。
2. 只有 `src/render` 可 import PixiJS。
3. `data/card_roster.json` 字节不变。
4. 五阶段顺序 spawn → move → produce → consume → cleanup+record 不动。
5. 严禁按卡牌 ID 写分支；视觉与图标映射走数据表，行为走数据字段语义。
6. 新增玩家可见文字进 `data/ui_text.json`；新增动画尊重 `prefers-reduced-motion`。
7. 使用 PixiJS API 前先核对 `docs/engine-reference/web/`。
8. **任何 `data/*.json` 改动都会改变平衡指纹。** 每个里程碑结束都要重跑 `npm run balance`，否则 `npm run package` 会拒绝出包。

### Baseline Facts（规划时读码所得）

**交互与渲染**
- BF1. `src/ui/ui.css`：`.lifts:hover:enabled { translate: 0 -14px; rotate: -.5deg }` 直接作用在 `<button>` 命中盒上。所有走 `paper.ts` `button()` 默认类的控件（选卡、弹窗、各面板、图鉴格）共用这一条。
- BF2. `game-app.ts` 的 `step()` 末尾调 `draw()`，`stage.onFrame` 在 `advance()` 后又调一次；一帧 N 步时共画 N+1 次。
- BF3. `makeFixedStep`（`core/step.ts`）不返回余量，渲染直接读实体当前坐标。`devtools/stress/page.ts` 也用它。
- BF4. 同一个 Pixi ticker 同时驱动**游戏循环（含键盘处理：暂停页的 P/Esc、标题页回车、M 静音）**和渲染。**不能用 `app.ticker.stop()` 实现停绘。**
- BF5. `sheet()` 是 3400×2250、带 `clip-path` 的元素；`showSheet` / `panel()` 先 `slideDown` 移走再 resolve，下一张再 `slideUp`。
- BF6. 露底不只在标题/图鉴/暂停/结算：**商店每买一件、连续升级与刷新**也是“退场 → 重新进场”。

**商人与经济**
- BF7. `stepMerchant` 在到点当步直接把商人放在英雄周围 `distance 300`（视野内）。`announcing` 阶段不写 `x/y`，`game-app.ts` 的 `merchantPointer()` 却照样用它算角度，因此首访指向原点、后续指向上次旧坐标。
- BF8. `merchant.phase` 的读取方：`game-app.ts`（箭头、`nearMerchant`）、`app/guides.ts`、`render/stage.ts`、`tests/balance/bot.ts`。视野为 `field.width/height = 1600×900`。
- BF9. 当前数值：`goldChance 0.009 × 1 金`、`unowned_gold 3`、新卡 40、升级 26、回血 10；`visits [75, 210, 330]`、`stay 45`。500 杀的掉金期望约 4.5。
- BF10. G5 结余上限 = `endGoldMultiple 6 × cardBasePriceNew 40 = 240`，而当前终态**最高结余 238**，余量只有 2 金。另：该上限由数据里的卡价派生，改价会悄悄移动门槛。
- BF11. `tools/package.mjs` 匹配字符串 `结论：G1–G8 全部通过`。

**文案与图形**
- BF12. `offers.ts` `bossLine()` 只拼“原型中文名 + 可选伤害”。真实效果由 `game/boss/cutmoves.ts` 的 `buildCutActions` 编译，含同原型递减（`decay`）与数量上限，直接读 `boss.params` 会与实战不符。
- BF13. `cardShape(id)` 按哈希映射到 8 种 `SHAPES`。BOSS 贴纸链路传的是 `ShapeName[]`：`game-app.cutShapes` → `ChoiceView.bossCuts` / `HudView.boss.cuts` / `stage.show(cuts)` → `bossFigure` / `taped` / `Boss.learn`。`devtools/gallery` 也传形状名。
- BF14. `summon-silhouettes.test.ts` 断言“旧形状恰为 8 个”（`SHAPES` 去掉 hero、boss）。**图标不得加进 `core` 的 `SHAPES`。**
- BF15. `batch-layout.test.ts` 的 `realCells()` 手写复刻图集格子清单；`render-looks.test.ts` 断言顶层键恰为 `['crowd','pickups']`。
- BF16. 敌方暖色分散在：`render/looks.ts`（`WARM = [RED, ORANGE, WINE]`）、`batch/atlas.ts` 敌弹、`fx/things.ts` 精英、`looks.bossLayers` 配色、`fx/zones.ts`（敌区 RED、光环 WINE）、`fx/hazards.ts`（默认 RED）、`fx/bursts.ts` impact、`data/summon_looks.json` 的 `camps.enemy`（`summon-looks.test.ts` 断言 `body === 'red'`）。调色板定义在 `content/summon-looks.ts`。

**技能**
- BF17. `fx/flight.ts` 所有飞行弹共用一张 `BLADE`；`render/stage.ts` `fire()` 只处理 `speed === 0` 的 shot，一律 `attacks.pulse`。`attacks` 已有 `slash/bolt/beam/blast`，卡牌基本没用上。
- BF18. `w_boomerang` 是普通 `projectile`，直线飞出不折返。`w_fireball` 同上，无爆散无灼烧，卡面写“灼烧”。
- BF19. `w_verdict` 的层数与满层追加伤害**已在** `launch()` 实现（`enemy.marks[source]`，`stackMax 3`），缺的是可视反馈；其命中区是半径内整圆。
- BF20. `w_strike` 是瞬发 `area`（落点为最近敌人，行为正确），只缺视觉。
- BF21. `stepBullets` 遍历共享缓冲 `field.near`。**在命中循环内再次 `grid.query`（例如做爆炸）会覆盖该缓冲。**
- BF22. 其余文案与行为不符：`w_thrust` 写“冲刺”，实为直线弹且主角不动；`w_frontgun` 写“正前方”，实为瞄最近敌人；`w_critshot` 写“专打高威胁”，无目标偏好；`w_poisonfire` 写“四面八方”，`spread 2.4` 实为约 137° 扇面。

### Key Technical Decisions

- **KTD1 命中盒与视觉分离只改 CSS。** `.lifts` 本体不再位移；`.lifts > * { pointer-events: none; transition: … }`，`.lifts:hover:enabled > *` 与 `:focus-visible > *` 做 `translate`。纸片自带内联 `rotate`，故只用 `translate`（弹窗“微旋”可省）。不逐个改调用方。
- **KTD2 插值只在渲染层。** `makeFixedStep` 的返回函数改为返回 `alpha = left / STEP`；`render` 用 `WeakMap<实体, 上一步坐标>`，在每步 `stepRun` 前做快照，绘制时线性插值。不给 `game` 实体加字段。位移超过 `render_looks.motion.snap_distance`（换层、瞬移）直接吸附。手动模式与暂停时 `alpha = 1`。
- **KTD3 停绘而不停 ticker。** 解除 Application 自带的自动 render 监听，改为自己在 ticker 里调用；`stage.setIdle(true)` 时跳过战场 `draw/animate/特效更新/render`，`advance()` 与键盘照常。进入模态时补画一帧；`resize` 时即使 idle 也重画一次。`stats()` 增加 `renders` 计数供 E2E。
- **KTD4 一张常驻幕布消除露底。** `ui` 层新增 `curtain`（不透明桌面纸色 + 纹理，铺满视口，位于所有 sheet 之下），由 app 层持有：进入模态链时 `hold()`，链条结束才 `release()`（与最后一张 sheet 退场同时淡出）。覆盖标题↔图鉴↔姿态、暂停↔伤害/图鉴/设置、结算↔伤害、商店循环、连续升级与刷新。首次从战斗弹出选卡/暂停时，先让纸片滑入盖住战场，滑完再 `hold()`。
- **KTD5 商人增加 `arriving` 阶段。** 到点当步：停留点仍为英雄外 `distance`（沿用同一次 `run.rng()` 取角），起点沿同一方向取 `min(halfW/|cos|, halfH/|sin|) + enter_margin`。按 `enter_speed` 走向停留点，到达后转 `present` 并开始计 `stay`。`arriving` 期间不开店。`announcing` 阶段**不显示方向箭头**，改为时钟下方固定倒计时纸签，因此不引入新的随机数取用。
- **KTD6 箭头显隐是 app 层纯函数。** `|mx−px| ≤ width/2 且 |my−py| ≤ height/2` 即视为在视口内，隐藏。
- **KTD7 剪卡文案由真实编译结果生成。** 用 `buildCutActions([...sealed, card.id], …)` 取末项，按 `action.kind` 套 `ui_text.json` 模板，写出数量、半径、持续、间隔、伤害/减益幅度、触发条件。图鉴无对局时按 `sealed = []`。实现者须核对 `cutexec.ts`：若结算时还乘等级系数，文案注明“基础值”或用同一函数换算，不得自写第二份公式。
- **KTD8 经济用“限时掉金水龙头”，不抬门槛。** 新增 `loot.goldChanceByTime`（`[[秒, 倍率]]`，按 **`run.t` 全局时间**，避免每层重置再发一次福利），插值复用 `xpFace` 的实现（泛化命名，不复制）。只乘概率，不改 `run.rng()` 取用次数。初始提案：前 240 秒约 `×14`（500 杀期望约 63 金），300 秒回到 `×1`；`unowned_gold` 3 → 8。终值以实测为准。
  超出 240 时按此顺序收回，**绝不改上限**：降后段倍率到 `<1` → 降 `bounty_base` → 回调 `unowned_gold` → 缩短早期窗口倍率。
- **KTD9 经济下限并入 G5，不新增 G9**（避免破坏 BF11 的出包字符串）。`BotReport` 记录第 1、2 次到访结束时的**累计总收入**（持金 + 商店花费 + 重掷花费）。非站桩样本中：≥80% 的局第 1 次到访结束时 ≥ 升级价；≥80% 的局第 2 次到访结束时 ≥ 新卡价 + 升级价。另加断言：`6 × 新卡价 ≤ 240`，堵住改价移门槛（BF10）。这是收紧门槛，不违反“冻结不得放宽”。
- **KTD10 图标生成物入库。** `tools/icons.mjs` 读 `data/icon_map.json` 与 `node_modules/@iconify-json/game-icons/icons.json`，写出 `assets/icons/game-icons.subset.json`（只含用到的 path）。运行时只 import 子集，**任何 `src/` 文件不得 import 整包**。单测重新抽取并与入库文件逐位比对。版本精确钉死（发布满两周的版本），同步登记到 `docs/engine-reference/web/VERSION.md`。
- **KTD11 一份图标，两种画法。** DOM 用内联 SVG；Pixi 与图集用 canvas `Path2D` 烘焙成纹理。均为本地数据，零请求。
- **KTD12 配色走数据表。** 调色板常量扩展 `charcoal / ink-violet / deep-indigo / plum / magenta`（落在现有 `core` 颜色常量处，`PALETTE` 名称表移到 `content/palette.ts` 供 summon 与 render 共用）。敌方各类颜色写进 `render_looks.json` 的 `palette.enemy`。受击闪白保留；墨黑体上的折痕改用浅色低透明度。
- **KTD13 技能外观按“卡 → 外观”数据表解析。** 新增 `data/attack_looks.json`（`form / color / trail / impact`）。render 由 `bullet.source` / `shot.source` / `zone.source` → `run.cardStates` → 卡 id 查表，`game` 不为视觉加字段。缺项回退到流派默认，但单测要求所有 `slot: attack` 卡显式登记。
- **KTD14 名实不符优先改行为（核心四项），其余改文字。** `w_thrust / w_frontgun / w_critshot / w_poisonfire` 只改卡面文字并换匹配的视觉形态。理由：真前射在走位时几乎打空；偶数发整圈弹幕会让瞄准方向出现缺口；冲刺会改主角移动。

### Invariants

- I1. 缺省数据字段时，新行为逐位等于旧行为（`returnDamageScale`、`burstRadius` 等缺省即关闭）。
- I2. 同种子同数据两次结果一致（G8）。
- I3. 插值、停绘、外观表只影响画面，不影响 `Run` 状态。
- I4. 离线包零外网请求。

### Risks

- **RK1 G5 余量仅 2 金。** 早期放水极易超限。缓解：KTD8 的固定回收顺序；每轮保存快照。
- **RK2 经济改动连带 G2/G4/G6/G7。** 缓解：M1 先改经济并跑通全量 balance，再收口。
- **RK3 插值给 2000 怪增加每帧开销。** 缓解：M1 即跑 `npm run stress`，不拖到 M3；压测页同步接入快照与 `alpha`。
- **RK4 回旋刃双程、火球爆散使 G7 碾压或 G2 偏移。** 缓解：在数据里下调基础伤害 / 设折返系数，不改 `dominanceMax`。
- **RK5 火球灼烧区与其他区域争用 `zones.max_total 24`。** 实现前核对超限时的丢弃规则，并加“多区域卡同装”回归测试。
- **RK6 图标名不存在或语义撞车。** 缓解：抽取脚本遇缺名即失败；单测要求 87 卡图标名两两不同。本计划未核对包内具体图标名。
- **RK7 自动门禁看不出“好不好看”。** 缓解：每段留截图到 `production/qa/evidence/`，终局由 Huangyu 二测。

---

## Implementation Units

> 每个单元的测试均为必须项，且新回归测试要先在未修代码上看到失败。每单元保持 `typecheck`、`test:unit` 全绿。

### M1 — 交互流畅度、商人、剪卡文案与经济

#### U1. 悬停命中盒与视觉分离
- **Files:** `src/ui/ui.css`；新建 `tests/integration/polish.spec.ts`。
- **Behaviour:** 按 KTD1。检查 `.cutting .card:hover` 与图鉴页签（`codex-tab` 激活态无 `lifts`）不受影响。
- **Tests:** 鼠标停在卡片底边内 5px、「剪下去」按钮四边：连续多帧按钮 `boundingBox` 不变、`:hover` 不翻转、内层确有位移。

#### U2. 单次绘制、帧间插值、模态停绘
- **Files:** `src/core/step.ts`、`src/app/game-app.ts`、`src/render/stage.ts`、`src/render/fx/stage.ts`、`src/render/index.ts`、`src/hook.ts`、`src/devtools/stress/page.ts`、`data/render_looks.json`、`src/content/render-looks.ts`；单测 `tests/unit/core/`、`tests/unit/render/interpolate.test.ts`、更新 `render-looks.test.ts`。
- **Behaviour:** 删除 `step()` 内的 `draw()`（手动钩子本就在循环后画一次）；KTD2、KTD3。插值覆盖英雄与镜头、普通怪、精英、BOSS、召唤、拾取、商人、飞行弹、敌弹。
- **Tests:** `alpha` 取值与长帧截断；插值与吸附纯函数；E2E 断言正常战斗每帧一次渲染、选卡/暂停/商店打开后 `renders` 与 `draw` 计数停止增长、P/Esc 仍能关闭暂停页。

#### U3. 幕布与转场
- **Files:** 新建 `src/ui/curtain.ts`；`src/ui/index.ts`、`src/ui/paper.ts`、`src/ui/ui.css`、`src/ui/screens/{sheets,panels,cards,settlement}.ts`、`src/app/game-app.ts`。
- **Behaviour:** KTD4。同时减负：`sheet()` 去掉超大 `clip-path`（保留可见毛边用小条纸片实现）；`paper()` 的双层 `drop-shadow` 减为一层。`generation` 失效路径（`clearSheets`）必须同步清幕布。
- **Tests:** 标题→图鉴→返回、暂停→设置→返回→继续、结算→伤害→返回、商店连续购买：逐帧采样，战场画布全程被幕布或纸片完全覆盖；回到战斗后幕布移除且可操作。

#### U4. 剪刀光标
- **Files:** `src/ui/screens/cards.ts`、`src/ui/ui.css`。
- **Behaviour:** `cutting` 类挂到整个选卡 `screen`；光标用内联 SVG data URL（32×32，指定热点，回退 `crosshair`），覆盖卡片、按钮、遮罩。放下剪刀、`[X]`、结束选择后恢复。M2 换成图标集剪刀。
- **Tests:** E2E 断言拿起/放下时 computed `cursor`。

#### U5. 商人屏外走入与箭头
- **Files:** `src/game/loot/merchant.ts`、`src/game/loot/index.ts`、`src/game/world/run.ts`（如需注入视野）、`data/constants.json`（`merchant.enter_speed / enter_margin`）、`src/content/constants.ts`、`src/app/{run-config,game-app,hud-view,guides}.ts`、`src/ui/screens/hud.ts`、`data/ui_text.json`、`src/render/stage.ts`、`tests/balance/bot.ts`。
- **Behaviour:** KTD5、KTD6。BOSS 阶段打断 `arriving` 与打断 `present` 同样处理。机器人到访计数仍以 `present` 为准。
- **Tests:** `merchant.test.ts`：任意角度起点都在视野外、停留点距离 300、到达后才倒计时、`arriving` 不开店、随机数取用次数与旧版一致；箭头纯函数：预告期无方向、屏外有、屏内无。

#### U6. 剪卡文案
- **Files:** `src/app/{offers,codex,game-app}.ts`、`src/ui/screens/cards.ts`、`data/ui_text.json`、`src/content/ui-text.ts`、`src/game/index.ts`（按需导出编译函数）。
- **Behaviour:** KTD7。卡底与确认框同源。确认框首行明确“未持有：移出本局卡池”或“已持有：封存（效果保留、腾一格、无金币精华）”。商店卡面沿用卡牌 `text`。
- **Tests:** 87 卡逐一：文案非空、含至少一个具体数值、不出现裸“施加减益”“射出弹幕”；数值与 `buildCutActions` 一致（含第二张同原型递减）。长文案截图确认不溢出纸面。

#### U7. 前中期经济
- **Files:** `data/constants.json`、`src/content/constants.ts`、`src/game/loot/pickups.ts`、`tests/balance/{bot,gates,report}.ts`、`tests/unit/balance/gates.test.ts`。
- **Execution note:** 先加 KTD9 判定并跑 balance 看红，再调数。
- **Behaviour:** KTD8、KTD9。`report.ts` 汇总增列前两次到访的收入分位。
- **Tests:** 倍率曲线插值单测；固定击杀数的掉金期望断言；`gateEconomy` 早期下限的通过/失败/缺数据用例；终态 `npm run balance` G1–G8 全绿。改数后 `grep` 旧价格/掉率文案（`ui_text.json`、`README.md`、`FRIEND-GUIDE.md`、`tests/`）。

#### U8. M1 收口
- 跑 `typecheck → test:unit → balance → build:single → test:e2e → stress`（Mac 实机，空载）。留截图与压测 JSON。停下交审查。

### M2 — 敌我配色解耦与开源图标

#### U9. 图标管线与致谢
- **Files:** `package.json`、`package-lock.json`、`tools/icons.mjs`、`data/icon_map.json`、`assets/icons/game-icons.subset.json`、`src/content/icons.ts`、`README.md`、`FRIEND-GUIDE.md`、`data/ui_text.json`（标题页“图标”一行）、`docs/engine-reference/web/VERSION.md`、`tests/unit/tools/icons.test.ts`。
- **Behaviour:** KTD10。致谢写明 Game-Icons.net、CC BY 3.0 及作者署名（以包内 `info` / 上游说明为准），游戏内、README、朋友说明三处。开工先记录当前 `dist-single/index.html` 体积作基线。
- **Tests:** 子集与重新抽取一致；映射里每个名字存在；`src/` 无整包 import；产物增量 ≤ 300 KB；`offline.spec.ts` 零外网仍全绿。

#### U10. 敌方配色解耦
- **Files:** `src/core/shapes.ts`、`src/content/{palette,render-looks,summon-looks}.ts`、`data/{render_looks,summon_looks}.json`、`src/render/{looks,warnings}.ts`、`src/render/batch/atlas.ts`、`src/render/fx/{things,figures,zones,hazards,bursts,events}.ts`；相关单测。
- **Behaviour:** KTD12 与 BF16 清单**逐项改全**。普通怪与精英：墨黑/深靛紫/炭灰，精英靠浅色或品红描边（不用金）；敌弹：黑紫芯 + 品红体 + 白边；预警、敌区、光环、敌方召唤同属品红/暗紫族；BOSS 纸层同步。主角血条与红心保持。友方与金币颜色不动。devtools 旧 horde 管线不改。
- **Tests:** 数据级配色测试：敌方主体色明度低于阈值或色相落在靛紫区间，敌弹/预警色相落在品红区间，与火球红橙色相间隔不小于约定值（阈值写在测试里）；更新 `summon-looks.test.ts`；`batch-fade` 增加新颜色。截图：满场怪潮 + 敌弹 + 预警，看层级压淡后仍清晰。

#### U11. 87 卡图标与 BOSS 贴纸
- **Files:** `src/ui/paper.ts`（`icon()`、`taped`、`bossFigure`）、`src/ui/screens/{cards,sheets,panels,hud,settlement}.ts`、`src/app/{offers,codex,game-app}.ts`、`src/render/{stage,index}.ts`、`src/render/fx/figures.ts`、`src/devtools/{gallery,fx}`、`data/icon_map.json`、`data/render_looks.json`（流派底色）；更新 `tests/unit/ui/{hud-boss,hud-slots,damage-panel}.test.ts`。
- **Behaviour:** `cardShape` 退役，卡牌一律用图标；姿态页等非卡牌处保留纸形。贴纸链路由 `ShapeName[]` 改传 `{ id, icon, school, name }`。HUD BOSS 牌的剪卡槽悬停或聚焦显示卡名。图鉴未见卡仍显示“？”，不得把图标写进 DOM。
- **Tests:** 87 张名册卡全部有图标且两两不同名、path 不同；`grep cardShape` 无残留；HUD/图鉴/伤害面板/结算单测；E2E 悬停 BOSS 剪卡槽读到卡名。

#### U12. 拾取物剪影
- **Files:** `src/render/batch/{layout,atlas}.ts`、`src/render/fx/things.ts`、`data/icon_map.json`、`tests/unit/render/batch-layout.test.ts`、`tests/integration/polish.spec.ts`。
- **Behaviour:** 炸弹（带引信圆体）、血包（药瓶/医疗十字）、磁铁用图标且**外轮廓**不同（不再共用同一张八角底板）；金币、经验保持。把图集格子清单抽成 `layout.ts` 的纯函数，图集与测试共用（消除 BF15 的复刻）。
- **Tests:** 图集在 `atlas_max_scale` 下仍装得下；浏览器内把四种拾取物栅格化为单色 mask，两两 IoU 低于阈值（沿用 `summon_looks` 的 0.75）。

#### U13. M2 收口
- 同 U8 全套命令（含 `stress`）。附去色截图与产物体积对比。停下交审查。

### M3 — 技能视觉分型与名实相符

#### U14. 攻击外观表与分型渲染
- **Files:** `data/attack_looks.json`、`src/content/attack-looks.ts`、`src/render/fx/{flight,attacks,orbit,zones}.ts`、`src/render/stage.ts`、`tests/unit/content/attack-looks.test.ts`、`tests/unit/render/`。
- **Behaviour:** KTD13。形态至少覆盖：飞剑、锯齿火球、旋转月牙刃、细针、球体、齿轮、光束、电光、弧斩、扇刃、冲击环、地面场、锁敌爆破。飞行纹理按“形态×颜色”预烘焙一次。瞬发按外观调用 `slash/bolt/beam/blast/pulse`，视觉范围与实际命中范围一致。召唤物射弹按来源卡着色。
- **Tests:** 每张攻击卡有显式条目、颜色在调色板且不用敌方色族；解析纯函数（`source` → 卡 → 外观，含起手武器与已剪仍持有卡）；`grep` 无按卡 id 分支。

#### U15. 拖尾与粒子
- **Files:** 新建 `src/render/fx/trails.ts`；`stage.ts`、`attack_looks.json`、`src/devtools/stress/page.ts`、`data/devtools_stress.json`。
- **Behaviour:** `ParticleContainer` 固定容量池，满则丢最旧；容量、寿命、间隔走数据。停绘与减少动态偏好下不产生。压测**新增**一档技能负载（含火球、回旋刃、断罪、点杀），原有档位口径不变。
- **Tests:** 池容量上限、复用、无泄漏单测；`stats()` 暴露拖尾计数。

#### U16. `w_boomerang` 真实折返
- **Files:** `data/cards_precision.json`（`returnDamageScale` 等）、`data/constants.json` 与 `src/content/constants.ts`（`bullets` 下回收半径、最长返程秒数）、`src/game/cards/{behaviour,projectile,runtime,readout}.ts`、`src/game/combat/bullets.ts`、`data/ui_text.json`。
- **Behaviour:** 射程耗尽或穿透用尽时进入返程：清空 `hit`、恢复穿透、每步朝主角当前位置飞；进入回收半径或超时即移除。返程速度须高于主角移速（含移速加成），否则超时兜底。无该字段的弹丸行为不变（I1）。读数字段同步进 `READOUT_FIELD_COVERAGE` 或内部字段表。
- **Tests:** 端到端 `stepRun`：同一敌人去程、返程各扣一次血；仅在返程路径上的敌人也受伤；主角走开后弹体仍追回并消失；伤害记到 `w_boomerang`。

#### U17. `w_fireball` 爆散与灼烧
- **Files:** 同 U16 的链路，加 `burstRadius / burstDamage / burnDamage / burnDuration / burnTick`。
- **Behaviour:** 弹体结束（穿透用尽或射程到头）时在 consume 阶段对半径内造成爆散伤害，并经 `enqueueSpawn` 放一块灼烧区（下一步 Phase 1 落地）。爆散与灼烧伤害在 `makeShooter` 里和 `mark` 一样过 `shotDamage`，时长吃 `durationBonus`。爆散查询放在命中循环**之后**或使用独立缓冲（BF21）。卡面“灼烧”保留并成立。
- **Tests:** `stepRun` 端到端：未被直接命中的邻近敌人掉血；若干秒后灼烧继续掉血；击杀记账正确；与多张区域卡同装时不丢灼烧或按既定规则丢弃（RK5）。

#### U18. `w_verdict` 与 `w_strike` 可视化
- **Files:** `src/game/combat/{events,bullets}.ts`（满层爆裂事件）、`src/render/{stage,index}.ts`、`src/render/fx/{events,attacks}.ts`、`attack_looks.json`、`audio`（如需忽略/配音）。
- **Behaviour:** 断罪：整圈剑弧（与整圆命中区一致，BF19）；敌人头顶按 `marks[source]` 画 1–2 层剑痕（普通怪走批量粒子，数量有上限）；第 3 层触发爆裂。点杀：落点准星 + 竖直光束 + 爆点。数值不改。
- **Tests:** `stepRun` 端到端三次命中后第三次追加 `stackDamage` 且推出事件；事件派发单测；截图。

#### U19. 其余攻击卡名实审计
- **Files:** `data/cards_{melee,barrage,precision}.json`（仅 `text`）、`attack_looks.json`、`production/qa/evidence/skill-fidelity-audit.md`。
- **Behaviour:** KTD14 改四张文案。逐张过全部攻击卡（`slot: attack`）：卡面每个动词（弹跳、穿透、减速、击退、拉扯、清弹、护盾、掉金等）对应到数据字段或代码路径，记入审计表。重点复核 `w_bounce`（靠追踪+穿透实现的“弹跳”）、`w_chain`（多发可能咬同一目标）、`s_boar`、`s_hero`、`s_cerberus`。发现新的不符：能改文字就改文字，需新机制则记表呈报，不擅自加。
- **Tests:** `cards-text-consistency.test.ts` 保持全绿；改前旧句 `grep` 无残留。

#### U20. 终局验收与候选包
- **Steps:** `typecheck → test:unit → balance → build:single → test:e2e → stress`（含新技能档）`→ package`。
- **平衡调整:** 仅改数据，按 RK4；G1–G8 全绿且指纹与 `data/` 一致。
- **Deliverable:** `release/CutSurvivor-v0.1.0-*.html` 及汇总、说明，交 Huangyu 二测。`package` 在 M3 审查 0 阻断并合入 `main` 后执行。

---

## Verification Contract

| 验收示例 | 证据 |
| :--- | :--- |
| AE1 悬停零抽搐 | U1 E2E |
| AE2 无露底、单次绘制、插值、停绘 | U2、U3 单测与 E2E |
| AE3 商人屏外走入、箭头、前 4 分钟可消费 | U5 单测；G5（含早期下限）；到访收入分位 |
| AE4 配色、87 图标、贴纸、炸弹/血包、离线 | U9–U12 测试；去色截图；`offline.spec.ts` |
| AE5 四技能名实相符、压测零回退、出包 | U16–U18 端到端；`stress` JSON；`release/` |
| R13 红线 | `no-hardcoded-constants`、架构边界守卫全绿且未放宽；`card_roster.json` 零 diff |

**每个里程碑出口命令（汇报贴真实输出摘要）：**

```text
npm run typecheck
npm run test:unit
npm run balance
npm run build:single
npm run test:e2e
npm run stress      # Mac 实机、空载；每段都跑
npm run package     # 仅 M3 合入后
```

## Definition of Done

**M1**
- [ ] 悬停命中盒静止；每帧至多一次绘制且有插值；模态停绘且键盘可用；列出的转场路径均不露底。
- [ ] 剪刀光标、商人走入与箭头、剪卡文案按 U4–U6 通过。
- [ ] G1–G8 全绿（含早期经济下限），结余上限仍为 240。
- [ ] 全套命令与压测通过；只读审查阻断级清零。

**M2**
- [ ] BF16 清单全部迁移；87 卡专属图标贯通选卡、商店、HUD、伤害、图鉴、贴纸；拾取剪影可分。
- [ ] 图标子集入库、致谢到位、零外网、体积增量达标。
- [ ] 全套命令与压测通过；只读审查阻断级清零。

**M3**
- [ ] 全部攻击卡有显式外观；火球、回旋刃、断罪、点杀按 U16–U18 通过；审计表完整。
- [ ] G1–G8 全绿；压测零回退；只读审查阻断级清零。
- [ ] 候选单文件包已交 Huangyu 二测。

## Outstanding Questions（不阻塞，按默认执行）

1. `w_frontgun`（名为“前射”）默认只改说明文字（KTD14）。若 Huangyu 要真正朝面向射击，需另调数值并重审探针。
2. `w_thrust`（“长枪突刺”）默认改为突刺气劲表述，不让主角位移。
3. 商人预告期默认用固定倒计时纸签、不指方向（KTD5）。

## Sources

- `docs/brainstorms/2026-12-10-playtest-polish-visual-decoupling-and-skill-fidelity-requirements.md`（origin）
- `docs/plans/2026-12-09-1434-feat-dual-stance-balance-and-friend-package-plan.md`
- `docs/solutions/logic-errors/area-d-batched-horde-macos-fullscreen-and-summon-visual-invariants.md`
- `docs/solutions/logic-errors/area-e-balance-harness-fingerprint-gate-and-offline-packaging-invariants.md`
- `production/qa/evidence/balance/summary.md`
