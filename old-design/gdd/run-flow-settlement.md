# 局流程与结算（Run Flow & Settlement）

> Authoring guidance: .claude/docs/templates/guidance/game-design-document-guide.md (load per-section as you author — do not read entirely).

> 状态：需复审。2026-11-26 按 [设定决定](../decisions-2026-11-26.md) 修订。
> **Creative Director Review (CD-GDD-ALIGN)**: APPROVED 2026-11-24（full review → NEEDS REVISION → 修订 → lean 复审 PASS）
> **Author**: [user + agents]
> **Last Updated**: 2026-11-24
> **Last Verified**: 2026-11-24
> **Implements Pillar**: 支柱 3「放松而公平」、支柱 4「一眼读懂」（状态转移亦支撑支柱 2）

## Summary

局流程与结算是一局游戏的运行时骨架：它是游戏时钟、局状态机、暂停与结算流程的唯一真相源。它拥有一台单调递增、可暂停的游戏时钟 `t`（所有武器/狂暴/商人/密度倒计时读它，禁止墙钟），拥有 `RUN → BOSS_ACTIVE → WON/LOST` 状态机并广播状态与里程碑事件（到达 `T_dead`、玩家/BOSS 死亡），负责结算画面与可归因的死亡回顾，以及一键重开。里程碑数值 `T_dead` 归 #11 剪卡与 BOSS 规则；存款数学归 #14；本文档只定行为与跨系统契约。

> **Quick reference** — Layer: `Core` · Priority: `MVP` · Key deps: `数据与配置加载`

## 0. 2026-11-26 结构改动（与下文冲突时以本节为准）

- 一局 3 层。状态机：`RUN`（本层）→ `BOSS_ACTIVE` →（第 1、2 层）下一层 `RUN` / （第 3 层）`WON`；任意状态可到 `LOST`。新增过层事件（载荷：层号），过层时发放本层赏金。
- `t` 仍是整局单调时钟；另提供本层时间 `layer_t`（进层归零）和层号 `layer`。兽潮、精英、狂暴、赏金提前系数都读 `layer_t`。
- 没有强制召唤：`RUN → BOSS_ACTIVE` 只由玩家走入传送门触发。
- `T_dead` = 420 秒（本层时间），每层至多触发一次狂暴，且只在 `RUN` 状态触发；进入 `BOSS_ACTIVE` 时狂暴终止。
- 结算与重开：只有第 3 层通关或死亡才结算；重开从选角色开始。下文的"存款"指带出局外的金币（`gold-system.md` §3.6），可用于购买角色。
- 下文如仍有单局只打一个 BOSS 的叙述，以本节和 §3 状态转移表为准。

## Overview

局流程与结算是整局游戏的**运行时骨架**：它是游戏时钟、运行状态、暂停和结算流程的唯一真相源。它拥有一台单调递增、可暂停的**游戏时钟**（所有武器冷却、触发上限、狂暴、商人停留、刷怪密度倒计时都读它，暂停时不前进），拥有**局状态机**（`RUN → BOSS_ACTIVE → WON / LOST`），并负责把状态变化和关键时刻（进入 `BOSS_ACTIVE`、到达 `T_dead`、玩家死亡、BOSS 死亡）以逻辑事件的形式对外广播，供剪卡、敌人节奏、BOSS 组合器、金币等系统消费——实现机制（信号总线 / 累加器放哪一帧）归架构 ADR，本文档只定行为。

对玩家而言，它决定了一局的**公平与可归因**：运行计时在 HUD 上一眼可读；升级/商人界面触发的全暂停是安全的（敌人、弹体、所有计时器都停，恢复后继续不重置）；死亡时画面会告诉你是什么打死了你，如果那一招来自某张被剪的卡，会标出是哪张；通关或失败后一键重开。没有这个单一拥有者，每个系统各自维护时钟和状态就会漂移——卡牌系统已经明确要求"所有计时器走局流程的游戏时钟、禁止用墙钟"，本文档就是那份契约的落地处。

## Player Fantasy

你死得明白。

这是 #7 给玩家的核心承诺：每一局结束——无论通关还是倒下——你都能说出为什么。倒下时，失败画面不会只给你一个冰冷的"Game Over"，它会指出是什么打死了你：是哪一类敌人、哪一记伤害；如果那一招是每层 BOSS 使出来的，它还会告诉你这招来自你剪掉的哪一张卡、是你第几次剪的。你点头：对，是我自己剪的那张。代价是你选的，后果你认得——这才是公平。

这份"明白"由另外两层感觉托着，也归本系统保证：战斗里你是放松的，纠结只发生在世界为你冻结的暂停里（计时器停在那一刻，不会偷跑）；而一局的节奏是你能看见、能计算的——HUD 上的计时告诉你现在几分几秒，狂暴是提前预告的里程碑，不是突然跳一档的惊吓。

一句话：#7 不卖力量，卖的是**一局从头到尾都清楚、公平、可归因**。它让支柱 3「放松而公平」不只是口号，而是结算画面上一行你能指认的死因。

> （creative-director 视角已在本轮对话应用：3 个候选 framing 各自锚定具体玩家时刻与原文支柱，无支柱冲突，且每个都写明了对其余设计的要求——本轮选 F1 为主锚点，F2/F3 的要求落入 Detailed Design。）

## Detailed Design

### Core Rules

1. **游戏时钟（game clock）**：#7 拥有一台单调递增、可暂停的游戏时钟，记为 `t`（单位秒，局开始时 = 0）。它是所有游戏内倒计时的**唯一时间源**——武器冷却、触发窗口、触发上限累计、狂暴计时、商人停留、刷怪密度、BOSS 召唤倒计时全部读取 `t`；**禁止任何系统使用墙钟**（card-system L279）。`t` 仅在未暂停时前进，帧率无关（delta 累加，`delta` 必须 `0 ≤ delta ≤ delta_max`，负值/NaN 丢弃，见 Formulas——避免 `t` 倒退或帧卡顿跳档）；暂停恢复后从停止处继续，不重置、不补偿。HUD 展示格式 `mm:ss`，**不 clamp**：BOSS 战中继续计时，显示值恒等于真实 `t`（支柱 4）。
   - **消费者计时器模型（硬契约）**：所有游戏内倒计时一律在 `t` 域存**绝对时刻**（`ready_at = t + cd`，判 `t ≥ ready_at`）；禁止各自维护自减累加器，禁止读引擎 `delta` 推进游戏内计时——只有绝对 `t` 域在暂停下不偷跑。H3 只查「不用墙钟」，不查模型；本条是模型的唯一正确解。
   - **`t` 分发模型（硬契约）**：消费者通过访问器读取 `t`（pull），#7 **不每帧广播** `t` 变化；只有离散事件（状态转移、里程碑）走信号。这避免数十个消费者每帧回调的开销，保证 60fps 下时钟分发不贵。

2. **暂停（pause）**：暂停是正交于局状态的布尔位 `paused`（#7 的跟踪态），**不是独立状态**。
   - 可暂停：`RUN`、`BOSS_ACTIVE`；不可暂停：`WON`、`LOST`（结算态锁定，暂停请求被忽略）。
   - 触发：#10 升级/商人界面打开时 `request_pause(reason)`、关闭时 `request_resume(reason)`；#7 拥有最终决定权。多个暂停请求用**引用计数 / 按 reason 匹配的集合**跟踪（不是 FIFO 队列）：`resumed` 仅在计数归零时广播一次，因此乱序恢复（A开 B开 B关 A关）也能正确恢复（H9、H19 覆盖）。
   - **冻结机制（硬契约，不是 ADR 选项）**：真正的世界冻结必须通过引擎的 `Time.timeScale = 0` 实现，且只由 #7 一处设置和恢复——自定义 `paused` 布尔本身停不了任何东西，每系统手写 `if (paused) return` 会漂移（正是本文档要避免的反模式）。注意 `timeScale = 0` 只让 `FixedUpdate`、缩放时间和按缩放时间走的动画与协程停下，`Update`/`LateUpdate` 仍每帧调用：游戏逻辑只读 #7 的 `t` 和缩放时间；升级/商人/HUD 遮罩与暂停标记用 `unscaledDeltaTime`（暂停时仍交互/渲染）。`paused` 布尔保留作 #7 的跟踪态与对外查询，实际冻结以 `Time.timeScale` 为准。哪些系统用非缩放时间的完整清单归架构 ADR，但「必须用引擎全局时间冻结」是设计约束，不可改成 per-system 门控。
   - 效果：`t` 停止；敌人 AI、弹体、武器冷却与触发、狂暴/商人/召唤倒计时全部停止；恢复后继续不重置。

3. **局状态机**：状态集合 `{ RUN, BOSS_ACTIVE, WON, LOST }`，#7 是唯一真相源。`PAUSED` 非状态。详见下节。

4. **结算（settlement）**：进入 `WON` 或 `LOST` 即触发：锁定状态（不可暂停/行动）、展示结算画面、触发存款金额计算（规则归 #14，#7 只负责触发与展示流程）、提供「一键重开」。WON 与 LOST 屏**都**展示「本局剪卡记录」（`cut_index` → 卡名/图标，致死那张高亮），支撑支柱 2 与多卡归因；失败画面额外展示死亡回顾。

5. **死亡回顾（death recap）**：仅 `LOST` 展示，目标是**每一次死亡都可归因到一个选择**（支柱 3），不仅是 BOSS 击杀。MVP 必含字段：
   - `killer`：击杀者的**本地化展示名称**（不是内部 id）；`damage_source`：伤害来源类型，取固定枚举并映射到玩家可读文案（如 `boss_behavior` / `enemy_contact` / `enemy_projectile` / `dot` / `hazard`）。
   - `death_t`：死亡时刻的 `t`（`mm:ss`）；`phase`：死亡时所处阶段（`normal` / `berserk`（t ≥ T_dead）/ `boss_active`）。
   - `last_cut`：最近一张被剪卡的名称（若本局剪过卡），给出「最后一次取舍」锚点。
   - 若致命伤害来自 **BOSS 行为版**：附加 `source_card`（被剪卡名称，与剪卡界面显示名一致）与 `cut_index`（本局第几次剪）；`cut_index` 配合本局剪卡记录才可读，不单独裸显。若致命伤害来自 BOSS **基础（非剪卡）行为**：标注「BOSS 基础攻击」，不显示来源卡。
   - **同时死亡（BOSS 与玩家同 tick 双亡 → LOST）**：回顾加一行明示「与 BOSS 同归于尽，判失败」，并抑制 `entered_won` 的视觉与音效（只播 LOST 反馈），避免画面自相矛盾；胜负区分必须有非颜色信号（见 Visual/Audio）。
   - **killer 解析下限（对 #6 的契约要求）**：致命一击必须能解析到仍可读的来源——残留弹体归到原发射者、DoT 归到施加者、屏外伤害归到发射实体；禁止归因到玩家无法识别的来源。#6 须定义「哪一击算致命一击」（取致死溢出量最大的一击），保证归因可信，而非指向一发没注意到的流弹。
   - 数据契约：致命一击字段随玩家「最终死亡」事件一并携带；`source_card`/`cut_index` 由 #13 附加，`killer`/`damage_source`/`death_t`/`phase` 由 #6/#7 附加。#7 只消费不生产；字段缺失时降级（Edge #6）不崩溃。

6. **重开（restart）**：结算画面「一键重开」→ 销毁当前 run、新建 run：`t=0`、`t_prev=0`、状态 `RUN`、`paused=false`、剪卡与召唤标记清零、里程碑锁存（`t_dead_fired`）复位、`pending_transition`（待转移标记）清空、暂停引用计数归零、新随机种子（上一局不可复现）。不经过任何中间状态。
   - **生命周期与泄漏安全**：#7（时钟+状态机+事件源）若为跨场景常驻对象（`DontDestroyOnLoad`），上述每个内部字段都必须显式复位（H15、H18 覆盖）；若为 run 场景内的对象，销毁重建即自动归零。具体选型归架构 ADR，但「重开无跨 run 泄漏」是设计契约。

7. **逻辑事件（对外广播）**：实现机制（信号总线/直接信号）归架构 ADR，此处只定义事件、时机与载荷：
   - `run_started`（新 run 开始，`t=0`）
   - `entered_run` / `entered_boss_active` / `entered_won` / `entered_lost`（载荷 `prev_state`）
   - `state_changed`（载荷 `prev_state, new_state`，与分项事件并存）
   - `t_dead_reached`（`t` 首次越过本层 420s，载荷 `t`）
   - `paused` / `resumed`（载荷 `reason`）
   - `run_settled`（结算启动，载荷 `result, t`）
   - **发射顺序（硬契约）**：同一状态变化先广播 `state_changed(prev, new)`，再广播对应的 `entered_<new>`；`run_settled` 在 `entered_won`/`entered_lost` 之后广播。同一求值步内，所有里程碑事件（`t_dead_reached`）先于该步的状态转移落地——见 Formulas「单 tick 跨多阈值」。

### States and Transitions

| State | 含义 | 可暂停 | 时钟前进 |
|-------|------|--------|----------|
| `RUN` | 刷怪/升级/剪卡阶段 | 是 | 未暂停时是 |
| `BOSS_ACTIVE` | BOSS 战阶段 | 是 | 未暂停时是 |
| `WON` | 通关结算 | 否 | 否 |
| `LOST` | 失败结算 | 否 | 否 |

合法转移（穷尽）：

| From | To | 触发条件 | 备注 |
|------|----|----------|------|
| （启动/新建 run） | `RUN` | 游戏启动或一键重开新建 run | 首局进入，无 `prev_state` |
| `RUN` | `BOSS_ACTIVE` | 玩家走入传送门 | 召唤时机归 cut-boss / boss-composer；#7 做转移并广播 |
| `RUN` | `LOST` | 玩家 HP ≤ 0（复活耗尽后） | 复活机制归 #6 |
| `BOSS_ACTIVE` | `WON` | 最后一层 BOSS HP ≤ 0 | 层数是配置项 |
| `BOSS_ACTIVE` | `RUN` | 非最后一层 BOSS HP ≤ 0 | 过层：发赏金、自动收取经验和金币、清空敌人、回复缺失生命的 50%、`layer_t` 归零、`layer + 1`，广播 `layer_advanced` |
| `BOSS_ACTIVE` | `LOST` | 玩家 HP ≤ 0（复活耗尽后） | |
| `BOSS_ACTIVE` | `LOST` | 同一求值步内 BOSS HP ≤0 **且** 玩家 HP ≤0（复活耗尽后） | 同时死亡判失败（cut-boss 规则）；集中求值，见下 |
| `WON` | 新 run `RUN` | 点击「一键重开」 | 非状态机内转移，是 run 重建 |
| `LOST` | 新 run `RUN` | 点击「一键重开」 | 同上 |

明确禁止的转移：`WON`/`LOST` → 任何在玩状态（只能重开重建）；`RUN` → `WON`（未打 BOSS 不能通关）；`BOSS_ACTIVE` → 同一层的 `RUN`（只有过层才回到 `RUN`）；任何 → `PAUSED`（非状态）。

**死亡求值集中化（硬契约）**：玩家/BOSS 的死亡判定必须在同一求值步、伤害结算之后、由单一求值点按固定顺序集中裁决（先玩家、后 BOSS：玩家死则直接 `LOST`，不再判 `WON`）。禁止各对象散落发死亡信号再由 #7 订阅——各脚本 `FixedUpdate` 的执行顺序不可依赖（reparent 即破），会让同时死亡判定退化为竞态，破坏 H7。

### Interactions with Other Systems

| 系统 | 方向 | 契约 |
|------|------|------|
| #2 数据与配置加载 | ↑ 上游（无 GDD，provisional） | #7 期望 run 级常量在 run 开始时已加载（`T_dead` 实际由 cut-boss 定义、存 registry）；#2 ADR 落地前标 provisional。 |
| #6 玩家角色与操控 | ↑↓（无 GDD，provisional） | #7 消费：玩家「最终死亡」事件 + 致命一击字段（`killer` 本地化名、`damage_source` 枚举、`death_t`、`phase`，以及 #6 定义的「致命一击」选取规则：取致死溢出量最大的一击 + 残留弹体/DoT/屏外伤害的 killer 解析下限）；#7 提供：`paused`（玩家移动在暂停时冻结，走 `Time.timeScale` 冻结）、`t`。所需字段在 #6 GDD 落地前为契约要求。 |
| #9 卡牌系统 | ↓ 下游 | #7 提供：`t`（全部武器计时器读它）、`paused`（计时器随暂停冻结）。card-system L279 硬要求：走游戏时钟、禁止墙钟。 |
| #10 升级与选卡 | ↓ 下游 | #7 提供：`request_pause`/`request_resume` API、暂停引用计数语义（乱序恢复仍正确）；消费：无。约定：`boss_active` 在下一次暂停关闭后才落地（upgrade-card-select L99）——即若 RUN→BOSS_ACTIVE 与一次暂停并发，转移在 `resumed` 时执行。 |
| #11 剪卡与 BOSS 规则 | ↓ 下游 + 归属边界 | #7 提供：状态事件、`t_dead_reached`；#11 拥有：`T_dead` 数值、剪卡规则、召唤触发。**#7 是状态机权威源**；cut-boss L59-66 散文降为指向本文的摘要（本轮不修改 cut-boss，留给 review-all-gdds / propagate）。转移条件与 cut-boss AC #8/#9 一致。 |
| #12 敌人与刷怪节奏 | ↓ 下游 | #7 提供：`t`（密度曲线输入）、`t_dead_reached`（狂暴起点）、`entered_boss_active`（狂暴终止）、`layer_advanced`（过层清场）。进入 `BOSS_ACTIVE` 时，场上已有敌人/弹体 MVP **不自动清除**（是否淡出由 #12 决定），期间死亡仍按标准 `killer`/`damage_source` 归因夹杀；普通敌人照常刷新（cut-boss L63）。 |
| #13 BOSS 组合器 | ↓ 下游 | #7 提供：`entered_boss_active`（开战触发）、状态；#7 消费：BOSS 死亡事件（→`WON`）。契约：BOSS 行为版造成的致命伤害必须附加 `source_card` + `cut_index`，供死亡回顾归因。 |
| #14 金币与商人 | ↓ 下游 | #7 提供：`run_settled`（触发存款计算与结算展示）、`t_dead_reached`（赏金提前系数在 `T_dead` 截止，gold-system L79）。存款数学归 #14。 |
| #18 HUD（UX 规格，未写） | ↓ 下游（provisional） | #7 提供：`t`、当前状态、`paused`；HUD 展示 `mm:ss` 计时与状态指示。等 #18 UX 规格落地后细化。 |

> （specialist 视角已在本轮对话应用：systems-designer 穷尽状态转移并标出非法转移/暂停非状态；gameplay-programmer 指出「暂停可行不贵」取决于 push/pull 与计时器模型，已在本文钉死绝对 `t` 域 + 拉取式 `t` 访问（离散事件才走信号），并把冻结机制约束为 `Time.timeScale`（原评审基于 Godot，2026-11-26 换到 Unity 后按冻结机制一节改写），Core 域已核对。）

## Formulas

本系统定义的数值规则很薄——所有有意义的常量（`T_dead`）由 #11 剪卡与 BOSS 规则定义并登记在 `design/registry/entities.yaml`，#7 只引用、不重定义。

- **游戏时钟 `t`**：
  - 初始：`t = 0`、`t_prev = 0`（run 开始 / 重开时）。
  - 演化：每个未暂停的 tick，`t ← t + delta`（`delta` 为该步经过的游戏时间，帧率无关）。暂停时 `t` 不变；恢复后从停止处继续，不补偿。
  - **delta 钳制（硬契约）**：`delta` 必须满足 `0 ≤ delta ≤ delta_max`（`delta_max` 归 ADR 定初值，建议单物理步上限）；`delta < 0` 或非有限值（NaN/Inf）的步丢弃，`t` 不变。这保证 `t` 单调不减，且帧卡顿/切后台不会让 `t` 一次跳越多个里程碑（支柱 3「不突然跳一档」）。
  - 单调性：单局内 `t` 单调不减；跨 run 不延续（重开归零）。本层时间 `layer_t` 同样按 `delta` 累加，过层归零。
- **里程碑事件（各触发一次）**：
  - `t_dead_reached`：状态为 `RUN` 且 `layer_t` 首次越过 `T_dead`（420 秒，source: cut-boss）时触发；每层至多一次，过层复位。同一步里玩家进门时进门优先，不触发。
  - 判定方式：记录上一 tick 的 `t_prev`，事件在 `layer_t_prev < threshold ≤ layer_t` 时触发——因此暂停期间（`t` 不前进）不会触发，恢复后越过仍会触发一次，不丢不重。已触发的阈值由锁存（`t_dead_fired`）保证不再重复触发；重开时锁存复位（H18）。
- **计时展示**：HUD 显示 `mm:ss` = `floor(t/60)` 与 `floor(t mod 60)`，各补零到两位；**不 clamp**，`t` 超过 900 后继续显示（15:00、15:01…），显示值恒等于真实 `t`。

> 注：`T_dead` 的数值与调优属 #11；#7 只负责在 `t` 到达时广播事件。存款金额的计算公式属 #14 金币与商人，不在此处。`delta_max` 与时钟累加器放 `FixedUpdate` 的具体实现归架构 ADR，但「delta 钳制」「绝对 t 域计时器」「`Time.timeScale` 冻结」是设计约束，不是 ADR 可选项。

## Edge Cases

| # | 边界 | 预期行为 |
|---|------|----------|
| 1 | 同一求值步内 BOSS HP≤0 且玩家 HP≤0（同时死亡） | 判 `LOST`（cut-boss 规则）。求值顺序：先判定玩家死亡→玩家死则直接 `LOST`，不再判定 `WON`，保证同时死亡失败。 |
| 2 | 暂停期间本应越过 `T_dead` | 暂停时 `t`、`layer_t` 不前进，里程碑不触发；恢复后越过时触发一次。 |
| 3 | 走入传送门的同一步有升级触发 | 进门立即生效（快照、禁剪、转入 `BOSS_ACTIVE`），随后升级界面照常暂停弹出。 |
| 4 | 重开时仍有未处理的暂停请求 | 重开销毁 run，所有暂停请求清空，新 run 从 `paused=false`、`t=0` 开始。 |
| 5 | `BOSS_ACTIVE` 中玩家与 BOSS 同 tick 双双死亡 | = 同时死亡 → `LOST`（同 #1）。 |
| 6 | 致命一击来自 BOSS 行为版但缺少 `source_card`/`cut_index`（#13 未附加） | 死亡回顾降级：只显示 `killer` + `damage_source`，不显示来源卡；不崩溃。属 provisional 契约，#13 落地后保证字段齐全。 |
| 7 | `WON`/`LOST` 结算态下收到 `request_pause` | 忽略，状态保持结算锁定。 |
| 8 | 连续快速点击重开 | 每次重开均新建独立 run，`t=0`；上一 run 的事件与状态不泄漏到新 run。 |
| 9 | 玩家在 `RUN` 中死亡但触发了复活（#6 机制） | 不转移到 `LOST`；只有复活耗尽后玩家 HP≤0 才 `LOST`。复活机制归 #6，#7 只响应「最终死亡」事件。 |
| 10 | 致命一击来自残留弹体 / DoT / 屏外伤害 | `killer` 解析到原发射者 / 施加者（#6 契约），归因面板仍显示可读来源，不崩溃；禁止归因到无主伤害。 |
| 11 | BOSS 战中 `layer_t` 越过 `T_dead` | 不触发狂暴。 |
| 12 | 单 tick `delta` 为负或极大（帧卡顿 / 切后台 / OS 挂起） | 负 delta / 非有限值丢弃，`t` 不变；超 `delta_max` 的步钳制到 `delta_max`，`t` 不跳档；若钳制后仍在单 tick 跨双阈值，按 Formulas 升序规则处理（H17）。 |

> （systems-designer 视角已应用：每条边界都给出确定的预期行为与求值顺序，无含糊分支。）

## Dependencies

### Upstream（本系统消费）
| 系统 | 强度 | 内容 | 状态 |
|------|------|------|------|
| #2 数据与配置加载 | 硬 | run 级常量在 run 开始时已加载就绪 | provisional（无 GDD，待 ADR） |
| #6 玩家角色与操控 | 硬 | 玩家「最终死亡」事件 + 致命一击字段（`killer` 本地化名、`damage_source` 枚举、`death_t`、`phase`，及「致命一击」选取与 killer 解析规则） | provisional（#6 无 GDD；本文档为契约要求方） |

### Downstream（消费本系统）
| 系统 | 强度 | 消费内容 |
|------|------|----------|
| #9 卡牌系统 | 硬 | 游戏时钟 `t`、`paused` |
| #10 升级与选卡 | 硬 | `request_pause`/`request_resume` API、暂停引用计数语义（乱序恢复仍正确） |
| #11 剪卡与 BOSS 规则 | 硬 | 状态事件、`t_dead_reached` |
| #12 敌人与刷怪节奏 | 硬 | `t`、`t_dead_reached`、`entered_boss_active` |
| #13 BOSS 组合器 | 硬 | `entered_boss_active`、状态；BOSS 死亡事件 → 本系统 |
| #14 金币与商人 | 软 | `run_settled`、`t_dead_reached` |
| #18 HUD（UX 规格） | 软 | `t`、状态、`paused` |

### Circular / 归属边界（关键）
与 #11 剪卡与 BOSS 规则存在**双向引用**：#11 定义 `T_dead` 数值与剪卡/召唤规则；#7 拥有状态机与计时、在阈值到达时广播事件。此前状态机散文写在 cut-boss.md L59-66，现**正式归属 #7 为权威源**；cut-boss.md 保留数值与剪卡规则，其 L59-66 应降为指向本文的摘要。

- **本轮不修改 cut-boss.md**（不改动已 Approved 文档正文）；该对齐记入 Cross-References / Open Questions，留待 `/review-all-gdds` 或 `/propagate-design-change`。#7 的转移条件已与 cut-boss AC #8/#9 逐字对齐，无矛盾。

### Conflicting Facts
无功能冲突。`T_dead=420` 直接引用 registry（source: cut-boss），状态集合与转移与 cut-boss L59-66 一致。一处措辞张力（非运行时冲突）：cut-boss L65 写「`LOST`：任意状态下玩家生命归零」宽于 #7 转移表（仅 `RUN`/`BOSS_ACTIVE`→`LOST`，结算态已锁模拟不会再死），将在 OQ#1 对齐时把 cut-boss 收窄为「在玩状态」。

## Tuning Knobs

本系统几乎没有独立的数值旋钮——核心常量 `T_dead` 归 #11，存款数学归 #14。#7 自身：

| 旋钮 | 类型 | 当前值 | 归属 |
|------|------|--------|------|
| 计时展示格式 | 表现偏好 | `mm:ss`，不 clamp | #7（非平衡旋钮） |
| 暂停策略 | 锁定行为 | 引用计数归零才 `resumed`；冻结走 `Time.timeScale` + 非缩放时间清单 | #7（不调，硬契约） |
| `delta_max`（单步 delta 上限） | 稳定性常量 | 待 ADR 定初值（建议单物理步上限） | #7（设计约束：必须钳制） |
| 消费者计时器模型 | 锁定行为 | 绝对 `t` 域（`ready_at = t + cd`） | #7（不调，硬契约） |
| `T_dead` | 平衡常量 | 420s（每层） | **#11**（registry） |
| 时钟累加器位置 / 事件总线 / #7 生命周期 / 非缩放时间清单 | 实现选项 | — | **`/create-architecture` ADR**（注意：`Time.timeScale` 冻结 / 绝对 `t` 域 / `delta` 钳制是设计约束，不是 ADR 选项） |

> 实现层选项（`Update` vs `FixedUpdate`、固定步长、信号总线）不作为设计旋钮，归架构 ADR。

## Visual/Audio Requirements

> `design/art/art-bible.md` 已存在，引用其第 1–4 节原则（P2 色温即阵营、§2 情绪表、§3.3 UI 形语法、§4.2 语义色）。#7 不拥有美术外观，只定义**在哪个事件触发哪档反馈**；具体画面归 art-bible，音效归 #20 音频 GDD。

| #7 事件 | 视觉反馈（触发 art-bible §2 对应行） | 音效（#20 实现，#7 定义需要） |
|---------|--------------------------------------|-------------------------------|
| `entered_boss_active` | 地面向暖黑偏移 `#14110F`，BOSS 周围暖色光环（§2 BOSS战行） | 短促压迫/下行 stinger |
| `entered_won` | 暖色退去→冷白 + 淡金主导，碎片反向飞回拼成冷色图案（§2 胜利行） | 缓慢上扬胜利音 |
| `entered_lost` | 去饱和近灰度，细白裁切线横过画面剪为两半、下半滑出；重开按钮最亮（§2 失败行） | 低沉终止音 |
| `t_dead_reached`（本层 7:00 狂暴） | 暖红暗角呼吸变慢变深，不加新元素（§2 局中压力·狂暴期） | 一记低频提示音（不刺耳、不跳档，支柱3） |
| `paused` / `resumed` | 画面压暗至 ~30% 冻结 / 解冻（§2 升级与剪卡界面行） | 轻微定格音 |

- 死亡回顾面板与结算面板遵循 §3.3 UI 形语法：直角矩形 + 45° 斜切角，**不用圆角、不用圆形按钮**。
- 归因信息**不单靠颜色传达**（P2 + 可达性）：killer/来源卡用文字 + 轮廓图标，不仅靠暖色/冷色区分。
- **同时死亡 → LOST**：只触发 `entered_lost` 的视觉/音效，**抑制 `entered_won`**（不播碎片飞回、不播胜利音），避免画面自相矛盾；死亡回顾叠加「与 BOSS 同归于尽，判失败」。
- **胜负区分不单靠颜色**（可达性，覆盖色盲）：`WON`/`LOST` 结算必须有立即可见的非颜色信号——大字号结果标题（胜/败文字）+ 区别图标，在裁切线动画期间也不被遮挡。

## Game Feel

- **暂停即时**：升级/商人界面弹出必须在感知上瞬时冻结，不能"滑一帧再停"（否则卡-system 计时器与敌人位置会错位）。这是对暂停机制的**硬约束**（必须在仿真 tick 之前生效——`Time.timeScale` 在输入处理阶段置位），不是留给 ADR 的开放选项；若 ADR 选 per-system 门控，`Update` 树序会导致一帧滑动，违反本条。
- **计时稳定**：HUD `mm:ss` 位数固定、不抖动、不随帧率闪烁（支柱 4 一眼读懂）。
- **死因即时**：失败后死亡回顾立刻可见，不要求玩家先看完一段长动画——"死得明白"需要即时反馈。裁切线动画与回顾面板并行，面板立即可读、不被动画遮挡。
- **重开干净**：一键重开后 `t` 从 `00:00` 干净起跳，上一局的暗角/碎片残影不残留到新 run。

## UI Requirements

> 详细布局归 #18 HUD 与 #19 界面规格（未写）；本节只定 #7 必须暴露的数据与必含元素。

- **HUD 计时**：常驻显示 `t` 的 `mm:ss`，位置醒目，位数固定；不 clamp（见 Formulas）。结算屏打开后 HUD 计时与状态指示**隐藏或置灰**（不再显示已无意义的 `RUN`/`BOSS_ACTIVE`）。
- **状态指示**：`RUN` / `BOSS_ACTIVE` 对玩家可见（art-bible §2 已用色温表达，HUD 可叠加文字/边框辅助）。
- **暂停指示**：只要存在未恢复的暂停请求，就持续显示**显式「已暂停」文字标记**——不仅靠模态界面本身（升级界面开着也算，但非可见来源持有时也必须有文字），避免玩家误以为敌人不动是 bug。
- **结算画面**（WON / LOST 各一屏）必含：结果标题（胜/败文字 + 图标，不单靠颜色）、**本局剪卡记录**（`cut_index` → 卡名/图标，致死那张高亮）、**存款金额**（数值由 #14 提供）、**一键重开**按钮（失败屏上此按钮为最亮元素，art-bible §2）。重开按钮必须**键盘可达**（可聚焦 + 可触发），不依赖鼠标（art-bible §7b 手柄不在范围）。
- **死亡回顾面板**（仅 LOST）：渲染 `killer`、`damage_source`、`death_t`、`phase`、`last_cut`，以及 BOSS 行为版致死时的 `source_card`/`cut_index`（H13/H14/H22）；遵循 §3.3 形语法与可达性。

## Cross-References

**引用的 GDD 与文档：**
- `design/gdd/game-concept.md` — 支柱（3 放松而公平、4 一眼读懂）。
- `design/gdd/cut-boss.md` — 状态机散文（L59-66）、`T_dead` 定义、AC #8/#9。**归属边界待对齐**（见下）。
- `design/gdd/card-system.md` — L86/L259/L279：全部计时器走局流程游戏时钟、禁止墙钟。
- `design/gdd/upgrade-card-select.md` — L47-52/L99/L186：全暂停语义、`boss_active` 在暂停关闭后落地、暂停串行。
- `design/gdd/enemies-rhythm.md` — 消费 `t`、`t_dead_reached`、`entered_boss_active`；其 §3.7 要求结算页显示本局回血 / 吸铁石 / 清屏炸弹各捡了几个（AC 16）。
- `design/gdd/boss-composer.md` — 消费召唤时机；需对 BOSS 行为版致命伤害附加 `source_card`/`cut_index`。
- `design/gdd/gold-system.md` — L79 赏金系数在 `T_dead` 截止；结算存款计算。
- `design/registry/entities.yaml` — `T_dead`=420（source: cut-boss）。
- `design/art/art-bible.md` — §2 情绪表、§3.3 UI 形、§4.2 语义色。
- `docs/engine-reference/unity/VERSION.md` — 引擎 6.6；本文的引擎写法是 2026-11-26 换引擎时改写的，尚未复审。

**待处理的对齐动作：** `cut-boss.md` L59-66 状态机散文应降为指向本文的摘要（#7 为权威源）。本轮不修改 cut-boss，留待 `/review-all-gdds` 或 `/propagate-design-change`。

## Acceptance Criteria

| # | Given | When | Then | 验证 |
|---|-------|------|------|------|
| H1 | 一局 `RUN` 且未暂停 | 经过一个游戏 tick | `t` 增加该 tick 的 `delta`（帧率无关） | Test |
| H2 | 一局处于暂停（`paused=true`） | 经过任意多个 tick | `t` 不变，恢复后从停止值继续，不补偿 | Test |
| H3 | 代码库中任意游戏内计时器（武器冷却/触发/狂暴/商人/密度/召唤） | 检查其时间源 | 读取 `t`，不读取墙钟（`OS`/`Time` 实时） | 脚本化静态检查（CI 回归守卫 + 人工抽查）；见 H23 |
| H4 | 状态 `RUN`，玩家走入 BOSS 传送门 | 转移求值 | 状态变 `BOSS_ACTIVE`，广播 `entered_boss_active`（`prev_state=RUN`） | Test |
| H6 | 状态 `BOSS_ACTIVE`，BOSS HP 归零（玩家存活） | 转移求值 | 最后一层：变 `WON`，广播 `entered_won` 与 `run_settled`；否则回到 `RUN`、`layer + 1`、广播 `layer_advanced` | Test + UI 截图 |
| H7 | 状态 `BOSS_ACTIVE`，**同一求值步内** BOSS HP≤0 且玩家 HP≤0 | 集中求值（伤害结算后、单一求值点） | 状态变 `LOST`（不是 `WON`），同时死亡判失败 | Test |
| H8 | 状态 `WON` 或 `LOST` | 收到 `request_pause` | `paused` 保持 false，状态不变（请求被忽略） | Test |
| H9 | 存在两个交叠的暂停请求（A 开、B 开、A 关、B 关） | 依次恢复 | `resumed` 仅在最后一个恢复（B 关）后广播一次 | Test |
| H10 | `RUN` 中 `layer_t` 从下方越过 420s | 后续 tick | `t_dead_reached` 恰好触发一次 | Test |
| H11 | 暂停前 `layer_t` 刚低于 420 | 暂停期间推进任意 tick；恢复后越过 420 | 暂停中不触发；恢复后触发一次 | Test |
| H12 | `RUN→BOSS_ACTIVE` 条件在暂停打开期间满足 | 暂停关闭（`resumed`） | 状态转移在 `resumed` 落地并广播，不在暂停中执行 | Test |
| H13 | 玩家被 BOSS 行为版击杀，致命伤害携带 `source_card`+`cut_index` | 失败结算的死亡回顾渲染 | 回顾数据模型含 `killer`、`damage_source`、`death_t`、`phase`、`last_cut`、`source_card`、`cut_index`，值与致命一击载荷一致 | Test + UI 截图 |
| H14 | 玩家被 BOSS 击杀但致命伤害缺少 `source_card` | 死亡回顾渲染 | 仅显示 `killer`+`damage_source`，不崩溃 | Test |
| H15 | 状态 `WON` 或 `LOST` | 玩家点击「一键重开」 | 新建 run：`t=0`、`t_prev=0`、状态 `RUN`、`paused=false`、剪卡/召唤标记清零、`t_dead_fired` 复位、`pending_transition` 清空、暂停引用计数归零 | Test |
| H16 | 状态 `WON`/`LOST` 结算锁定已生效；记录输入前的 `t`、局状态、事件总线计数 `N_before`，并快照全部敌人/弹体位置 | 依次注入攻击、移动、技能输入，各推进 3 个 tick | `t` 不变；局状态不变；事件总线新增事件数 == 0（无伤害/生成/状态转移/`entered_*`/`run_settled`）；敌人与弹体位置与输入前快照逐位相等（无实体时自动满足） | Test（集成：事件计数增量==0 + 位置快照相等） |
| H17 | `RUN`、`layer_t` 将在本步越过 420 且玩家本步走入传送门 | 单步求值 | 转入 `BOSS_ACTIVE`，不触发 `t_dead_reached` | Test |
| H18 | 上一层或上一局已触发 `t_dead_reached` | 过层或重开后推过 420 | 锁存已复位，再次触发一次 | Test |
| H19 | 两个交叠暂停请求（A 开、B 开） | 先恢复 B、再恢复 A（乱序） | `resumed` 仅在 A 恢复（计数归零）后广播一次；B 恢复时不广播 | Test |
| H20 | 状态 `BOSS_ACTIVE`，同一求值步 BOSS HP≤0 且玩家 HP≤0 | 集中求值 → `LOST` | 仅触发 `entered_lost` 视觉/音效，`entered_won` 被抑制；死亡回顾显示「与 BOSS 同归于尽，判失败」 | Test + UI 截图 |
| H21 | 结算屏 `WON`/`LOST` 渲染完成 | 检查结果展示元素 | 结果可由文字标题（胜/败）+ 图标区分，不单靠色温/颜色 | Test（UI 截图 + DOM/节点断言） |
| H22 | 玩家在 `RUN` 被普通敌人击杀（非 BOSS） | 死亡回顾渲染 | 显示 `killer`（本地化名）、`damage_source`（可读文案）、`death_t`、`phase`、`last_cut`；不显示 `source_card` | Test + UI 截图 |
| H23 | 全部游戏内计时器源文件清单 | 运行静态检查 `check_timer_model` | 无自减倒计时累加器；时间判定均为 `t >= ready_at` 形式；非游戏性墙钟读取在白名单内 | 脚本化静态检查（CI 回归守卫） |
| H24 | 结算屏渲染完成 | 用键盘 Tab/方向键导航 + 触发 | 「一键重开」按钮可被键盘聚焦并触发（不依赖鼠标） | Test（UI 交互） |
| H25 | 玩家死亡、状态进入 `LOST` | 死亡后经过 1 秒 | 死亡回顾面板已可见，且 `killer` 字段已渲染（即时反馈，不等长动画） | Test（UI 时序断言） |

> （qa-lead 视角已应用：H1/H2/H4–H25 可在运行时中证伪；H3/H23 仅可在代码审查/静态检查中证伪，须配脚本化静态守卫作回归。H16 已钉死可观察量；H25 为体验类 AC，对应 Game Feel「死因即时」。）

## Open Questions

1. **cut-boss L59-66 对齐**：状态机归属已转移到本文，何时/由谁把 cut-boss 散文降为摘要？（`/review-all-gdds` 或 `/propagate-design-change`）
2. **上游契约待确认**：#2 数据加载、#6 玩家角色与操控尚无 GDD；本文对其要求（run 常量就绪、致命一击携带 `killer`/`damage_source`）在其 GDD 落地时需确认或修订。
3. **实现选项归 ADR**：时钟累加器放 `Update` 还是 `FixedUpdate`、是否固定步长、事件总线用 C# event 还是自研——归 `/create-architecture`。
4. **同种子重开**：本轮决定 MVP 用新随机种子、上一局不可复现；是否在 Alpha 引入可复现重开，待定。
5. **#21 菜单暂停**：菜单暂停是否复用同一 `request_pause` API？（#21 落地时定。）
