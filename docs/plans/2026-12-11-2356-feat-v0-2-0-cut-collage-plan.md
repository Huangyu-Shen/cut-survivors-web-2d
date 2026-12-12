---
title: 剪纸拼贴：卡组重构与剪词条贴卡 - Plan
type: feat
date: 2026-12-11
topic: v0-2-0-cut-collage
origin: docs/brainstorms/2026-12-11-v0-1-8-cut-collage-requirements.md
artifact_contract: ce-unified-plan/v1
product_contract_source: legacy-requirements
artifact_readiness: implementation-ready
execution: code
---

# 剪纸拼贴：卡组重构与剪词条贴卡 - Plan

## Goal Capsule

- **Objective:** 玩家升级时想剪卡：剪下去当场看见主力卡变了打法，并且靠剪拼出和别人不一样的构筑。
- **Means:** 把 87 张卡推倒重来成约 24 张机制互不重复的卡，每张卡带 2 个可剪词条（KTD1）；词条经统一的命中出口生效（KTD2）；升级时剪候选卡、把词条贴到主力卡（KTD4）；首领学走被剪的词条（KTD7）。
- **Authority:** 产品行为以 `docs/brainstorms/2026-12-11-v0-1-8-cut-collage-requirements.md` 的 R1–R15、R19、R20 为准；实现机制以本计划 KTD 为准。两者冲突时以 R 为准，单元和验收例子只引用不改写。
- **Execution Profile:** 4 个 PR（PR1 地基 / PR2 剪词条贴卡 / PR3 升级频率、首领与平衡 / PR4 发布；只有 PR4 之后发版），11 个单元。每个 PR 从最新干净 `main` 切分支，本地门禁全绿后交独立只读审查，0 阻断才合入；上一个 PR 未合入不领下一个。
- **Stop Conditions:** 门禁红；某个词条组合清不掉超线（见 U8）；首领剪卡招式占比数据上够不到 R15 的目标。出现任何一条就停下汇报，不自行放宽目标、不改 R 文本。
- **Finishing:** 由本仓库的编码代理按 PR 实现，独立只读 `ce-code-review` 通过后合入 `main`。发布按 `CLAUDE.md` 的版本号流程走。

---

## Product Contract

### Summary

升级三选一时，不想拿的候选卡可以剪开，只留下它身上的一个机制词条，当场贴到已有的卡上，那张卡的打法立刻改变。卡组整体重做：4 个按机制划分的流派、约 24 张卡，每张卡一个载体加两个可剪词条。首领会学走被剪的词条，让剪卡的后果看得见。「整条流派大剪」和「剪纸秘术」放到第二批。

### Problem Frame

剪卡现在是纯付出，玩家感觉不到收益。对代码的核对（`src/game`、`data/cards_*.json`）：

- 87 张卡里真正不同的攻击机制约 14 种，另有约 8 种修饰；9 张直线弹、4 张追踪弹是同一种行为，26 张被动全是数值旋钮。
- 87 张卡的 5 个等级字段集合完全一致，升级只改数值，没有任何一张卡升级后出现新机制。
- 「反射球」文案写会弹跳，数据里只有追踪加穿透；弹射、连锁、弹道分裂、命中即爆在代码里不存在。
- 命中后的效果（击退、减速、标记、爆炸）散在 `launch` 的区域分支和弹道分支里，没有统一出口，弹道卡没法带击退或减速。
- 首领剪卡招式只占首领相关伤害约 3.6%，剪卡没有看得见的后果。

### Requirements

编号沿用来源文档（见 origin），内容在来源文档里有完整表述，这里只列本计划覆盖的范围。

- R1–R6 卡牌重构：4 流派按机制划分；每张卡行为不重复；载体加可剪词条；保留机制独一无二的旧卡作原型；弹射、连锁、命中爆炸、分裂要真做出来；通用命中处理。
- R7–R14 剪词条与贴卡：只剪候选卡且每次升级最多剪一次；词条只改行为；不存在万能词条；每张载体卡 2 槽，顶掉的词条成碎纸，最多留 2 片；贴上后 3 秒内可撤销；必须有贴纸与当场演示；一次升级最多 3 个决定；每局升级不少于约 15 次。
- R15 首领学走被剪的词条，剪卡招式伤害占比目标 15% 以上。
- R19–R20 数值全进数据文件；上线前跑「载体 × 2 词条」组合并清掉超过中位数 1.5 倍的组合。
- 不在本计划：R16–R18（大剪与秘术）。

### Acceptance Examples

沿用来源文档的 AE1–AE5，由下列单元的测试场景直接覆盖：AE1（命中爆炸贴到飞镖）U2、U5、U6；AE2（不兼容词条不出现）U2、U4；AE3（顶掉与碎纸）U4；AE4（首领学分裂）U7；AE5（组合脚本无超线）U8。

### Success Criteria

沿用来源文档的指标表：真人一局主动剪不少于 5 次、试玩者说得出为什么剪、首领剪卡招式占首领相关伤害 15% 以上、约 24 张卡机制各不同、每张卡至少有 2 个贴上后玩法明显变化的词条。

### Scope Boundaries

**Deferred to Follow-Up Work**

- 整条流派大剪、剪纸秘术（R16–R18）：第二批，在剪词条的留存数据出来后再定。
- 「环绕化」「召唤联动」这类要重写攻击方式的词条：首批词条表只含能在统一命中出口上实现的行为，这两类留到第二批。
- 一局时长压缩到 15 到 20 分钟：PR4 只调升级频率；时长压缩视试玩再定。
- 吸血过强、难度曲线、商店的小问题（自动进入、倒计时、快捷键、描述被截断）：下一轮。

**Outside this plan（考虑过，不做）**

- 保留旧 87 张卡与新卡组并存：并存会让词条无处可贴、让精华与图鉴两套口径同时存在，不做（KTD3）。
- 词条提供纯数值：违背 R8，不做。
- 升级界面剪已拥有的卡：一个界面里同时出现「贴零件」和「拆主力」，决定数翻倍，不做；已拥有的卡留给第二批大剪。
- 为弹道数量设模拟上限之外的专门性能系统：用一个数据里的单步弹道总数上限即可（KTD5），不另做。

---

## Planning Contract

### Key Technical Decisions

- KTD1. **词条是数据，不是代码分支。** `data/affixes.json` 每个词条有：id、中文名、行为类别（出手方式 / 形状 / 触发时机 / 落点）、可贴的攻击模板、互斥标记、效果字段（如 `bounce`、`split`、`hitBurst`、`knockback`、`slow`、`mark`）、层数上限、首领侧招式（`boss` 块，同 `card.boss` 形状）。引擎只读字段，不按词条 id 分支（沿用「不按卡 ID 分支」的既有做法，见 `src/game/boss/cutmoves.ts` 头注释）。
- KTD2. **命中后的效果只有一个出口。** 把 `launch` 里区域分支的标记、金币、减速、击退、护盾块，和弹道分支的命中，统一到 `src/game/combat/hit.ts` 的一个函数里；弹道在命中时也调它。这是词条能贴到任意卡的前提。先加表征测试再抽，旧卡行为必须不变。
- KTD3. **旧 87 张卡一次性替换，精华系统一并删除，不并存。** 新卡沿用 `school` 字段，值改成 4 个流派；保留的原型沿用原卡 id，这样外观、图标、首领版本、图鉴记录都不用重做，只删被合并的卡。精华只能从剪卡和兜底选项里得到，剪卡奖励换成词条后它基本没有来源，词条又承担了流派象征，两套并存会冲突，所以整个删除（U11）。同流派叠卡的共鸣保留。（解决来源文档「精华是否删除」：删。）
- KTD4. **剪候选卡的流程不变，奖励换成词条。** 沿用现有「剪一张，再从剩下两张里选」，`src/app/game-app.ts` 的 `levelUp` 外形不动。剪的结果从「金币加精华」换成「选一个词条并选目标」，两步合并成一个界面步骤，使总决定数为 3：剪哪张、词条加目标、再选剩下的哪张（满足 R13）。被剪的卡仍进 `run.cards.sealed`（继续排除出卡池）。`sealOwnedCard` 随升级界面不再使用而删除，不留并存。
- KTD5. **次生弹道延后一步出现，数量靠数据里的上限。** 弹射和分裂产生的新子弹不在命中循环里直接创建（命中循环共用一块查询缓冲，循环里再查会破坏数据，`settleBurst` 的注释已有先例），而是排进生成队列，下一步的生成阶段才飞出来，符合「生成 → 移动 → 产出 → 消费 → 清理」的固定顺序。现有生成队列只认区域和召唤两种，需要新增一种「子弹」请求。`data/constants.json` 新增单步新增弹道总数和分裂层数上限。`npm run stress` 按项目约定只在大版本跑，0.2.0 是新增内容的第二位升级，视为大版本，发布前跑一次。
- KTD6. **撤销是界面层的窗口，不是游戏时钟。** 升级时游戏时钟是暂停的，3 秒撤销窗口由 `src/app` 用真实时间计时；撤销时把「贴之前」的状态快照整个换回，快照只保存一份，下一次操作就丢弃。
- KTD7. **首领学词条复用现有编译路径。** 词条的 `boss` 块与 `card.boss` 同形，`compileAction` 之类的入口不变，只把输入从「被剪的卡 id」换成「被取走的词条 id」。剪卡招式伤害占比用 `src/game/combat/record.ts` 已有的伤害来源账目测量。
- KTD8. **版本升到 0.2.0。** 按 `CLAUDE.md`「加了新内容才升第二位」，新卡组加新机制属于新内容。

### Assumptions

以下是未经确认的推断，实现时碰到冲突要上报：

- 两个角色的主流派都改指向「投射流」，角色差别靠各自的特性（追锋、连射）保持；起始武器仍用 `w_homing` 和 `w_volley` 两张卡做载体。
- 每张卡自带的两个词条与它本身的行为不重复；一个词条被贴到多张卡上效果相同，只是数值走各自卡的基础数值。
- 辅助类卡（被动、经济）总数控制在 4 张以内，只保留平衡门禁依赖的那几张，具体选哪几张在 U3 里按旧数据用量决定。
- 旧图鉴里的旧卡 id 读入时过滤，不抛错；旧战报里的旧卡 id 原样显示。运行记录只是导出文本、不可继续游玩，所以不迁移。
- 只剪「新卡」候选；已持有卡的升级项不可剪。起始武器不可被剪，但可以被贴。
- 贴上后停在演示页 3 秒（界面计时），到时固化，恢复游戏时被贴的卡立刻出手一次，当场看到新打法。
- 首领学走的是被贴上的那个词条；另一个没被选的词条是否也给首领，留给黄鱼定，不阻塞。

下列几条在实现前先核对，不通过就上报：`src/app/run-file.ts` 是否会把旧运行记录重新读回成可玩状态；姿态特性（`src/game/cards/posture.ts`）对新起始武器是否仍成立；首领剪卡招式占比 3.6% 的算法与来源（U7 先复现这个数字再改）。

### High-Level Technical Design

一次出手从数据到命中的流向，词条只出现在中间一段，命中出口只有一个：

```mermaid
flowchart TB
  A[card row 载体数值] --> C[resolveRow: 合并被动加成]
  B[已贴词条 最多 2 个] --> C
  C --> D[behaviour 产出 Shot, 带词条效果字段]
  D --> E{speed 为 0?}
  E -->|是 区域/近战| F[launch 收集命中者]
  E -->|否 弹道| G[stepBullets 飞行]
  G -->|弹射/分裂| G
  F --> H[hit.ts 统一命中出口]
  G --> H
  H --> I[伤害 / 击退 / 减速 / 标记 / 命中爆炸 / 金币]
```

升级时剪词条的状态变化：

```mermaid
stateDiagram-v2
  [*] --> 三选一
  三选一 --> 已剪: 剪一张候选卡
  已剪 --> 选词条与目标: 候选卡的 2 个词条
  选词条与目标 --> 已贴: 目标有空槽或选定顶掉
  选词条与目标 --> 已贴: 只有一个目标 自动贴上
  已贴 --> 选词条与目标: 3 秒内撤销
  已贴 --> 选剩下的卡: 超时或点继续
  选剩下的卡 --> [*]
  三选一 --> [*]: 不剪 直接选
```

---

## Implementation Units

### PR1：机制地基

**Waits on:** 无。
PR1 合入后游戏仍可玩（词条引擎已有、但没有任何入口贴上），所以可独立合并；剪卡在 PR2 前只给金币（精华已删），剪已持有的卡仍是封存。

#### U1. 命中统一出口

- **Goal:** 弹道、区域、近战的命中后效果走同一个函数，旧卡行为不变。
- **Requirements:** R6，KTD2。
- **Dependencies:** 无。
- **Files:** `src/game/combat/hit.ts`（新）、`src/game/combat/bullets.ts`、`src/game/combat/spawns.ts`（U2 才加「子弹」请求，这里不动）、`src/game/cards/behaviour.ts`（`Shot` 增加效果字段分组）、`tests/unit/game/hit-effects.test.ts`（新）、`tests/unit/game/bullets.test.ts`、`tests/unit/game/cut-moves-hit.test.ts`。
- **Approach:**
  1. 先写表征测试：用固定种子跑旧卡（击退、减速、叠层标记、金币掉落、护盾）的区域命中，记录每次命中的伤害、位移、状态，作为抽出前后的对照。
  2. 把 `launch` 里区域分支的标记、金币、减速、击退、护盾块原样抽到 `hit.ts`，函数入参是敌人、效果集合、来源。
  3. 弹道的命中也调用同一个函数；`Bullet` 带上 `effects` 字段（来自 `Shot`），为空时与现状完全一致。
  4. 保留既有豁免：附属体（`isAttachment`）不掉金币、首领和冲锋中的精英不被推（`casterDashBusy`）。
- **Execution note:** 先写表征测试并看它在旧代码上通过，再动手抽；抽完全部旧测试仍须通过。
- **Patterns to follow:** `src/game/combat/routing.ts` 的 `damageEnemy` 作为唯一伤害入口的写法。
- **Test scenarios:**
  - 区域卡带击退：命中后敌人位移与抽出前一致（表征）。
  - 区域卡带叠层标记：满层只爆一次并清零（表征）。
  - 弹道卡带 `effects.slow`：命中后敌人被减速、持续时间等于默认减速时长。
  - 弹道卡带 `effects.push`：首领不被推，普通敌人被推。
  - 效果为空的弹道：与重构前的命中伤害逐帧相同。
  - 掉金币：附属体命中不掉金币，非附属体按单步上限掉。
- **Verification:** 全部既有单元测试通过；新增表征测试覆盖区域与弹道两条路径；`npm run typecheck` 通过。

#### U2. 词条数据与引擎

- **Goal:** 词条可以被数据描述、被贴到卡上、并在战斗里改变卡的打法。
- **Requirements:** R3、R5、R8、R9、R19、R20（互斥标记）；KTD1、KTD5。
- **Dependencies:** U1。
- **Files:** `data/affixes.json`（新）、`src/content/affixes.ts`（新，类型与校验）、`src/content/index.ts`、`src/game/cards/affixes.ts`（新，贴到行与射击上）、`src/game/cards/runtime.ts`、`src/game/cards/behaviour.ts`（`CardState` 增加已贴词条）、`src/game/combat/bullets.ts`、`data/constants.json`（弹道总数与分裂层数上限）、`tests/unit/game/affixes.test.ts`（新）、`tests/unit/content/affixes.test.ts`（新）。
- **Approach:**
  1. 首批词条只做能在统一命中出口上实现的行为：穿透、追踪、折返、弹射、分裂、命中爆炸、击退、减速、破甲、叠层标记、落地留痕、宽幅。穿透、追踪、折返、破甲、标记在代码里已有，这里把它们做成可贴的词条；弹射、分裂、命中爆炸、落地留痕是新写的行为。
  2. 每个词条声明行为类别、可贴的攻击模板、互斥标记、层数上限；同一张卡同类别只能贴一个。
  3. 贴词条的函数把词条效果合并进 `resolveRow` 的结果和 `makeShooter` 产出的 `Shot`，不改任何一张卡自己的数据行。
  4. 弹射改向不在命中循环里调用 `seek`（它与命中循环共用同一块查询缓冲），而是像 `settleBurst` 那样把「待改向」记下来，循环结束后再选下一个目标，已命中的敌人排除；分裂产生的子弹继承父弹已命中集合，经生成队列新增的「子弹」请求在下一步出现（KTD5，`src/game/combat/spawns.ts` 增加这一种请求）；单步新增弹道总数超过上限就不再分裂。
  5. 内容校验在启动时拒绝：词条引用了不存在的模板、互斥标记自相矛盾、数值缺项。
- **Patterns to follow:** `src/content/cards.ts` 的启动校验写法；`src/game/boss/cutmoves.ts` 的「编译成带标签的动作再执行」。
- **Test scenarios:**
  - 弹射词条：一发子弹在 3 个敌人之间弹射，每个敌人只被同一发命中一次。
  - 弹射词条：场上只有 1 个敌人时不会无限弹射，用完弹射次数即结束。
  - 弹射改向发生在同一步的命中循环之后：同一步里遍历中的查询结果不被改写。
  - 分裂词条：分裂层数达到数据上限后不再分裂，子弹总数不超过单步上限。
  - 命中爆炸：每次命中只爆一次，爆炸范围内敌人受伤。
  - 兼容性：`穿透` 贴到近战环绕模板被拒绝。
  - 互斥：同类别的第二个词条被拒绝；不同类别可以同时贴。
  - 贴词条不改原卡数据：贴前贴后同一张卡的数据行逐字段相同。
  - 校验：词条引用未知模板时启动即报错并说明改哪个文件。
- **Verification:** 新增测试通过；`tests/unit/architecture` 的边界检查通过（game 层不引入 content 数值）；`npm run typecheck` 通过。

#### U3. 新卡组与流派迁移

- **Goal:** 旧 87 张卡一次性替换为 4 个流派约 24 张卡，游戏整体可玩。
- **Requirements:** R1–R4；KTD3。
- **Dependencies:** U2、U11。
- **Files:** `data/cards_*.json`（按新流派重写，旧流派文件删除；保留原型沿用原 id）、`data/card_roster.json`、`data/attack_looks.json`、`data/icon_map.json`、`src/content/cards.ts`（流派与家族常量）、`data/characters.json`、`src/content/ui-text.ts`、`src/app/codex.ts`、`src/app/guides.ts`、`src/game/cards/readout.ts`、`tests/unit/content/`、`tests/unit/game/cards/`、`tests/unit/app/codex*.test.ts`、`tests/balance/` 的流派扫描、`tests/unit/architecture/`。
- **Approach:**
  1. 流派与卡表：投射流、引爆流、环绕近战流、召唤触发流各约 5 张载体，保留旧卡里机制独一无二的作原型（见来源文档 R4）。每张卡的 `affixes` 字段写它的两个可剪词条；`boss` 块保留，U7 前首领仍按卡学。
  2. 精华已在 U11 删除，这里只处理流派名：共鸣按新流派计算，代码里不再出现写死的旧流派名。
  3. `characters.json` 的主流派与起始武器重映射；两个角色的起始卡保留。
  4. 旧测试里引用被删卡 id 的，改为使用测试夹具里的构造函数造卡，不改成引用新卡 id，避免下次换卡再改一遍。
  5. 图鉴与说明页改读新卡表；旧图鉴记录里的旧 id 直接忽略。
  6. 流派扫描脚本（`tests/balance/sweep.school.*.test.ts`）按新流派重写或合并。
- **Execution note:** 先改内容与读卡层让游戏跑起来，再改测试；每个流派的卡表附一张从图鉴截的图作视觉证据。
- **Test scenarios:**
  - 名册与卡表一致：每个名册 id 有卡、每张卡在名册里。
  - 每张卡有且仅有 2 个词条，且每个词条的可贴模板至少覆盖其他 2 张卡。
  - 不存在两张卡去掉名字后行为指纹相同（按模板与关键字段比对）。
  - 共鸣按新流派计算：同流派叠 2 张时加成与旧版同公式一致。
  - 两个角色开局的起始卡存在且能开火；姿态特性对新起始武器仍成立。
  - 图鉴打开不出错，旧 id 记录被忽略。
- **Verification:** `npx vitest run` 全绿；`npm run build` 通过；`npm run balance` 能跑完并出报告（门禁数值在 U8 校准前允许不过，但不得报错）；4 个流派的图鉴页截图存入 `production/qa/evidence/`。

#### U11. 删除精华系统

- **Goal:** 精华从游戏里整个拿掉，剪卡奖励的旧口径一并清掉。
- **Requirements:** KTD3；来源文档的 Dependencies 一条（精华去留）。
- **Dependencies:** 无，可与 U1、U2 并行。
- **Files:** `src/game/world/run.ts`（`essence`、`grantEssence`、预览）、`src/game/cut/cut.ts`（`sealUnownedCard` 的精华发放，金币奖励留到 U4 一起换成词条）、`src/game/cards/index.ts`、`src/game/cards/readout.ts`、`src/game/player/index.ts`、`src/game/index.ts`、`src/content/index.ts`、`tests/unit/game/pickups.test.ts`、`src/game/player/stats.ts`、`src/game/cards/bonuses.ts`（`applyEssenceBonuses`）、`src/game/cards/offers.ts`（兜底只剩回血和金币）、`src/game/cards/apply.ts`、`src/app/offers.ts`、`src/app/run-config.ts`、`src/content/constants.ts`、`src/content/ui-text.ts`、`data/constants.json`（`essence`、`unowned_essence`、`fallback_essence`）、`tests/unit/game/essence-preview.test.ts`（删）、`tests/unit/game/offers.test.ts`、`tests/unit/content/ui-text.test.ts`。
- **Approach:**
  1. 先在旧卡组上删：精华只有三处来源（剪卡、兜底选项、起始值），逐处去掉。
  2. 兜底选项只剩回血与金币两项，权重进数据。
  3. 界面里出现精华的文案、顶栏、剪卡回执一并去掉。
- **Test scenarios:**
  - 池空时兜底选项只有回血与金币两种，权重与旧版剩余项成比例。
  - 剪未持有的卡不再产生精华，剪卡回执不再出现「精华」字样。
  - 不再有任何代码路径读取 `essence`：全仓搜索 `essence` 无命中（含数据文件和文案）。
- **Verification:** 全部既有测试通过；`npm run typecheck` 通过；全仓搜索无残留。

### PR2：剪词条贴卡

**Waits on:** PR1，仅合并顺序；构建时用到 PR1 的词条引擎与新卡组，可以在 PR1 合入前先做。
为什么单独成一个 PR：本项目 `CLAUDE.md` 规定每个里程碑交付后做一次独立只读审查，并要求每个里程碑可独立评审；PR2 是玩家第一次看得见的变化。

#### U4. 剪词条的规则与状态

- **Goal:** 剪候选卡得到词条，贴到目标卡，顶掉、碎纸、撤销都有明确且可测的规则。
- **Requirements:** R7–R11、R13、R19；KTD4、KTD6。
- **Dependencies:** U2、U3。
- **Files:** `src/game/cut/cut.ts`、`src/game/world/run.ts` 与 `src/game/world/contracts.ts`（局内状态增加碎纸、已贴词条；剪卡记录增加词条与目标）、`src/game/index.ts`、`data/constants.json`（剪卡段：每层次数重新调、碎纸上限 2、槽位 2）、`tests/unit/game/cut.test.ts`、`tests/unit/game/cut-affix.test.ts`（新）。
- **Approach:**
  1. 新增「剪候选卡」「贴词条」「撤销」三个入口；剪候选卡把它放进 `run.cards.sealed`，并产出该卡的 2 个词条供选。
  2. 贴词条检查兼容性、互斥、槽位；槽满时需指定被顶掉的词条，被顶掉的进入碎纸，碎纸超过上限丢最老的。
  3. 撤销保存一份「贴之前」的快照，下一次剪、贴或升级结算时丢弃。
  4. 删除 `sealOwnedCard`；`sealUnownedCard` 的金币奖励去掉（精华已在 U11 去掉），`unowned_gold` 从数据里去掉。
  5. 撤销只回退「词条与碎纸」，不回退「卡已被剪」：被剪的卡和那一条剪卡记录保留，撤销后重新贴不新增剪卡记录。
  6. 取消「每层 3、2、1」的剪卡配额，改为只受「每次升级最多剪一次」限制；`cuts_per_layer` 与 `remainingCuts`、顶栏和暂停页、总结页的「剩余剪刀」显示一并去掉，整局可剪次数由升级次数（U9）决定。
  7. 调用方同一个 PR 内改齐：`src/app/battle-hud.ts`、`src/app/game-app.ts` 的暂停页与总结页、`tests/balance/bot.ts`（只做最小适配：能剪候选卡并随便贴，策略优化留到 U8）、`tests/balance/report.ts`（写死的剪卡次数门槛）、`tests/unit/game/layers-progress.test.ts`、`tests/unit/game/attribution.test.ts`、`tests/unit/app/codex-sync.test.ts`。
- **Patterns to follow:** 现有 `recordCut` 是剪卡记录唯一写入口，保持这条纪律。
- **Test scenarios:**
  - 剪候选卡：候选卡进已剪列表，且之后不再出现在卡池。
  - 贴到有空槽的目标：词条出现在目标上，原卡数据不变。
  - 贴到 2 槽已满的目标：必须指定顶掉哪个，被顶掉的变成碎纸。
  - 碎纸最多 2 片：第 3 片出现时最老的消失。
  - Covers AE3. 碎纸出现在下一次剪词条的可选词条里，可被重新贴到兼容的目标上，贴后碎纸减少一片。
  - 撤销后再贴：剪卡记录仍恰好一条。
  - 撤销：撤销后目标、碎纸、已剪列表与贴之前逐项相同。
  - 一次升级只能剪一次：第二次剪被拒绝。
  - 不兼容词条不出现在目标列表里。
  - 剪卡记录每次恰好一条，带词条 id 与目标卡 id。
- **Verification:** 新增与既有剪卡测试全绿；`tests/unit/game/cut.test.ts` 里和旧奖励有关的断言已按新规则改写。

#### U5. 升级界面流程

- **Goal:** 玩家在升级时能完成「剪、选词条加目标、撤销、再选」，决定不超过 3 个。
- **Requirements:** R7、R10–R13；KTD4、KTD6。
- **Dependencies:** U4。
- **Files:** `src/app/game-app.ts`（`levelUp`）、`src/app/offers.ts`（卡面写出剪掉得到什么）、`src/content/ui-text.ts`、`src/ui/screens/` 下选卡界面、`tests/unit/app/offers-cut.test.ts`、`tests/unit/app/cut-text.test.ts`、`tests/integration/playthrough.spec.ts`。
- **Approach:**
  1. 外形不动：三选一里每张卡有「剪」按钮，剪后进入「选词条与目标」步骤，再回到剩下两张里选。
  2. 该步骤同屏列出 2 个词条，每个词条下面是可贴的目标（不超过 3 个，默认高亮推荐）；只有一个目标时自动贴上并给出撤销入口。
  3. 撤销用真实时间 3 秒，超时按钮消失。
  4. 已持有卡的升级项不显示「剪」按钮；碎纸并入同一个词条列表，不增加决定数。
  5. 卡面文案用玩家的话写清：「剪掉它，得到『命中爆炸』，可贴到飞镖等 3 张卡」。
- **Test scenarios:**
  - Covers AE1. 剪「纸炮仗」选「命中爆炸」贴到飞镖：飞镖上有该词条，卡面文案更新。
  - 只有一个可贴目标时不弹目标选择，直接贴上。
  - 3 秒内点撤销回到贴之前的状态，超过 3 秒撤销入口不存在。
  - 剪卡后只剩 2 张可选，选其中一张后本次升级结束。
  - 候选里的已持有卡升级项没有「剪」按钮。
  - 手里有碎纸时，下一次剪词条的列表里能看到并选用碎纸。
  - 不剪直接选卡时流程与现在一致。
  - 浏览器端：一局里至少完成一次剪词条并继续游戏，不卡在界面。
- **Verification:** 单元测试与 `tests/integration/playthrough.spec.ts` 通过；选卡界面各步骤截图存入 `production/qa/evidence/`。

#### U6. 贴纸演示与角标

- **Goal:** 贴上的那一刻看得见、认得出，之后一眼知道哪张卡带了什么词条。
- **Requirements:** R12。
- **Dependencies:** U5。
- **Files:** `src/game/combat/events.ts`（新事件）、`src/render/fx/`（贴纸飞入与演示）、`src/app/hud-view.ts` 与 `src/app/battle-hud.ts`（卡牌图标角标）、`src/game/cards/readout.ts`（卡面读数列出词条）、`src/content/render-looks.ts`（词条的剪纸外观）、`tests/unit/render/`、`production/qa/evidence/`。
- **Approach:**
  1. 先出两三个贴纸与角标的示意图给黄鱼挑一个（这是新的视觉方向），选定后再实现。
  2. 贴上时事件触发：纸片飞到目标卡图标并贴住，同一帧在战场上演示一次新行为（例如命中爆炸就放一个爆炸）。
  3. 卡牌图标永久带角标；卡面读数写出现在的打法。
- **Execution note:** 示意图通过后才开始写渲染代码；每个状态（贴上瞬间、角标、卡面）留一张截图。
- **Test scenarios:**
  - Covers AE1. 贴上词条时触发一次且只触发一次贴纸事件。
  - 撤销后角标消失、事件不重复触发。
  - 卡面读数列出已贴词条，且词条名与数据里的中文名一致。
  - 暗色与小屏下角标不遮挡卡牌图标。
- **Verification:** 单元测试通过；贴上瞬间、角标、卡面三类截图存入 `production/qa/evidence/` 并经黄鱼确认视觉方向。

### PR3：首领学词条与平衡

**Waits on:** PR2，仅合并顺序。
为什么单独成一个 PR：本项目每个里程碑单独做独立只读审查（同 PR2）；PR3 动的是首领战、经验曲线和平衡门禁，风险类型和 PR2 不同，混在一起会让审查失焦。U9 排在 U8 之前：G6 改成「每局剪次数不少于 5」前，升级次数必须先够。

#### U9. 升级频率

- **Goal:** 每局升级不少于约 15 次，让玩家有足够的剪词条机会。
- **Requirements:** R14、R19。
- **Dependencies:** U4。
- **Files:** `data/constants.json`（`xp`、`xp_time`）、`tests/balance/` 里的升级次数统计、`tests/unit/game/` 里与升级曲线相关的测试。
- **Approach:**
  1. 先用平衡脚本测出现在一局平均升几次、什么时候升。
  2. 只调数据里的经验曲线与时间系数，使平均每局不少于 15 次，前期更密、后期不至于每分钟都升。
  3. 不动一局时长；时长压缩已归入后续工作。
- **Test scenarios:**
  - 脚本玩家平均每局升级次数不少于 15。
  - 第 1 到 5 分钟内至少有一次升级机会可以剪词条。
  - 曲线在最高等级之后继续外推，不出现除零或负数。
- **Verification:** `npm run balance` 报告里升级次数达标，其他门禁不因经验曲线变化而退步。


#### U7. 首领学走被剪的词条

- **Goal:** 玩家取走的词条出现在首领招式里，玩家一眼认得出，且伤害占比够高。
- **Requirements:** R15、R19；KTD7。
- **Dependencies:** U4。
- **Files:** `data/affixes.json`（每个词条加 `boss` 块和剪纸招式名）、`src/game/boss/cutmoves.ts`、`src/game/boss/cutexec.ts`、`src/game/boss/fight.ts`、`src/game/cut/cut.ts`（`bossCutMoves`、`eliteCutMoves` 改读被取走的词条）、`src/app/report.ts`（战报写明首领用了哪个词条）、`src/content/render-looks.ts`、`tests/unit/game/boss-cutmoves.test.ts`、`tests/unit/game/boss-cut-*.test.ts`。
- **Approach:**
  1. 只把「被取走的词条」交给首领，没被取的那个词条不算。
  2. 首领招式的原型沿用 `card.boss` 的 7 种，每个词条的 `boss` 块指定用哪种和参数；同原型的衰减规则保留。
  3. 首领血量随被剪卡数增加的现有规则保留。
  4. 招式要有名字和辨识度的剪纸外观（数据里写名字、`render-looks` 写外观）。
  5. 战报新增「首领学了哪些词条」字段。
  6. 伤害占比用 `record.ts` 的来源账目测量；若数据上够不到 15%，在数据里调参，调不动就按 Stop Conditions 停下汇报。
- **Test scenarios:**
  - Covers AE4. 取走「分裂」后，首领的弹幕出现分裂。
  - 没取走的词条不出现在首领招式里。
  - 同原型的第二个词条伤害按衰减规则降低，不低于下限。
  - 战报里「首领学了哪些词条」与实际取走的词条一致。
  - 精英只学最近取走的几个词条（沿用 `eliteRecent`）。
- **Verification:** 首领相关测试全绿；用平衡脚本测出首领剪卡招式占首领相关伤害的比例并记录进 `production/qa/evidence/balance/`。

#### U8. 组合平衡脚本

- **Goal:** 上线前找出并清掉强到离谱的词条组合。
- **Requirements:** R20；KTD5。
- **Dependencies:** U2、U3、U7。
- **Files:** `tests/balance/affix-combos.test.ts`（新）、`tests/balance/policy.ts`、`tests/balance/bot.ts`、`tests/balance/gates.ts`、`tests/balance/report.ts`、`data/affixes.json`（互斥标记与层数上限）。
- **Approach:**
  1. 枚举所有「载体 × 2 个词条」的组合，每个组合在固定种子下跑一次探针，测出输出能力；脚本只输出观察结果和超线清单，不自己下判决。
  2. 输出超过全部组合中位数 1.5 倍的组合；已知会坏的组合（分裂加连射加回旋、传染加连锁、复制加嘲讽等对应的新词条组合）先在数据里加互斥或层数上限。
  3. 平衡机器人策略改成会剪词条、会贴；门禁 G1 到 G8 的边界不放宽，过不了就停下上报。G6「用掉剪卡配额一半」随配额取消，改写为「每局剪次数不少于 5」，这是规则变化，在提交说明里写明。
- **Test scenarios:**
  - 枚举覆盖全部合法组合，不合法组合（不兼容、互斥）不出现。
  - Covers AE5. 清完之后超线清单为空。
  - 同种子两次运行结果相同。
  - 机器人剪词条的局数、每局平均剪词条次数写进报告。
- **Verification:** `npm run balance` 通过；超线清单为空；门禁数值与首领占比写入 `production/qa/evidence/balance/summary.md`。

### PR4：发布

**Waits on:** PR3，仅合并顺序。
为什么单独成一个 PR：本项目发布流程（升版本、打标签、传 Release）按合入主分支后的批次走，发布另有压测和证据归档，单独走最清楚。PR1 到 PR3 合入后主分支处于剪卡只给金币、平衡未校准的中间状态，这三个 PR 不发版，只有 PR4 之后发 0.2.0。

#### U10. 版本与发布

- **Goal:** 这一批作为 0.2.0 发给朋友们试玩。
- **Requirements:** KTD8。
- **Dependencies:** U1–U9。
- **Files:** `package.json`、`CHANGELOG.md`、`tools/package.mjs` 的版本引用、`tests/unit/tools/package.test.ts`、试玩说明文件、`production/qa/evidence/`。
- **Approach:**
  1. 版本升到 0.2.0；`CHANGELOG.md` 顶部用玩家的话写：剪卡变成拆零件，卡牌全部重做，首领会用你剪掉的东西。
  2. 按 `CLAUDE.md` 的流程：`npm run package`、打 `v0.2.0` 标签、`gh release create` 上传，试玩说明改名为 `.guide.md`。
  3. 发布前跑一次 `npm run stress`，两张显卡都要过（弹射、分裂会推高子弹数，KTD5）；结果存入 `production/qa/evidence/`。
- **Test expectation:** none -- 只改版本号与发布文案，由 `package.test.ts` 检查版本一致。
- **Verification:** `package.test.ts` 通过；压测报告达标；发布后下载产物在干净环境能开局并完成一次剪词条。

---

## Verification Contract

| 门禁 | 命令 | 适用 |
|---|---|---|
| 类型检查 | `npm run typecheck` | 每个 PR |
| 单元测试 | `npx vitest run` | 每个 PR |
| 构建 | `npm run build` | 每个 PR |
| 平衡与首领占比 | `npm run balance` | PR1（只要求能跑完）、PR3、PR4 |
| 浏览器 | `npm run test:e2e` | PR2、PR3、PR4 |
| 压测 | `npm run stress` | 仅发布 0.2.0 前（U10） |
| 视觉证据 | 截图存入 `production/qa/evidence/` | U3、U5、U6 |

首领剪卡招式占比的测量结果和升级次数写进 `production/qa/evidence/balance/summary.md`。

## Definition of Done

- 每个 PR 的类型检查、单元测试、构建、对应的平衡与浏览器门禁全绿。
- 每个 PR 经独立只读审查 0 阻断后合入 `main`。
- 旧 87 张卡的数据、旧的剪卡奖励（金币与精华）、精华系统、`sealOwnedCard` 已删除，没有并存的旧分支；实验与放弃的代码不留在差异里。
- 玩家可见变化都有留存的截图证据。
- 来源文档的成功标准里：首领剪卡招式占首领相关伤害 15% 以上、升级次数不少于 15、组合超线清单为空，三项有数据记录；「真人一局主动剪不少于 5 次」「试玩者说得出为什么剪」两项由发布后的试玩收集，不阻断合入。

## Risks & Dependencies

- **弹道数量爆炸**：弹射与分裂会让弹道成倍增加。缓解：单步总数与分裂层数上限进数据（KTD5），U8 枚举会暴露超线组合。
- **改动面大、测试改动多**：87 张卡退出会让大量测试失效。缓解：旧测试改用夹具造卡，不改成引用新卡 id。
- **两个角色的差别变小**：主流派都落在投射流。缓解：见 Assumptions，由特性保持差别，试玩后再看。
- **首领占比可能够不到 15%**：来源文档里已记录首领招式伤害占比偏低的原因尚未查清。缓解：U7 先测，再在数据里调，调不动就停下汇报。
- **删精华牵涉面广**：精华散在运行状态、选卡兜底、界面文案和数据里。缓解：U11 先在旧卡组上单独做，并用全仓搜索无残留作为完成条件。
- **次生弹道的生成请求**：现有生成队列只认区域与召唤，新增「子弹」请求后要确认不破坏生成阶段的固定顺序。缓解：U2 的测试断言新子弹在下一步才飞。

## Sources & Research

- 来源文档：`docs/brainstorms/2026-12-11-v0-1-8-cut-collage-requirements.md`；背景材料 `docs/handoffs/handoff-gemini-cut-card-brief.md`。
- 对代码的核对：`src/game/combat/bullets.ts`（命中与弹道）、`src/game/cards/runtime.ts`、`src/game/cards/projectile.ts`、`src/game/cut/cut.ts`、`src/app/game-app.ts` 的 `levelUp`、`src/game/cards/offers.ts`、`src/game/boss/cutmoves.ts`、`src/game/cards/bonuses.ts`。
- 一路独立写计划（只读、不看本计划）与一路独立盘点：已并入的有「命中统一出口是前置工作」「流派按机制而非按数值奖励划分」「精华直接删除」「次生弹道走生成队列、下一步才出现」「保留原型沿用原卡 id」「取消每层配额」「发布 0.2.0 前跑压测」。没有采纳的有：把发布拆成 0.2.0、0.2.1、0.2.2 三次——本计划只发一次，避免多发一次试玩包。另一路 Gemini 因额度用尽没有跑成。
