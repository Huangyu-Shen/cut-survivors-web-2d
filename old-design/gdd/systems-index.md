# Systems Index: Cut Survivor

> **Status**: Draft
> **Created**: 2026-11-20
> **Last Updated**: 2026-11-20（已按 CD-SYSTEMS 意见修订）
> **Source Concept**: design/gdd/game-concept.md

---

## Overview

Cut Survivor 是一个 solo、第一个作品的 2D 俯视角割草肉鸽，核心钩子是"剪卡"：升级时把三选一里的一张卡永久移出卡池，它的行为版会变成每层 BOSS 的招式。机械范围因此围绕两条线展开：一条是常规的 survivors-like 循环（移动、自动攻击、敌人潮、经验、升级选卡），另一条是把"被剪的东西"一路接到每层 BOSS 的链路（剪卡规则、卡牌生命周期、BOSS 组合器、碎片的视觉表达）。局内金币与商人作为简化的第三条线，给取舍增加一点经济张力；局外解锁（只解锁新卡和新角色）进首版。

本索引共 **21 个系统**，按制作人建议把原先的 31 个细分系统合并，使一份 GDD 覆盖若干紧耦合机制；纯技术基础（输入映射、数据加载、实体池、调试工具、本地化键规则）不写 GDD，写进架构文档和 ADR。每个系统与支柱的关系如下：

- **属性与战斗、卡牌系统、升级与选卡、敌人与刷怪节奏、玩家角色与操控**构成常规循环，直接服务支柱 1「每分钟都看得见自己更强」和支柱 3「放松而公平」（死亡可归因、压力渐进）。
- **剪卡与 BOSS 规则、BOSS 组合器与召唤、反馈与特效（含剪卡视觉）**是钩子，服务支柱 2「剪掉的东西会回来找你」：后果要在 BOSS 战之前就能感觉到。
- **金币与商人**为取舍加一点经济张力，MVP 只做固定位置商人加 3 个商品；债务和 BOSS 战金币机制推迟。
- **HUD、升级剪卡商人界面**服务支柱 4「一眼读懂」，按 `full` 档以 UX 规格（`design/ux/`）而不是 GDD 来写。
- **音频、菜单设置与存档、本地化**是商业版必需项：MVP 做薄版本，完整版留在 Vertical Slice，这样第 6 个月的范围决策点上，砍掉 Tier 2 之后仍能交出可上架的版本。
- **精英、局外成长**属于 Alpha（第 2 层，有条件才做）。

**关系分析**：属性与战斗（5）、卡牌系统（9）、剪卡与 BOSS 规则（11）是三个瓶颈，几乎所有玩法系统都读它们。BOSS 组合器与召唤（13）是最高风险项，它的难点不在代码而在内容量：MVP 卡池有多大，BOSS 招式脚本就有多少个。

---

## Systems Enumeration

| # | System Name | Category | Priority | Status | Design Doc | Depends On |
|---|-------------|----------|----------|--------|------------|------------|
| 1 | 输入映射，含改键 (inferred，技术系统；首版只做键盘鼠标) | Core | MVP | Not Started | — （架构文档 / ADR） | — |
| 2 | 数据与配置加载 (inferred，技术系统) | Core | MVP | Not Started | — （架构文档 / ADR） | — |
| 3 | 实体与对象池，含空间查询 (inferred，技术系统) | Core | MVP | Not Started | — （架构文档 / ADR） | — |
| 4 | 本地化 (inferred，技术系统) | Meta | MVP（文本键规则）/ Vertical Slice（翻译） | Not Started | — （ADR：文本走 本地化键） | — |
| 5 | 属性与战斗 | Gameplay | MVP | Needs Revision | design/gdd/attributes-combat.md | 2, 3 |
| 6 | 玩家角色与操控，含摄像机与滚动地图 (inferred) | Core | MVP | Designed | design/gdd/player-character-controls.md | 1, 3, 5 |
| 7 | 局流程与结算，含局状态与计时；失败画面含死亡回顾（标出打死你的东西，若是 BOSS 招式则标出它来自哪张被剪的卡）(inferred) | Core | MVP | Needs Revision | design/gdd/run-flow-settlement.md | 2（事件契约见 Circular Dependencies） |
| 8 | 调试工具 (inferred，技术系统) | Core | MVP | Not Started | — （架构文档 / ADR） | 3, 7（其余系统向它登记命令） |
| 9 | 卡牌系统，含武器与自动攻击；装上卡时注册玩家的叠加外观层（支柱 1，渲染归反馈与特效） | Gameplay | MVP | Needs Revision | design/gdd/card-system.md | 2, 3, 5, 7 |
| 10 | 升级与选卡，含经验、掉落与拾取 | Progression | MVP | Needs Revision | design/gdd/upgrade-card-select.md | 3, 5, 7, 9, 11 |
| 11 | 剪卡与 BOSS 规则 | Gameplay | MVP | Needs Revision | design/gdd/cut-boss.md | 5, 7, 9 |
| 12 | 敌人与刷怪节奏，含 BOSS 血量（按折算等级）与小怪掉落道具 | Gameplay | MVP | Needs Revision | design/gdd/enemies-rhythm.md | 3, 6, 7 |
| 13 | BOSS 组合器与召唤；负责"何时召唤"的决策体验、同屏预警上限（计入敌人系统里 BOSS 本体的攻击）、剪卡视觉与 BOSS 吸收表现的验收标准 | Gameplay | MVP | Needs Revision | design/gdd/boss-composer.md | 3, 5, 7, 9, 11, 12 |
| 14 | 金币与商人（极简版，债务与 BOSS 战金币推迟；服务支柱 3 与"何时召唤"的自主感；约束：剪卡赏金不得抵消剪卡的代价） | Economy | MVP | Needs Revision | design/gdd/gold-system.md | 7, 9, 10, 11 |
| 15 | 精英 | Gameplay | Alpha | Not Started | — | 7, 11, 12, 13 |
| 16 | 局外解锁（进首版：达成目标解锁卡，金币买角色，不加永久数值） | Progression | Alpha | Not Started | — | 7, 9, 14, 21 |
| 17 | 反馈与特效，含剪卡视觉的实现（MVP 做便宜版；设计归属与验收挂在 BOSS 组合器与召唤） | UI | MVP | Not Started | — | 5, 9, 12, 13, 19 |
| 18 | HUD，常驻显示 BOSS 已获招式（被剪卡的图标或剪影，BOSS 战之前就能看到后果） | UI | MVP | Not Started | design/ux/hud.md（UX 规格，不写 GDD） | 5, 7, 10, 11, 14 |
| 19 | 升级、剪卡与商人界面 | UI | MVP | Not Started | design/ux/ 下的界面规格（不写 GDD） | 9, 10, 11, 14 |
| 20 | 音频（MVP 做基础音效，与支柱 1 的打击反馈挂钩；完整版 Vertical Slice） | Audio | MVP | Not Started | — | 5, 7, 11, 14 |
| 21 | 菜单、设置与存档，含无障碍（MVP 做薄版本，完整版 Vertical Slice） | Persistence | MVP | Not Started | — | 1, 2, 4, 7, 20 |

---

## Categories

| Category | Description | Typical Systems |
|----------|-------------|-----------------|
| **Core** | Foundation systems everything depends on | 输入映射、数据加载、实体池、玩家角色、局流程、调试工具 |
| **Gameplay** | The systems that make the game fun | 属性与战斗、卡牌系统、剪卡与 BOSS、敌人与刷怪、BOSS 组合器、精英 |
| **Progression** | How the player grows over time | 升级与选卡、局外成长 |
| **Economy** | Resource creation and consumption | 金币与商人 |
| **Persistence** | Save state and continuity | 菜单、设置与存档 |
| **UI** | Player-facing information displays | 反馈与特效、HUD、升级剪卡商人界面 |
| **Audio** | Sound and music systems | 音频 |
| **Meta** | Systems outside the core game loop | 本地化 |

---

## Priority Tiers

| Tier | Definition | Target Milestone | Design Urgency |
|------|------------|------------------|----------------|
| **MVP** | Required for the core loop to function. Without these, you can't test "is this fun?" | First playable prototype（第 8–10 周验证关口，第 6 个月 Tier 1 完成） | Design FIRST |
| **Vertical Slice** | Required for one complete, polished area. Demonstrates the full experience. | 商业必需项的完整版（音频、菜单与设置、存档、本地化翻译），**属于 Tier 1，截止第 6 个月** | Design SECOND |
| **Alpha** | All features present in rough form. Complete mechanical scope, placeholder content OK. | Tier 2，仅当第 6 个月 Tier 1 如期完成才做 | Design THIRD |
| **Full Vision** | Polish, edge cases, nice-to-haves, and content-complete features. | 第 10–12 个月打磨与发布 | Design as needed |

> **Creative Director Note** (CD-SYSTEMS: CONCERNS，已采纳并修订索引): 
> - (MVP) 支柱 1 与"可剪已拥有的卡"冲突，已统一为"不会出现非自愿的倒退"（概念文档已同步）。
> - (MVP) BOSS 战之前感觉到剪卡后果：由 HUD 常驻显示 BOSS 已获招式承担；剪卡视觉与 BOSS 吸收表现的设计归属挂在 BOSS 组合器与召唤，提前到第一波，美术仍做便宜版。
> - (MVP) 死亡归因：失败画面加死亡回顾（局流程与结算）；同屏预警上限归 BOSS 组合器，并计入敌人系统里 BOSS 本体的攻击。
> - (MVP) "多一层看得见的形状"由卡牌系统注册、反馈与特效渲染。
> - (Alpha) 局外成长约束写入系统行；金币与商人理由改挂支柱 3 并约束赏金不得抵消代价。
> - 分档：Vertical Slice 属 Tier 1，截止第 6 个月。2026-11-26：改为 3 层结构，首版不做手柄，新增角色选择与局外解锁两个系统（尚无设计文档），见 `design/decisions-2026-11-26.md`。

> **Producer Note** (PR-SCOPE: OPTIMISTIC，已采纳): 按 `full` 档逐系统写 GDD 会吃掉第 6 个月前 40–60% 的时间；已合并为约 7 份新 GDD（另有 2 份 UX 规格），并改为"先写 3–4 份、验证后补齐"。商业必需项的薄版本进 MVP，避免第 6 个月砍点处交不出可上架版本。时间无速度数据，信心低。

> **Technical Director Note** (TD-SYSTEM-BOUNDARY: CONCERNS，已采纳): 新增局状态与计时、掉落与拾取、玩家角色三处边界，卡牌装上与卸下归卡牌系统，12 的快照只含剪卡记录。部分已为减少 GDD 数量而合并进更大的系统（见 Circular Dependencies 第 4 条）。

---

## Dependency Map

### Foundation Layer (no dependencies)

1. 输入映射 — 基于 Input System 动作，含改键（首版不做手柄）
2. 数据与配置加载 — 卡池、registry、旋钮配置；阻塞所有其他系统（ADR：YAML 在构建时转 JSON 或 ScriptableObject）
3. 实体与对象池 — 敌人、子弹、拾取物的生成与回收，含空间查询；性能压力测试在其设计定稿前做
4. 本地化 — 所有文字走 本地化键，自带文本表

### Core Layer (depends on foundation)

1. 属性与战斗 — depends on: 数据与配置加载、实体与对象池；修正值栈按来源 id 增删，是卸载的前提
2. 玩家角色与操控 — depends on: 输入映射、实体与对象池、属性与战斗；移动、受击、无敌帧、死亡事件、摄像机
3. 局流程与结算 — depends on: 数据与配置加载；局状态机（RUN → BOSS_ACTIVE → WON/LOST）、计时、结算、重开
4. 调试工具 — depends on: 实体与对象池、局流程与结算；强制剪卡并召唤 BOSS、批量刷怪压力测试

### Feature Layer (depends on core)

1. 卡牌系统 — depends on: 数据与配置加载、属性与战斗；卡数据、本局卡池、持有清单、装上与卸下；武器和属性修正向它注册为效果处理方
2. 升级与选卡 — depends on: 实体与对象池、属性与战斗、局流程与结算、卡牌系统、剪卡与 BOSS 规则；宝石、经验、拾取吸附、三选一、刷新服务槽
3. 剪卡与 BOSS 规则 — depends on: 属性与战斗、局流程与结算、卡牌系统；纯逻辑，剪卡记录、`cut_decay` 计算、快照
4. 敌人与刷怪节奏 — depends on: 实体与对象池、玩家角色与操控、局流程与结算；4 类敌人、波次、狂暴、BOSS 本体
5. BOSS 组合器与召唤 — depends on: 实体与对象池、属性与战斗、局流程与结算、卡牌系统、剪卡与 BOSS 规则、敌人与刷怪节奏；传送门、召唤、招式原型与出招调度
6. 金币与商人 — depends on: 局流程与结算、卡牌系统、升级与选卡、剪卡与 BOSS 规则；赏金、局末结算
7. 精英（Alpha）— depends on: 局流程与结算、剪卡与 BOSS 规则、敌人与刷怪节奏、BOSS 组合器与召唤
8. 局外成长（Alpha）— depends on: 局流程与结算、升级与选卡、金币与商人、菜单设置与存档

### Presentation Layer (depends on features)

1. 反馈与特效 — depends on: 属性与战斗、升级与选卡、敌人与刷怪节奏、BOSS 组合器与召唤、升级剪卡商人界面；命中反馈、伤害数字、碎片飞入与裁切线（MVP 便宜版）
2. HUD — depends on: 属性与战斗、局流程与结算、升级与选卡、剪卡与 BOSS 规则、金币与商人
3. 升级、剪卡与商人界面 — depends on: 卡牌系统、升级与选卡、剪卡与 BOSS 规则、金币与商人
4. 音频 — depends on: 属性与战斗、局流程与结算、剪卡与 BOSS 规则、金币与商人

### Polish Layer (depends on everything)

1. 菜单、设置与存档 — depends on: 输入映射、数据与配置加载、本地化、局流程与结算、音频

---

## Recommended Design Order

第一波（支撑第 8–10 周验证关口的 3–4 份 GDD）先写，验证通过后再写第二波。

| Order | System | Priority | Layer | Agent(s) | Est. Effort |
|-------|--------|----------|-------|----------|-------------|
| — | 属性与战斗（已有草案，待 `/design-review`） | MVP | Core | game-designer | 已有 |
| — | 剪卡与 BOSS 规则（已有草案，待评审） | MVP | Feature | game-designer, systems-designer | 已有 |
| — | 金币与商人（已有草案，待评审，需精简到极简版范围） | MVP | Feature | economy-designer | 已有 |
| 1 | 卡牌系统，含武器与自动攻击；含叠加外观层注册（第一波） | MVP | Feature | game-designer, systems-designer | L |
| 2 | 升级与选卡，含经验、掉落与拾取（第一波） | MVP | Feature | game-designer | M |
| 3 | 敌人与刷怪节奏（第一波） | MVP | Feature | game-designer, level-designer | M |
| 4 | BOSS 组合器与召唤；含剪卡视觉与 BOSS 吸收表现的验收标准（第一波，最高风险；建议先做垂直切片再定稿） | MVP | Feature | systems-designer, game-designer | L |
| 5 | 玩家角色与操控（第二波） | MVP | Core | Needs Revision | S |
| 6 | 局流程与结算（第二波） | MVP | Core | game-designer | M |
| 7 | 反馈与特效（第二波） | MVP | UI | Needs Revision | S |
| 8 | 菜单、设置与存档（第二波，薄版本） | MVP | Polish | ux-designer, game-designer | M |
| 9 | 音频（第二波，基础音效） | MVP | UI | Needs Revision | S |
| — | HUD：`design/ux/hud.md`（UX 规格，第二波） | MVP | UI | ux-designer | S |
| — | 升级、剪卡与商人界面（UX 规格，第二波） | MVP | UI | ux-designer | M |
| — | 技术系统（输入映射、数据加载、实体池、调试工具、本地化键）：不写 GDD，写进 `/create-architecture` 与 ADR | MVP | Foundation / Core | technical-director | 并入架构文档 |
| 10 | 精英（Alpha，有条件） | Alpha | Feature | Needs Revision | M |
| 11 | 局外成长（Alpha，有条件） | Alpha | Feature | Needs Revision | L |

> Effort: S = 1 session, M = 2-3 sessions, L = 4+ sessions。

---

## Circular Dependencies

1. **剪卡与 BOSS 规则 ↔ 金币与商人**：赏金要用 `cut_decay`。**解法**：`cut-boss.md` 拥有全部数值与规则，金币系统只负责赏金，依赖只有 金币 → 剪卡。剪卡规则的快照只含"剪卡记录"（卡 id、类型、同类次序、`final_i`），赏金由金币系统用这份记录加召唤时间自己计算；`cut_bounty × cut_decay^(j−1)` 只在一处定义，另一处引用。
2. **升级与选卡 ↔ 剪卡与 BOSS 规则**：剪卡从三选一里选，三选一又有剪卡按钮。**解法**：升级与选卡拥有界面流程，调用剪卡规则来校验和执行剪卡，依赖只有 升级与选卡 → 剪卡。升级与选卡还要提供服务槽（刷新），由金币与商人接入。
3. **卡牌系统 ↔ 局外成长**：卡池要按解锁情况过滤，局外成长又要解锁卡。**解法**：卡牌系统暴露"已解锁卡集"输入，局外成长写入它，依赖只有 局外成长 → 卡牌系统。
4. **局流程与结算 ↔ 剪卡与 BOSS 规则 / 金币与商人**：合并后，局状态机既被剪卡规则、刷怪、商人读取，结算又要读 BOSS 死亡和赏金。**解法**：局流程与结算的"状态与计时"部分只依赖数据加载，对外发出事件（进入 BOSS_ACTIVE、`T_dead`、过层）；"结算"部分只订阅剪卡规则和金币系统定义的事件契约，不直接依赖其内部。**待技术总监在架构阶段确认事件总线方案（ADR）。**
5. **卡牌装上与卸下的归属**：由卡牌系统提供 `install(card)` / `uninstall(card)`，武器和属性修正向它注册为效果处理方，所以武器侧依赖卡牌系统，反过来不成立。剪卡规则只调 `uninstall`，不碰武器和属性内部。

---

## High-Risk Systems

| System | Risk Type | Risk Description | Mitigation |
|--------|-----------|-----------------|------------|
| BOSS 组合器与召唤 | Scope / Design | MVP 卡池有多大，BOSS 招式脚本就有多少个；组合出的招式预警叠在一起读不清；"只加数据、不写新代码"的比例可能不到 70% | 先定 5–8 个可参数化招式原型；出招调度器同时只允许 1–2 个招式；垂直切片验证后再定稿 GDD；卡池按招式数量倒推，MVP 约 16–25 张 |
| 卡牌系统 | Technical | 卸载已拥有的卡时残留召唤物、计时器、属性修正；`tags[0]` 数据漂移导致 `cut_decay` 同类判断失效 | 修正值栈按来源 id 增删；写数据校验脚本检查 `tags[0]` 与 `boss:` 映射；用集成测试验证卸载后无残留 |
| 实体与对象池 | Technical | 600 个以上实体能否在 16.67 ms 内；宝石、伤害数字等小实体被忽略 | 第 1–3 天做性能压力测试，据此选实体架构并写下上限初值 |
| 反馈与特效（剪卡视觉） | Scope | 切屏与碎片飞入是时间黑洞 | MVP 只做便宜版（卡面多边形碎片加补间，用一条线遮罩代替真正切屏） |
| 局流程与结算 | Technical | 合并后与剪卡、金币的事件契约要清晰，否则隐藏耦合 | 单一信号源；在架构阶段用 ADR 定事件总线 |
| 技术系统无 GDD | Process | 关卡检查是否接受系统清单里没有 GDD 的行，未核实 | 在 `/gate-check technical-setup` 前请技术总监确认；若不接受，改为各写一页短 GDD |

---

## Progress Tracker

| Metric | Count |
|--------|-------|
| Total systems identified | 21 |
| Design docs started | 8（第一波 7 + 第二波 #7，全部 Approved） |
| Design docs reviewed | 8（全部 NEEDS REVISION → 修订 → PASS） |
| Design docs approved | 8 |
| MVP systems designed | 8 / 19 |
| Vertical Slice systems designed | 0 / 0（完整版部分并入已有系统） |

---

## Next Steps

- [ ] 确认技术系统不写 GDD 是否被 `/gate-check` 接受
- [ ] 第一波 GDD：`/design-system 卡牌系统`，随后升级与选卡、敌人与刷怪节奏、BOSS 组合器与召唤
- [ ] 对三份已有草案跑 `/design-review`，并收掉各自的「未定」
- [ ] 做性能压力测试与 BOSS 组合器垂直切片（第 8–10 周验证关口）
- [ ] 验证通过后写第二波 GDD 与 UX 规格，再跑 `/review-all-gdds`、`/consistency-check`
- [ ] `/create-architecture`：技术系统与事件总线、数据格式等 ADR
- [ ] `/gate-check technical-setup`
