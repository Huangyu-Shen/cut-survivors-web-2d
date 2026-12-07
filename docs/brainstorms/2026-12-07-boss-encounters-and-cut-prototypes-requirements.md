---
title: Boss Encounters and Seven Cut-Card Prototypes - Requirements
type: feat
date: 2026-12-07
topic: boss-encounters-and-cut-prototypes
artifact_type: requirements
source_skill: ce-brainstorm
status: confirmed
---

# Boss Encounters and Seven Cut-Card Prototypes - Requirements

## Goal Capsule

- **Objective:** 玩家在完整三层单局中与三位机制鲜明、含 50% 永久临界变化的 BOSS 对战，并在精英预演与 BOSS 战中清晰遭遇自己所剪卡牌对应的全部 7 套真实战斗原型，全程具备可辨识的战斗可读性。
- **Means:** 在已合入 Area A 的干净主干（`04a3399`）上采用单份蓝图分 3 个可独立全绿并逐段审查的递增阶段交付——先打通跨 BOSS 通用规则与 7 套剪牌原型统一执行器，再对齐三位 BOSS 本体与临界变化，最后接入精英 0.3 倍同源预演并补齐最小可玩可读接线。
- **Product Authority:** 本需求文档仅覆盖 **Area B：三位 BOSS 本体与 7 套 BOSS 剪牌原型**。*How This Work Fits Together* 中其余区域（C–E）为后续候选区，不属本次活跃范围。
- **Open Blockers:** 无。

---

## Product Contract

### Summary

本需求将三层 BOSS 战从单队列静态红圈升级为完整的机制型 BOSS 遭遇与 7 套真实剪牌原型闭环。全部 87 张卡牌的剪卡行为经同一套数据驱动执行器服务于 BOSS 双轨出招与精英 0.3 倍弱化预演，同时补齐 BOSS 战最小可玩可读接线，使三层对局合入主干后即可真机游玩并验证“剪卡塑造 BOSS”的核心钩子。

### Problem Frame

Area A 已在主干 `04a3399` 上清零 87 张玩家战斗牌库欠账并沉淀出可持续地面区域与分阵营召唤底座，但 BOSS 与剪牌承接侧仍停留在早期占位形态：三层 BOSS 共享单一线性队列与通用外观轮廓，无法并行处理专属招式与剪卡招式，50% 临界仅触发一次性招式且无阶段提示，BOSS 2 冲锋与 BOSS 3 引律牵引尚未驱动实体位移，等级修正仍被旧 1.56 封顶截断，数据层还存在剪卡上限 5 张与 6 张的冲突。

更关键的是，全部 7 套 BOSS 剪牌原型目前被折叠为静态圆或静态线预警——占牌库近三分之一的 28 张 `debuff` 卡没有真实负面状态，5 张 `trigger` 卡没有条件反制或经济互动，6 张 `summon` 卡未落地可摧毁敌方附属物，导致玩家剪卡后既难在精英与 BOSS 身上认出原卡身份，也无法体验“拆附属物 vs 强杀 BOSS”与应对多维机制的博弈张力。

### Key Decisions

- **采用“底座先通 + 三段递增交付”推进 Area B** (session-settled: user-approved — chosen over 按层纵向切片或纯规则剥离: 先统一 7 套原型与双轨底座让 BOSS 与精英零返工共享，并在末段闭环 Area C/D 未承接的 BOSS 战实时读图反馈) Governs R13, R14, R16.
- **三位 BOSS 本体与跨 BOSS 规则完全对齐既有 §4 设计蓝图** (session-settled: user-approved — chosen over 保留旧剑雨、单队列或 1.56 等级修正封顶: 建立三层差异化走位主题、50% 永久临界节奏与高练度持续压迫感) Governs R1, R2, R3, R4, R5, R6, R7, R8.
- **28 张 `debuff` 剪牌按原卡身份细分为 4 类上限受控减益** (session-settled: user-directed — chosen over 统一双态减益或纯减速脉冲: 最大化被剪被动卡在 BOSS 身上的辨识度，同时避免无限叠加硬控) Governs R10, R14.
- **5 张 `trigger` 剪牌统一为条件触发窗口并分两类子行为** (session-settled: user-approved — chosen over 全统一受击反击或经济卡完全不出招: `w_retaliate` 保留受击反制，4 张经济卡呼应原卡条件并叠加击败赏金) Governs R11.
- **6 张 `summon` 剪牌生成可被锁定摧毁的敌方附属物** (session-settled: user-approved — chosen over 不可击杀发射器或不抢索敌方案: 落地 R34 的“拆炮台 vs 强杀 BOSS”战术取舍并严守零掉落零分裂边界) Governs R12.
- **精英怪以同源 7 原型 0.3 倍弱化预演保留“剪卡预告”** (session-settled: user-directed — chosen over 维持旧静态预警或取消精英剪卡继承: 确保从精英到 BOSS 对同一张剪卡的行为心智前后一致，并以护栏防止精英喧宾夺主) Governs R13.
- **带有较长持续时长的 `aoe` 剪牌落地为短时持续地面危害区** (session-settled: user-approved — chosen over 全部 `aoe` 一律纯瞬爆: 让毒气、火池等持续型原卡在 BOSS 身上保持可识别的领域感) Governs R9.
- **在 Area B 内补齐最小可玩可读视觉接线而非整块后移** (session-settled: user-approved — chosen over 剥离到无专人承接的后续区域或拉入全套精致纸艺: 保证合入主干后即可真机读懂机制，同时把扩展面板与精致美术严格留在 Area C/D) Governs R14.

<!-- ce-section: work-relationships -->
### How This Work Fits Together

本需求文档独占 **Area B：三位 BOSS 本体与 7 套 BOSS 剪牌原型**。下方外围拆分代表当前对各区域的衔接理解，并非已承诺的固定路线图，后续计划可随时调整、拆分、合并或取消候选项。

- **Area A — 完整战斗牌库闭环**（已在主干 `04a3399` 完成，见 `docs/plans/2026-12-07-0220-feat-complete-combat-card-pool-plan.md`）
  - `Enables` Area B 复用生成请求队列、敌方持久地面区域与分阵营召唤体契约，并移交了敌方召唤体 AI 与玩家命中检测（原 OQ6）。
- **Area C — 完整扩展界面与对局可读性（伤害构成面板、卡牌图鉴、新手提示、增强战报）**
  - `Can proceed independently of` Area B 的纯战斗规则段。
  - `Shares` Area B 透出的 BOSS 阶段、剪卡招式与减益战斗事件流，用于后续战报统计展示。
- **Area D — 11 种召唤专属剪纸视觉与 2000 怪合批渲染 / Mac 流畅度压测**
  - `Can proceed independently of` Area B 推进 2000 怪压测。
  - `Depends on` Area B 的三位 BOSS 轻量几何轮廓与敌方召唤体接入，后续可替换为更精细的专属纸艺。
- **Area E — 双姿态全卡平衡校准与发给朋友的单文件最终打包**
  - `Depends on` Area A–D 全部合入，以覆盖三层完整 BOSS 机制与 7 套剪牌原型的全量平衡与发布验收。

### Requirements

**跨 BOSS 调度、临界阶段与成长规则**

- R1. 每位 BOSS 生命首次跌至 50% 或以下时须永久切换至强化招式循环并发出一次 1 秒阶段切换提示，切换期间不回血、不无敌且不中断正在生效的预警。
- R2. BOSS 战须采用独立双轨排程，同一时间最多并行 1 个 BOSS 专属高危招式与 1 个剪卡高危招式，且任意两次起手均遵守本层最短施法间隔（1.5 / 1.2 / 1.0 秒）与最小预警时长（≥ 0.6 秒）。
- R3. 整局最多 6 张被剪卡牌须全部进入 BOSS 剪卡招式池并按同类衰减规则缩放，统一消除数据层 5 张与 6 张的上限冲突。
- R4. BOSS 与精英的等级修正倍率在主角有效等级高于参考等级时须按每级 +7% 持续上调而不设 1.56 封顶，低于参考等级时维持既有下限曲线。
- R5. 三位 BOSS 均须免疫击退、即死、变形与普通怪处决效果，且专属招式不召唤掉落经验或金币的普通小怪。

**三位 BOSS 本体机制对齐**

- R6. 第一层 BOSS 断律巡狩者须按 `docs/brainstorms/not-old-not-new/encounters-characters-2026-12-06.md` §4.2 运行十字锋线与三缺口扩张剑环循环并移除旧版 `sword-rain`，50% 临界后永久启用旋转 45° 的二段十字与剑环缺口逐轮轮换。
- R7. 第二层 BOSS 裂隙中枢须按 `docs/brainstorms/not-old-not-new/encounters-characters-2026-12-06.md` §4.3 运行入射后折射依次结算的棱镜交叉阵（50% 临界后永久增为三段）、驱动 BOSS 实体位移的折返撞角（冲锋→终点停顿 0.6 秒→慢速折返）与 4–6 枚带闪避空隙的移动棱镜弹幕。
- R8. 第三层 BOSS 终律核心须按 `docs/brainstorms/not-old-not-new/encounters-characters-2026-12-06.md` §4.4 运行持续 3.2 秒的经纬裁决网危害区、双向旋转的双螺旋判刃弹幕、含 1.0 秒可反向挣脱向心牵引与中心爆发的引律塌缩阵，并在 50% 临界时触发一次安全区同色连线重排与留有逃生通道的一次性终幕弹幕。

**7 套 BOSS 剪牌原型真实动作**

- R9. 剪牌原型 `projectile`、`dash`、`aoe`、`zone` 须分别执行真实战斗动作：`projectile` 发射受单招与同屏上限约束的敌方弹体，`dash` 驱动施法者沿预警路径真实位移并结算接触伤害，`zone` 与持续时长 ≥ 1.5 秒的 `aoe` 落地为按跳频伤主角的敌方持久危害区，短时或瞬时 `aoe` 执行预警后范围瞬爆。
- R10. 剪牌原型 `debuff`（28 张卡）须按数据配置映射到 4 类限时负面状态（移动减速、受击易伤破甲、武器攻频缓速、奇点微牵引），每类状态均设生效上限与刷新不叠乘规则，避免造成无法反制的硬控。
- R11. 剪牌原型 `trigger`（5 张卡）须提供带范围预警的限时条件触发窗口：`w_retaliate` 在窗口内承受玩家伤害时爆发近身反击波，4 张经济卡（`e_gamble`、`e_idle`、`e_roam`、`p_chest`）在窗口内呼应各自原卡行为条件触发轻惩或赏金互动，并按同类衰减叠加本层 BOSS 击败赏金。
- R12. 剪牌原型 `summon`（6 张卡）须生成符合 `docs/brainstorms/not-old-not-new/2026-12-06-six-schools-content-baseline-requirements.md` R34 的可摧毁敌方附属物，具备真实生命值、独立敌方 AI 且可被玩家武器与友方召唤物锁定拆毁，同时严格不计入普通怪密度、不掉落经验金币或道具、不触发分裂并在施法 BOSS 阵亡时立即全清。

**精英同源预演、最小可读接线与分阶段纪律**

- R13. 精英怪（猎手与镇域守卫）须按 `docs/brainstorms/not-old-not-new/encounters-characters-2026-12-06.md` §3.3 复用同一套 7 原型执行器，以 0.3 倍弱化强度预演最近被剪的最多 2 张卡，并施加精英安全护栏（附属物上限 1 个、冲锋短距且不与自身镇域或猎袭同时封死唯一安全区）。
- R14. 舞台与战斗 HUD 须补齐最小可玩可读接线：50% 临界 1 秒横幅提示、主角 4 类减益状态图标与脚底提示、终审安全区同色连线与冲锋预警轨迹、BOSS 血条下方当前出手剪卡纸条高亮，以及三位 BOSS 各自的轻量几何轮廓区分。
- R15. 全部 BOSS 招式、减益幅度、触发条件、附属物属性与精英缩放均须数据驱动且零硬编码常量，严格遵守主干单帧五阶段循环、逻辑与渲染层隔离边界及既有战斗几何不变式。
- R16. 交付严格按 3 个独立全绿并经独立 `ce-code-review` 的递增阶段推进：阶段 1 交付跨 BOSS 通用规则与 7 套剪牌原型统一执行器，阶段 2 交付三位 BOSS 本体机制与 50% 永久临界，阶段 3 交付精英 0.3 倍同源预演与最小可读视觉接线。

```mermaid
flowchart TB
  Sealed["已剪卡牌快照 (最多 6 张 / 精英取近 2 张)"] --> Exec["7 套剪牌原型统一执行器"]
  Exec --> BossCut["BOSS 剪卡轨 (1+1 双轨并行)"]
  Exec --> ElitePreview["精英 0.3x 弱化预演 + 安全护栏"]
  BossOwn["BOSS 专属轨 (50% 永久临界)"] --> BossFight["BOSS 战结算与最小可读反馈"]
  BossCut --> BossFight
  Exec --> ZonePrim["Area A 敌方持久区原语"]
  Exec --> SummonPrim["Area A 分阵营召唤体原语 + 敌方 AI/受击"]
  Exec --> HeroDebuff["主角 4 类限时减益状态"]
```

### Key Flows

- F1. BOSS 1+1 双轨出招与 50% 永久临界切换流
  - **Trigger:** 玩家确认进入传送门开启本层 BOSS 战，并在战斗中将 BOSS 生命打至 50% 或以下。
  - **Steps:** 进门瞬间锁定最多 6 张已剪卡与无封顶等级修正血量 → 专属轨与剪卡轨按各自冷却与本层最短施法间隔独立起手（同屏最多 1+1 个高危招）→ 生命首次跌破 50% 时发出 1 秒临界横幅提示并永久切换专属轨至强化招式循环，当前预警正常结算不中断 → 击杀 BOSS 后清空其残留预警、弹体、持久区与附属物，结算赏金并推进下一层或通关。
  - **Outcome:** 三层 BOSS 战在零剪卡与满剪卡下均保持可读节奏与鲜明二阶段压迫感。
  - **Covered by:** R1, R2, R3, R4, R5, R6, R7, R8, R14

- F2. 7 套剪牌原型执行与主角状态交互流
  - **Trigger:** BOSS 剪卡轨按顺序轮到一张被剪卡牌起手。
  - **Steps:** HUD 高亮对应被剪卡纸条并展示 ≥ 0.6 秒预警 → 预警结束按原卡所属原型触发真实动作（发弹、实体冲锋、持续/瞬爆危害区、挂接 4 类限时减益之一、展开 2 秒条件触发窗、或生成可摧毁敌方附属物）→ 主角在受到减益时于脚底与状态栏获得对应提示并受封顶数值约束，或通过走位/停手/先拆附属物完成反制。
  - **Outcome:** 每类被剪卡均呈现出贴合原卡身份且可学习应对的差异化威胁。
  - **Covered by:** R2, R9, R10, R11, R12, R14

- F3. 精英 0.3 倍同源剪卡预告流
  - **Trigger:** 本层在玩家已剪过至少 1 张卡后生成猎手或镇域守卫精英。
  - **Steps:** 精英拉取最近被剪的最多 2 张卡并接入同一套 7 原型执行器 → 按 0.3 倍强度与精英护栏（附属物上限 1 个、短距轻冲、不与自身镇域/猎袭叠加封死安全区）释放剪卡预告 → 精英被击杀后清理其附属物与预警，不改动后续 BOSS 构成。
  - **Outcome:** 玩家在进入传送门前即可通过精英提前预习所剪卡牌的真实招式形态。
  - **Covered by:** R4, R13

- F4. 终律核心引律塌缩与终审重排流
  - **Trigger:** 第三层终律核心释放引律塌缩阵或首次进入 50% 临界触发终审。
  - **Steps:** 塌缩阵在 1.0 秒预警期内标记外边界并施加严格弱于主角移速的向心牵引，随后在中心引爆 → 50% 终审时先完整展示安全区，再以同色连线指示固定重排方向，重排完成后释放一轮留有逃生通道的一次性终幕弹幕。
  - **Outcome:** 高潮战斗依赖读图与走位规划取胜，而非不可躲避的数值碾压。
  - **Covered by:** R1, R8, R14

### Acceptance Examples

- AE1. 50% 永久临界与零剪卡三层完整通关
  - **Covers:** R1, R5, R6, R7, R8
  - **Given:** 玩家整局剪卡 0 次，依次挑战第 1、2、3 层 BOSS。
  - **When:** 每位 BOSS 生命跌破 50% 后持续战斗多轮循环直至击败。
  - **Then:** 每位 BOSS 仅在首次跌破 50% 时触发一次 1 秒临界提示且不回血不无敌；此后多轮循环持续使用强化招式（巡狩者双裁与缺口轮换、中枢三段折射、核心终审一次终幕弹幕后恢复常规循环），且 BOSS 1 不再出现旧版 `sword-rain`。

- AE2. 1+1 双轨并行、6 张剪卡与无封顶等级修正
  - **Covers:** R2, R3, R4
  - **Given:** 玩家整局已剪 6 张不同卡牌，且主角有效等级高于本层 BOSS 参考等级 12 级。
  - **When:** 进入传送门开战并连续推进多个施法周期。
  - **Then:** BOSS 血量修正高于旧 1.56 上限（按 +7%/级计算）；全部 6 张剪卡均进入剪卡轨循环；任意时刻场内最多同时存在 1 个专属高危招与 1 个剪卡高危招，且所有起手均满足层间最短间隔与 ≥ 0.6 秒预警。

- AE3. 4 类减益封顶与不无限叠乘
  - **Covers:** R10, R14
  - **Given:** BOSS 携带分别映射至减速、易伤破甲、攻频缓速、奇点微牵引的被剪 `debuff` 卡。
  - **When:** 玩家连续两次命中同类减益圈，以及同时命中不同类别减益圈。
  - **Then:** 对应负面状态在主角脚底与 HUD 可见；同类重复命中仅刷新持续时间而不突破单类上限，奇点微牵引期间玩家向外移动仍能净脱离。

- AE4. `trigger` 双类子行为与经济卡赏金
  - **Covers:** R11
  - **Given:** BOSS 同时继承被剪的 `w_retaliate` 与一张经济卡（如 `e_idle` 或 `e_gamble`）。
  - **When:** `w_retaliate` 2 秒触发窗内玩家命中 BOSS；经济卡触发窗内玩家满足或规避其条件；随后击杀 BOSS。
  - **Then:** `w_retaliate` 窗口受击立即爆出近身反击波，停手或拉远可无伤规避；经济卡触发窗按其条件结算对应轻惩或赏金互动，且击败 BOSS 时发放按同类衰减计算的额外经济赏金。

- AE5. 可摧毁敌方附属物与零掉落清理边界
  - **Covers:** R12
  - **Given:** BOSS 继承 `w_turret` 与 `s_firefly` 两张 `summon` 剪卡并成功召唤出红色敌方附属物。
  - **When:** 玩家武器击杀其中一只附属物，随后在另一只存活期间击杀 BOSS。
  - **Then:** 敌方附属物可被玩家武器与友方召唤物锁定扣血并击杀，死亡时掉落 0 经验、0 金币、0 道具且不触发萤火虫分裂；BOSS 阵亡同帧残留附属物全部清除。

- AE6. 精英 0.3 倍同源预演与安全护栏
  - **Covers:** R13
  - **Given:** 玩家最近剪过一张 `summon` 卡与一张 `dash` 卡，场内刷新镇域守卫精英。
  - **When:** 精英在镇域展开后按节奏释放剪卡预告。
  - **Then:** 精英复用同一套原型以 0.3 倍弱化强度释放（最多召唤 1 只附属物、冲锋为短距轻冲），且不与自身镇域同时封死唯一安全区。

- AE7. 终律核心牵引可挣脱与折返撞角实体位移
  - **Covers:** R7, R8, R14
  - **Given:** 玩家分别面对裂隙中枢释放折返撞角与终律核心释放引律塌缩阵。
  - **When:** 撞角预警结束，以及塌缩阵 1.0 秒牵引期间玩家沿背离中心方向全速移动。
  - **Then:** 裂隙中枢实体沿预警路径冲锋至终点停顿 0.6 秒后慢速折返；塌缩阵牵引期内玩家相对中心距离持续净增加并可在中心引爆前脱离外边界。

### Success Criteria

- 零剪卡与满 6 剪卡两种极端构筑下，三层 BOSS 均可完整跑通双阶段机制、击杀过层与第 3 层通关结算，无死锁、无越界、无不可躲避全屏封杀。
- 87 张名册卡牌中任一卡被剪后，在精英预告与 BOSS 战中均能稳定映射到 7 套真实原型之一并展现可辨识行为，无回退到无意义静态红圈的孤岛卡。
- 3 个交付阶段各自独立全绿通过类型检查、单元测试、单文件构建与层边界检查，并逐段通过独立 `ce-code-review`；真机三层游玩中 50% 临界、4 类减益、终审连线、当前剪卡高亮与三位 BOSS 轮廓清晰可读。

### Scope Boundaries

- **Deferred for later:** Area C（伤害构成面板、卡牌图鉴、新手提示、增强战报）、Area D（11 种召唤专属精致剪纸美术与 2000 怪合批渲染 / Mac 流畅度压测）、Area E（全卡双姿态平衡校准与发给朋友的单文件最终打包），详见 *How This Work Fits Together*。
- **Outside this requirements scope:** 修改冻结的 87 张卡牌名册身份（`data/card_roster.json`）、新增玩家主动闪避/技能按键、恢复已退休硬编码玩法常量，或让 BOSS 专属机制召唤掉落资源的普通小怪。

### Dependencies / Assumptions

- **主干前置依赖:** 直接基于已完成 Area A（M1–M3）的干净主干 `04a3399`，复用已合入的 `enqueueSpawn`、`ActiveZone.fromEnemy`、`SummonInstance.fromCut`、既有 `ActiveWarning.pull` 牵引渲染、红色敌方召唤染色及 `EVT_BOSS_PHASE` 音效挂钩。
- **已核实前置注意点:** 经代码核实，当前 `src/game/summons/engine.ts` 中的移动阶段尚未过滤 `fromCut` 敌方召唤体，规划敌方附属物 AI 与玩家武器受击接入时须显式分流敌我召唤体移动与目标锁定。
- **默认假设:** 三位 BOSS 战内普通怪刷新密度与提前召唤赏金公式沿用主干既有设定，仅在经济卡剪卡赏金与 50% 临界/双轨规则上按本契约补齐。

### Outstanding Questions

- **Resolve Before Planning:** 无。
- **Deferred to Planning:**
  - 28 张 `debuff` 卡到 4 类减益（减速 / 易伤破甲 / 攻频缓速 / 奇点微牵引）的逐卡数据映射表与各自默认幅度、上限及持续时长。
  - 4 张经济卡（`e_gamble`、`e_idle`、`e_roam`、`p_chest`）在 2 秒 `trigger` 窗口内的具体行为判定条件、轻惩或赏金互动数值与 `cut_bounty` 衰减参数。
  - 各剪牌原型的单招与同屏子物体上限、BOSS 战同屏危害总面积上限及精英 0.3 倍护栏的具体阈值配置。
  - 敌方 `fromCut` 附属物的血量/伤害缩放公式、独立 AI 分流（修正 `stepSummonsMove` 漏过滤问题）及玩家弹体/近战/区域/友方召唤物的统一命中与索敌接入设计。
  - 3 个交付阶段内部的实现单元拆分，以及三位 BOSS 轻量几何轮廓与主角 4 类减益提示的具体纸片绘制参数。

### Sources / Research

- `docs/brainstorms/not-old-not-new/encounters-characters-2026-12-06.md`（§3.3 精英共同规则、§4.1–§4.4 三位机制型 BOSS 完整招式与 50% 临界蓝图）
- `docs/brainstorms/not-old-not-new/2026-12-06-six-schools-content-baseline-requirements.md`（R34 可摧毁剪卡召唤附属物规则）
- `docs/plans/2026-12-07-0220-feat-complete-combat-card-pool-plan.md`（Area A 交付记录、KTD2 生成请求队列与 OQ6 遗留项、Area A–E 全局关系）
- `docs/solutions/logic-errors/combat-stop-distance-and-center-query-geometry.md`（明确为 Area B 沉淀的停止距离内缩裕量与变半径体接触几何不变式）
- `src/game/boss/fight.ts`、`src/game/boss/cutmoves.ts`、`src/game/boss/boss1.ts`、`src/game/boss/moves.ts`、`data/bosses.json`、`data/constants.json`（现状核实：单队列预警、静态 7 原型、`maxCuts: 5` vs `6` 冲突、`1.56` 等级修正封顶、未接通 `EVT_BOSS_PHASE` 与 `ActiveWarning.pull`）
- `src/game/combat/spawns.ts`、`src/game/combat/zones.ts`、`src/game/summons/engine.ts`（现状核实：敌方持续区已可伤主角；`stepSummonsMove` 尚未跳过 `fromCut`，规划阶段需显式分流敌方附属物移动）
- `src/game/enemies/elites.ts`（现状核实：已调用 `cutMoves` 并乘 `eliteMoveScale = 0.3`）
- `src/render/stage.ts`、`src/render/warnings.ts`、`src/render/fx/figures.ts`、`src/ui/screens/hud.ts`、`src/audio/sfx.ts`（现状核实：`fromCut` 红色染色、`pullFlows`、`EVT_BOSS_PHASE` 音效已就位；三位 BOSS 目前共用 `makeBoss` 轮廓）
