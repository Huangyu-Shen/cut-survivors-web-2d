---
title: Boss Encounters and Seven Cut-Card Prototypes - Plan
type: feat
date: 2026-12-07
topic: boss-encounters-and-cut-prototypes
origin: docs/brainstorms/2026-12-07-boss-encounters-and-cut-prototypes-requirements.md
artifact_contract: ce-unified-plan/v1
artifact_readiness: implementation-ready
product_contract_source: docs/brainstorms/2026-12-07-boss-encounters-and-cut-prototypes-requirements.md
execution: code
---

# Boss Encounters and Seven Cut-Card Prototypes - Plan

## Goal Capsule

- **Objective:** 玩家在完整三层单局中与三位机制鲜明、含 50% 永久临界变化的 BOSS 对战，并在精英预演与 BOSS 战中清晰遭遇自己所剪卡牌对应的全部 7 套真实战斗原型，全程具备可辨识的战斗可读性。
- **Means:** 在已合入 Area A 的干净主干（`04a3399`）上采用单份蓝图分 3 个可独立全绿并逐段审查的递增阶段交付——先打通跨 BOSS 通用规则与 7 套剪牌原型统一执行器，再对齐三位 BOSS 本体与临界变化，最后接入精英 0.3 倍同源预演并补齐最小可玩可读接线。
- **Product Authority:** 需求文档 `docs/brainstorms/2026-12-07-boss-encounters-and-cut-prototypes-requirements.md`，仅覆盖 **Area B：三位 BOSS 本体与 7 套 BOSS 剪牌原型**。Area C–E 不属本次范围。
- **Open Blockers:** 无。
- **Execution profile:** 单一开发 AI 按 `ce-work` 串行实现（M1 → M2 → M3），每个里程碑从最新干净 `main` 切特性分支（`feat/b-m1-cut-executor`、`feat/b-m2-bosses`、`feat/b-m3-elite-readability`），本地门禁全绿后**立即停下汇报**，等独立 `ce-code-review` 与合入后再领下一段。不合并、不推送、不提前实现后续里程碑。开工前须确认本需求与本计划已在 `main` 上（当前工作区有未提交的文档改动，由 Huangyu 决定如何入库，开发 AI 不得代为处理）。
- **Stop conditions:** 出现以下任一情况即停下上报，不自行改方向：
  1. 实现某条 R 需要修改 `data/card_roster.json`、新增玩家按键，或改变 `stepRun` 五阶段顺序。
  2. 需要删除、跳过或放宽 `tests/unit/tools/no-hardcoded-constants.test.ts`、`no-skipped-tests.test.ts`、`docs-structure.test.ts`、`tests/unit/architecture/boundaries.test.ts` 中任一守卫。
  3. 本计划的数值使某条验收样例在数学上无法成立（调整数据值可以，须在汇报中列明；改规则语义不可以）。
  4. 本计划 Baseline Facts 与实际代码不符且影响设计。
  5. 同一里程碑审查 2 轮仍未收敛（按 `AGENTS.md` 呈报 Huangyu 拍板）。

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
- **Deferred to Planning:** 原列 5 项，已全部在 Planning Contract 中定案：
  1. 28 张 `debuff` 映射、幅度、上限、时长 → KTD7。
  2. 经济卡与 `w_retaliate` 触发判定、数值、`cut_bounty` → KTD8。
  3. 单招/同屏上限、危害面积预算、精英护栏 → KTD6、KTD10。
  4. 敌方 `fromCut` 附属物缩放、AI 分流、命中与索敌 → KTD9。
  5. 三阶段单元拆分、轮廓与减益提示绘制参数 → Implementation Units、KTD12。

### Sources / Research

- `docs/brainstorms/not-old-not-new/encounters-characters-2026-12-06.md`（§3.3 精英共同规则、§4.1–§4.4 三位机制型 BOSS 完整招式与 50% 临界蓝图）
- `docs/brainstorms/not-old-not-new/2026-12-06-six-schools-content-baseline-requirements.md`（R34 可摧毁剪卡召唤附属物规则）
- `docs/plans/2026-12-07-0220-feat-complete-combat-card-pool-plan.md`（Area A 交付记录、KTD2 生成请求队列与 OQ6 遗留项、Area A–E 全局关系）
- `docs/solutions/logic-errors/combat-stop-distance-and-center-query-geometry.md`（停止距离内缩裕量与变半径体接触几何不变式）
- `src/game/boss/{fight,cutmoves,boss1,moves}.ts`、`data/bosses.json`、`data/constants.json`
- `src/game/combat/{spawns,zones,bullets,hero}.ts`、`src/game/summons/engine.ts`、`src/game/enemies/{elites,ai,runtime}.ts`
- `src/render/{stage,warnings}.ts`、`src/render/fx/{figures,things}.ts`、`src/ui/screens/hud.ts`、`src/audio/sfx.ts`

---

## Planning Contract

Product Contract preservation: Product Contract unchanged (see origin: docs/brainstorms/2026-12-07-boss-encounters-and-cut-prototypes-requirements.md)

（编辑性处理仅两处：Outstanding Questions 的 Deferred 项改为指向本计划的 KTD；Sources 的现状注记压缩，现状事实移入 Baseline Facts。范围、编号与语义未动。）

### Baseline Facts

基于 `04a3399` 只读核实（本计划阶段未运行任何测试）。

- **BF1 单队列。** `src/game/boss/fight.ts` 中 `stepBossProduce` 仅在 `warnings.length === 0` 时起手；专属招与剪卡招合并为 `boss.moves=[...ownMoves, ...cutMoves]` 顺序轮转。结算后 `boss.wait = move.cooldown + layer.bossCastGap`。
- **BF2 剪卡上限冲突。** `data/bosses.json` `cutMoves.maxCuts: 5`；`data/constants.json` `cut.max_cuts_in_boss: 6`。`startFight` 先按 6 封存，`cutMoves()` 再按 5 切片，第 6 张被静默丢弃。
- **BF3 1.56 封顶位置。** 封顶不是代码常量，而是 `data/constants.json` `boss_scaling.anchors [[-10,0.65],[0,1],[8,1.56]]` 配合 `src/game/boss/boss1.ts` `levelCorrection` 在末锚点处钳制。1.56 = 1 + 0.07×8。精英也用同一函数。倍率目前只乘 BOSS 血量。
- **BF4 `sword-rain` 位置。** 它定义在 `data/bosses.json` 巡狩者 `moves` 中，**不在** `boss1.ts`（`boss1.ts` 只有 `BossMove` 类型、`levelCorrection`、`bossBounty`）。`tests/unit/game/boss1.test.ts` 当前断言“四个招式”与超 8 级 → 1.56。
- **BF5 现有招式数据。** 巡狩者 `sword-rain / piercing-line / sword-ring / double-cut(once .5)`；中枢 `prism-cross / rebound-charge(仅线形预警) / prism-barrage(线形扇) / refraction(once)`；核心 `grid-judgement(瞬爆三圆) / double-helix(8 射线) / collapse(圆 r180，无牵引) / final-verdict(once)`。
- **BF6 `ActiveWarning.pull` 空置。** 类型 `{cx,cy,radius,strength}` 与渲染 `pullFlows`（`src/render/warnings.ts`）已存在，规则层从未赋值或施加。
- **BF7 事件空置。** `EVT_BOSS_PHASE`(12) 与 `EVT_PULL`(17) 已定义并在 `src/audio/sfx.ts` 映射到 `boss_warn`，规则层从未推送。
- **BF8 七原型全静态。** `src/game/boss/cutmoves.ts:13-34` 对 7 原型只产出静态 circle/line；`:48-54` 同类衰减只作用于 `damage`。招式 id 为 `cut:<cardId>`。
- **BF9 `stepSummonsMove` 漏过滤。** `src/game/summons/engine.ts:245-254` 无 `fromCut` 过滤，敌方召唤体会走向最近敌人（含 BOSS）；`stepSummonsProduce`、`focus.ts`、`collectSummonContactHits`、`stepShots`、`splitOnExit` 已跳过 `fromCut`。
- **BF10 敌方召唤占用主角额度。** `src/game/combat/spawns.ts` `materializeSummon` 以主角 `maxTotal(20)/maxPerKind(6)` 限制敌方体，`credits.ts` `summonRoom` 也把它们计入。
- **BF11 敌方体不可被打。** 玩家索敌、`launch`、子弹网格、区域伤害只遍历 `run.enemies.enemies`，`SummonInstance.fromCut` 不在其中。
- **BF12 击退漏免疫。** `src/game/combat/bullets.ts` `launch` 对所有敌人施加 `shot.push`，包括 BOSS。`applyBomb`（`loot/pickups.ts`）已跳过 BOSS。
- **BF13 精英。** `src/game/enemies/elites.ts` `buildScaledEliteMoves` 生成 `elite:cut:<id>`，伤害与几何均 ×`elite_move_scale 0.3`；`elite_recent 2`；全场同时一个精英预警；猎手蓄力/冲刺时跳过；15 秒保底；**未**等待守卫镇域展开（设计 §3.2 要求先展开）。
- **BF14 清理缺口。** `src/game/layers/transition.ts` `advanceLayer` 不清 `run.enemyShots` / `run.bullets`；通关路径只清 `boss.warnings`。`EnemyShot`（`enemies/ai.ts`）无归属字段，`left` 是剩余**距离**。
- **BF15 速度与伤害挂点。** `refreshRunStats` 每次覆盖 `player.speed`（减益不可改写它）；`movePlayer` 用 `player.speed`；`stepRunCards` 对非经济卡按冷却加成缩放 `stepDt`；主角受击经 `queueHeroHit`（同步内取最高）→ `resolveHeroStepHit`。
- **BF16 卡牌普查。** 87 = debuff 28 + trigger 5 + summon 6 + dash 2 + zone 5 + projectile 19 + aoe 22。aoe 中 `duration ≥ 1.5` 者 6 张（`w_gas`、`w_firepool`、`w_storm`、`w_linger`、`w_orbit`、`w_aura`），瞬爆 16 张。`boss.params` 必须全为数字。
- **BF17 缺字段。** `w_retaliate` boss 参数无 `duration`；`w_turret` 无 `life`/`speed`；其余召唤卡用 `life` 表示生命；`w_drone` 无射击字段；经济 trigger 卡无伤害/金额字段。
- **BF18 视觉。** 三位 BOSS 共用 `makeBoss(radius)`（`src/render/fx/figures.ts:56`，在 `src/render/stage.ts` 仅按半径重建）；敌方召唤已红色染色；HUD BOSS 铭牌在 `(560,92,480,82)`，剪卡纸条在其右侧 `x≥1068`，重绘键为 name/note/cuts。
- **BF19 来源冲突（以已确认需求为准）。** `not-old-not-new` 数值基线与六学派 R18 称经济卡**不**追加剪卡赏金，本需求 R11 要求追加；数值基线 §6.2 血量公式（+5% 后 +2%）与 R4 的 +7% 不同；数值基线 §5 的 BOSS 战怪上限 24 与 `data` `enemyCapMax 200` 不同（按需求默认假设沿用主干）。

### Key Technical Decisions

- **KTD1. 无封顶等级修正靠一个数据键外推。** `data/constants.json` `boss_scaling.above_ref_per_level: 0.07`；`levelCorrection` 在差值超过末锚点时返回 `last.mult + above_ref_per_level × (diff − last.diff)`。下限与中段不变。12 级超出 → 1.84。应用位置不变（不新增伤害缩放）。Governs R4.
- **KTD2. `maxCuts` 两处同为 6，读取器强制相等。** `data/bosses.json` `cutMoves.maxCuts` 改 6；content 读取时若与 `cut.max_cuts_in_boss` 不等则抛错。Governs R3.
- **KTD3. 双轨 = 两个独立游标 + 一个全局起手间隔。** `BossState` 改为 `tracks: { own, cut }`，各含 `moves/next/wait`；`ActiveWarning` 增 `track: 'own'|'cut'` 与 `castId`。轨道“忙”的定义（唯一判定函数）：存在本 `castId` 的预警、待落地请求、持久区、弹体、冲锋或触发窗任一项。忙结束后该轨 `wait = move.cooldown`。任意两次起手间隔 ≥ `layer.bossCastGap`；两轨同时就绪时，就绪等待更久者先起手（平局专属优先），避免饿死。附属物与减益状态**不**占轨（它们分别由数量上限与状态上限约束）。预警时长下限沿用 content 校验 ≥ 0.6。剪卡 id 前缀 `cut:` 保留。Governs R2.
- **KTD4. 50% 临界是一次性状态翻转。** 在 Cleanup+Record 阶段检测 `hp ≤ maxHp × critical.threshold`（且未死）：置 `boss.critical = true`、推一次 `EVT_BOSS_PHASE`、`boss.noticeLeft = critical.notice(1.0)`。不回血、不无敌、不清任何预警。专属轨在当前招结束后改用 `critical.entry`（一次性，可空）→ `critical.moves` 循环。删除 `once` / `hpTrigger` 机制与相关字段。剪卡轨不受影响（设计 §4.1：不新增剪卡招、不提高剪卡伤害）。Governs R1.
- **KTD5. 免疫规则按“身体类别”而非逐招判断。** `launch` 对 `boss` 与附属物身体跳过 `push`；BOSS 压入时置 `immuneToExecute: true`，处决与炸弹沿用该标记/既有 boss 跳过。开发时 grep 即死/变形类效果，若发现未走该标记的路径一并收口。BOSS 专属招数据中不允许任何生成普通怪的动作类型（读取器的动作白名单不含它）。减速不在 R5 清单内，保持现状。Governs R5.
- **KTD6. 统一执行器：数据 → `CutAction` 判别联合 → 单一结算入口。** `cutmoves.ts` 把每张卡编译为 `{ id, castWarning, cooldown, weaken, action }`，`action.kind ∈ projectile | dash | burst | zone | debuff | trigger | summon`；由 `card.boss.prototype` 与数值字段决定，**`src/game/` 内零 `card.id` 分支**。BOSS 与精英只在传入的 `CastProfile`（缩放系数、上限、是否发赏金）上不同。规则：
  - `projectile`：`count = min(params.count, caps)`，朝起手时主角快照扇形发射（`fanStep`），距离 `min(lineMax, speed×life)`，走敌方弹体队列。
  - `dash`：走共享冲锋原语（KTD11）；`count>1`（`s_hopper`）为连续多段，每段重新预警 ≥ 0.6。
  - `aoe`：`params.duration ≥ cutMoves.persistThreshold(1.5)` → `zone`，否则 `burst`（预警后一次结算，保留现有几何）。
  - `zone`：`enqueueSpawn` 敌方区，时长 `min(duration, caps.maxZoneSeconds)`，跳频 `cutMoves.zoneTick`。
  - 衰减 `max(decayFloor, decay^k)`（k = 同原型已出现次数）统一乘到：伤害、减益幅度、触发惩罚与赏金、附属物血量与伤害。数量与时长不衰减。
  - 上限与预算（`bosses.json` `cutMoves.caps`，见数据表）：单招弹体 8、同屏剪卡弹体 40（总量仍受层 `maxEnemyShots`）、单招区 3、区时长 5s、单招附属物 3、同屏附属物 6、附属物移速 150、危害总面积 500000 px²（≈ 1600×900 的 35%）。超量裁剪数量；若起手会使“未结算预警 + 敌方区”面积超预算，或安全点检查失败，则剪卡轨延后 `caps.retryDelay` 再试，专属轨不受影响。面积按保守法求和（不扣重叠）。
  - **安全点检查（BOSS 与精英共用）：** 以主角为心、半径 = 预警时间内可达距离（计入当前减速与牵引），取 `caps.safeSamples(16)` 个方向点加原地，至少一点（含主角半径）不在任何现存与拟放置危害内。
  - 单招自身面积不得超过预算（content 测试遍历 87 张保证），避免永久饿死。
  Governs R3, R9, R15. Resolves Deferred 3（BOSS 部分）。
- **KTD7. 减益 = 每张卡一个语义数值字段。** 28 张 `debuff` 卡的 `boss.params` 恰好含以下之一，字段值即默认幅度；读取器强制“恰好一个”。不用卡牌 ID 表、不用字符串、不用类型编号。

  | 类 | 字段 | 默认 / 上限 | 卡（计数） |
  |---|---|---|---|
  | 移动减速 | `slowDebuff` | 0.25 / 0.35（`s_boar` 取 0.35） | `p_slowaura` `s_boar` `p_speed` `p_duration` `p_area` `p_evasion` `p_regen`（7） |
  | 易伤破甲 | `vulnerableDebuff` | +0.20 / +0.30 | `p_might` `p_crit` `p_focus` `p_armor` `p_vitality` `p_shield` `p_curse` `p_lifesteal` `p_revive`（9） |
  | 攻频缓速 | `attackSlowDebuff` | 0.20 / 0.30 | `p_haste` `p_projspeed` `p_amount` `p_resonance` `p_growth` `p_comprehension` `p_luck` `p_invuln`（8） |
  | 奇点微牵引 | `pullDebuff` | 35 / 45 px/s | `w_singularity` `p_magnet` `p_greed` `p_leftover`（4） |

  合计 28。持续时间 = 卡 `boss.params.duration`（现值 3–5s），上限 `debuffs.maxSeconds: 5`。预警结束时主角在圈内（圈心 = 起手时主角位置）才生效。同类再命中：剩余时间取较大值、幅度取较大值后钳上限，**永不相加**；异类并存。`s_boar` 另有 `damage: 8` 照常结算，其 `slowPercent` 字段由 `slowDebuff` 取代。生效点：减速乘在 `movePlayer`（不改写 `player.speed`）；易伤乘在 `resolveHeroStepHit` 的护盾/护甲之前；攻频缓速乘在非经济武器 `stepDt`；牵引在 Move 阶段把主角推向圈心且不越过圈心。可挣脱不变式（content 测试硬拦）：`最低角色移速 × (1 − slowCap) − pullCap − collapsePull > 0`（200×0.65 − 45 − 70 = 15）。过层、通关时清空。Governs R10. Resolves Deferred 1.
- **KTD8. 触发窗 = 条件字段决定行为，Consume 结算。** 窗口在预警结束后打开，时长 = `boss.params.duration`（`w_retaliate` 补 2）。所有惩罚只伤圈内主角，走 `queueHeroHit`，每窗最多一次。

  | 卡 | 条件字段 | 窗内判定 | 结果 |
  |---|---|---|---|
  | `w_retaliate` | `counterOnDamage: 1` | 施法者 HP 相对开窗/上帧下降（圈心跟随施法者） | **同步内**以施法者为心爆发半径 `radius`(180) 反击波，伤害 `damage`(25) |
  | `e_idle` | `punishStillFor: 0.8` | 在圈内且移速 < `trigger.stillSpeed`(20) 累计达 0.8s | 轻惩 `punishDamage: 10` |
  | `e_roam` | `punishMoveFor: 1.2` | 在圈内且移速 > `trigger.movingSpeed`(80) 累计达 1.2s | 轻惩 `punishDamage: 10` |
  | `e_gamble` | `wagerKills: 2` | 窗内普通怪/精英击杀数（附属物不计） | 达成：随机 `bountyMin 10`–`bountyMax 30` 金（用 run rng）；到期未达成且在圈内：`punishDamage: 10` |
  | `p_chest` | `chestOffset: 150`、`chestRadius: 40` | 开窗时在偏移处放宝箱标记（钳在场内），主角触碰 | `bountyGold: 20` 金；错过无惩罚 |

  击杀数在 Cleanup 累计，到期判定与惩罚在下一步 Consume；`w_retaliate` 的检测放在 `launch`/`stepBullets`/`stepZones`/召唤结算之后、`resolveHeroStepHit` 之前。每张卡每场窗内金币最多发 `trigger.maxPayouts: 3` 次，防拖延刷金。惩罚与金额乘衰减系数（金额取整向下）。
  **击败赏金：** 4 张经济卡各带 `cutBounty: 20`；BOSS 死亡时在 `stepBossLifecycle` 追加 `Σ floor(cutBounty × 衰减系数)`，系数与 KTD6 同一套（按 trigger 原型内顺序）。精英不发任何窗内金币与击败赏金。Governs R11. Resolves Deferred 2.
- **KTD9. 敌方附属物 = `SummonInstance(fromCut)` 管行为 + 一个可受击“身体” `EnemyInstance`。**
  - 生成：Spawn 阶段 `materializeSummon` 对敌方请求同时创建 `SummonInstance` 与身体（`EnemyInstance.proxyOf = summon.id`，`damage 0`、`speed 0`、`immuneToExecute`）。
  - 单一写者：**HP 只写身体**（玩家全部伤害路径天然命中它），Cleanup 阶段回写 `summon.hp`；**位置只写召唤体**（敌方 AI），同一 Move 阶段复制到身体。
  - 身体排除清单（用一个共享谓词 `isAttachment(e)`）：刷怪上限与 `countEnemiesByKind`、`startFight` 怪群截断、敌人 AI 与分离、接触伤害、击退、炸弹、`killsThisStep` / 掉落 / 经验 / 击杀事件、普通怪合批渲染。保留：索敌、`launch`、子弹、区域、友方召唤锁定与伤害。
  - AI 分流：`stepSummonsMove` 跳过 `fromCut`（修 BF9）；新模块 `src/game/summons/hostile.ts` 追主角。数据字段决定行为：有 `fireRate` → 射手（`range` 内停在 `range − 1` 并射敌方弹）；否则近身者，按身体半径和判接触、间隔 `summons.contactInterval`；无 `speed` → 原地炮台。遵守 `d > 0` 与停距内缩不变式。
  - 缩放：`hp = params.hp × summons.hpByLayer[layer] × 衰减 × profile.scale`；`damage = params.damage × layer.damageMultiplier × 衰减 × profile.scale`；移速 `min(params.speed, caps.summonSpeed)`；寿命 `params.duration`。数据把召唤卡 `life` 改名 `hp`，`w_turret` 补 `hp: 20`，`w_drone` 补 `fireRate: 0.8`、`range: 300`。
  - 额度：敌方体不占主角 `maxTotal/maxPerKind`，`summonRoom` 不计它们（修 BF10）；只受剪卡上限。
  - 永不分裂（沿用 `splitOnExit` 跳过 `fromCut`）。
  Governs R12. Resolves Deferred 4.
- **KTD10. 归属清理与精英护栏。** `SummonInstance`、`ActiveZone`、`EnemyShot`、待落地请求、预警、触发窗、冲锋都带 `casterId`；唯一函数 `purgeCasterArtifacts(run, casterId)` 在施法者死亡的**同一步** Cleanup 调用（BOSS 与精英共用），`advanceLayer` 与通关路径另清全部敌方弹体、区、附属物、减益。精英 `CastProfile`（`constants.json` `cut`）：`elite_move_scale 0.3` 乘伤害、减益幅度、附属物血量/伤害、区与爆发半径；数量 `max(1, ceil(count×0.3))` 再钳 `elite_max_summons 1`、`elite_max_shots 3`、`elite_max_zones 1`；冲锋距离 `min(range×0.3, elite_dash_distance 180)`；预警时长**不**缩短。守卫镇域展开前不放剪卡招；猎手自身蓄力/冲刺与剪卡冲锋互斥；安全点检查把守卫镇域圆与猎手冲刺走廊当作已占用危害；进入 BOSS 战后精英不再起手剪卡招（保证 1+1）。Governs R12, R13. Resolves Deferred 3（精英部分）。
- **KTD11. 一个冲锋原语。** `src/game/boss/dash.ts`：预警锁定起点与方向 → Move 阶段推进**施法者实体本体** → 可选终点停顿 → 可选返回。伤害按半径和 + 扫掠线段判定（防高速穿透），去程最多命中一次；期间施法者不走常规追击、不叠加接触伤害；路径钳在场内；零向量回退 `(1,0)`。BOSS 折返撞角、剪卡冲锋、精英短冲共用。Governs R7, R9, R13.
- **KTD12. 最小可读视觉参数（全部在 render/ui 层，纯表现常量允许就地声明）。**
  - BOSS 轮廓：巡狩者 = 四芒利刃星（`star(4, 1.25, 0.55)`）；中枢 = 长菱形叠三角内芯（`SHAPES.diamond` + `SHAPES.tri`）；核心 = 正八边形叠同心内环。沿用 WINE/RED/INK 分层与 `learn(card)` 贴条；render 按 BOSS def id 查表，重建键含 id。
  - 减益：减速 `hex`、易伤 `diamond`、缓速 `pent`、牵引 `star`。脚底：半径 22 px 环上放 7 px 纸片；HUD：生命卡上方 `(40 + 44k, 778)` 放 32 px 图标 + 剩余时间细条。
  - 临界横幅：铭牌下方居中显示“临界” `noticeLeft` 秒。
  - 剪卡条：移到铭牌下方 `(560, 182)`，6 槽，当前施放者放大 1.15 并加 RED 描边。
  - 终审连线：旧圈心→新圈心，三对三色；冲锋轨迹：走廊线 + 方向箭头。
  Governs R14. Resolves Deferred 5.
- **KTD13. 里程碑切分。** M1 = R1–R5 通用规则 + R9–R12 执行器（U1–U7，BOSS 专属招仍用现有数据，临界暂复用现招）；M2 = R6–R8（U8–U10）；M3 = R13–R14（U11–U13）。M1 合入后新减益尚无 HUD 提示是可接受的中间态。Governs R16. Resolves Deferred 5.

### Assumptions

- **AS1.** “0.3 倍强度”沿用主干现行做法（含几何缩放）；时长与预警不缩。
- **AS2.** 精英触发窗只作预演，不发金币。
- **AS3.** 窗内金币直接入账，不乘金币加成。
- **AS4.** 本计划所有数值是首版默认值，最终平衡属 Area E；改值只改 data。
- **AS5.** 附属物身体不受炸弹影响（与 BOSS 一致）。

### High-Level Technical Design

```mermaid
flowchart LR
  subgraph S[1 Spawn]
    A[待落地区/附属物/敌方弹体请求]
  end
  subgraph M[2 Move]
    B[减益计时 → 主角移动 → 牵引]
    C[冲锋推进 / 敌方附属物 AI 移动并同步身体]
  end
  subgraph P[3 Produce]
    D[双轨调度起手 / 螺旋分批出弹请求 / 精英起手]
  end
  subgraph K[4 Consume]
    E[launch·子弹·区 → 触发窗判定 → 预警结算 → 主角受击]
  end
  subgraph Z[5 Cleanup+Record]
    F[身体回写与移除 → 施法者清理 → 50% 临界检测 → 赏金/过层]
  end
  S --> M --> P --> K --> Z
```

所有新生成实体一律“本步请求、下步 Spawn 落地”（沿用 Area A KTD2；敌方弹体新增同样的请求队列）。

### Reusable Primitive Contracts

| 原语 | 位置 | 使用方 |
|---|---|---|
| `buildCutActions(sealed, cards, tuning, profile)` | `src/game/boss/cutmoves.ts` | BOSS 剪卡轨、精英 |
| `resolveCutAction(run, cast)` / `isCastActive(run, castId)` | `src/game/boss/cutexec.ts` | 同上 |
| `hasSafeSpot` / `hazardArea` | `src/game/boss/safety.ts` | BOSS、精英 |
| 冲锋原语 | `src/game/boss/dash.ts` | BOSS 专属、剪卡、精英 |
| 减益状态 apply/tick/query | `src/game/combat/debuffs.ts` | 执行器、player、cards、hero |
| 触发窗 | `src/game/boss/windows.ts` | 执行器 |
| `isAttachment` / `purgeCasterArtifacts` | `src/game/summons/hostile.ts` | runtime、ai、pickups、fight、elites |

### Tuning & Data Schema Tables

`src/game/` 不得出现任何下列数值字面量；全部经 content 读取、app 注入。新增键必须同步到对应读取器（读取器只复制列出的键）。

**`data/constants.json`（snake_case）**

```json
{
  "boss_scaling": { "above_ref_per_level": 0.07 },
  "cut": {
    "max_cuts_in_boss": 6,
    "elite_recent": 2,
    "elite_move_scale": 0.3,
    "elite_max_summons": 1,
    "elite_max_shots": 3,
    "elite_max_zones": 1,
    "elite_dash_distance": 180
  }
}
```

**`data/bosses.json`（camelCase；与现有 `cutMoves` 键合并，不删现有键）**

```json
{
  "cutMoves": {
    "maxCuts": 6, "persistThreshold": 1.5, "zoneTick": 0.8,
    "dashSpeed": 640, "dashHalfWidth": 28, "shotRadius": 9,
    "caps": {
      "shotsPerCast": 8, "shotsOnScreen": 40, "zonesPerCast": 3, "maxZoneSeconds": 5,
      "summonsPerCast": 3, "summonsOnScreen": 6, "summonSpeed": 150,
      "hazardArea": 500000, "safeSamples": 16, "retryDelay": 0.25
    }
  },
  "debuffs": { "slowCap": 0.35, "vulnerableCap": 0.3, "attackSlowCap": 0.3, "pullCap": 45, "maxSeconds": 5 },
  "trigger": { "stillSpeed": 20, "movingSpeed": 80, "maxPayouts": 3 },
  "summons": { "hpByLayer": [5, 8, 11], "contactInterval": 0.8, "shotSpeed": 240 }
}
```

**BOSS 专属招结构（M2）：** `bosses[i].moves`（常规循环）与 `bosses[i].critical = { threshold: 0.5, notice: 1.0, entry: Move[], moves: Move[] }`。`Move = { id, warning, cooldown, damage?, action? , shapes }`；`action` 白名单：`shapes`（默认瞬爆）、`expandingRing`、`sequence`、`charge`、`volley`、`zones`、`helix`、`collapse`、`rearrange`。

| BOSS | 常规招（warning / cooldown） | 关键参数 | 临界变化 |
|---|---|---|---|
| 巡狩者 | `cross-lines` 0.75/3；`sword-ring` 0.85/4 | 十字：长 1400、半宽 26，过主角快照点。剑环：半径 60→420、带宽 40、扩张 1.2s、3 缺口、缺口占比沿用 0.6 的现语义 | `cross-lines-twin`：第二组旋转 45°（`rotate: 0.7854`），第一组结算后再预警 0.75；`sword-ring` 每次 `gapStep: 0.5236` |
| 中枢 | `prism-cross` 0.8/3；`rebound-charge` 0.8/5；`prism-barrage` 0.9/3 | 折射：2 段、每段长 320、折角 0.9、半宽 22、`legInterval 0.25`。撞角：距 520、速 700、停 0.6、返速 220。弹幕：5 枚、角距 0.32、速 260、飞行 3s、弹半径 10 | 折射 3 段（首个预警即全显示）；撞角 停 0.9、返速 160；弹幕 6 枚 |
| 核心 | `grid-judgement` 0.9/4；`double-helix` 0.85/3；`collapse` 1.0/7 | 裁决网：3 圆 r110、距 150、持续 3.2、跳频 0.8。双螺旋：正反各 2 臂、角步 0.3、间隔 0.15、持续 1.2、弹速 220。塌缩：外圈 180、牵引 70、`centerOffset 90`、`burstRadius 80` | `entry`（一次）：安全区预览 1.0 → 连线 1.2 并整体旋转 1.047 重排 → 终幕弹幕预警 1.0（14 枚、固定缺口 0.7 rad、不追踪）；之后恢复常规三招 |

现有各招的伤害来源（`damage ?? hazardDamage`）× 层倍率保持；50% 不提高伤害。

**`data/enemies.json`：** 不新增键（精英护栏统一放 `cut`）；现有 `cutFirstDelay / cutCastInterval / cutGuaranteeWindow` 沿用。

**`data/cards_*.json`（仅改 `boss.params`，全数字；不动 `levels`、不动名册）**

| 卡组 | 改动 |
|---|---|
| 28 debuff | 增 KTD7 对应字段；`s_boar` 删 boss 侧 `slowPercent` |
| `w_retaliate` | 增 `counterOnDamage: 1`、`duration: 2` |
| `e_idle` / `e_roam` | 增 `punishStillFor: 0.8` 或 `punishMoveFor: 1.2`、`punishDamage: 10`、`cutBounty: 20` |
| `e_gamble` | 增 `wagerKills: 2`、`punishDamage: 10`、`bountyMin: 10`、`bountyMax: 30`、`cutBounty: 20` |
| `p_chest` | 增 `chestOffset: 150`、`chestRadius: 40`、`bountyGold: 20`、`cutBounty: 20` |
| 6 summon | `life` → `hp`；`w_turret` 增 `hp: 20`；`w_drone` 增 `fireRate: 0.8`、`range: 300` |

`life` 在 projectile 卡中仍表示飞行秒数，**不要**全局替换。

---

## Implementation Units

### Unit Index

| ID | 里程碑 | 标题 | 主要文件 | 依赖 |
|---|---|---|---|---|
| U1 | M1 | 数据结构、读取器、等级修正与 6 张上限 | `data/`、`src/content/`、`boss1.ts` | — |
| U2 | M1 | 双轨调度、50% 临界翻转、免疫 | `fight.ts`、`bullets.ts` | U1 |
| U3 | M1 | 执行器骨架：projectile / aoe / zone、归属清理、预算与安全点 | `cutmoves.ts`、`cutexec.ts`、`safety.ts` | U2 |
| U4 | M1 | 冲锋原语与 dash 原型 | `dash.ts` | U3 |
| U5 | M1 | 4 类减益 | `debuffs.ts` | U3 |
| U6 | M1 | 触发窗与经济赏金 | `windows.ts` | U3 |
| U7 | M1 | 可摧毁敌方附属物 | `hostile.ts`、`spawns.ts`、`engine.ts` | U3 |
| U8 | M2 | 专属招动作词汇与巡狩者 | `moves.ts`、`bosses.json` | M1 合入 |
| U9 | M2 | 裂隙中枢 | 同上、`dash.ts` | U8, U4 |
| U10 | M2 | 终律核心 | 同上 | U8 |
| U11 | M3 | 精英同源预演与护栏 | `elites.ts` | M2 合入 |
| U12 | M3 | 舞台与 HUD 可读接线 | `src/render/`、`hud.ts`、`game-app.ts` | M2 合入 |
| U13 | M3 | 三层端到端与视觉证据 | `tests/` | U11, U12 |

**通用约定（每个单元都适用）：**
- 测试一律经 `stepRun`（或 `launch`）跑真实结算，断言主角/敌人 **HP、金币、位置、实体数量**。**禁止**只断言 `pendingShots.length`、`warnings.length`、请求队列长度等中间结构（它们只能作辅助断言）。
- 几何类测试覆盖经验文档四种对抗形态：半径 80 与 10 混合、密集簇、略超射程边界、12 个非轴向角度。
- 新缺陷先看到测试失败再修。固定 rng 种子；无 `.skip`。
- `src/game/` 只从 content 引类型；公共 API 写文档注释；新增跨层导出走 `src/game/index.ts`、`src/content/index.ts`。

### M1 — 通用规则与统一执行器

#### U1. 数据结构、读取器、等级修正与 6 张上限
- **Milestone & Owner:** M1 · `ce-work`
- **Goal:** 备齐所有数据键与校验；取消 1.56 封顶与 5/6 冲突。
- **Covers:** R3, R4, R15；AE2
- **Dependencies:** 无
- **Files:** `data/constants.json` (modify)、`data/bosses.json` (modify)、`data/cards_*.json` (modify)、`src/content/constants.ts` (modify)、`src/content/bosses.ts` (modify)、`src/content/cards.ts` (modify)、`src/content/index.ts` (modify)、`src/game/boss/boss1.ts` (modify)、`src/game/world/run.ts` (modify, 注入)、`src/app/game-app.ts` (modify, `runConfig`)、`tests/unit/content/boss-data.test.ts` (create)、`tests/unit/content/cards.test.ts` (modify)、`tests/unit/game/boss1.test.ts` (modify)、`tests/unit/game/boss-cutmoves.test.ts` (modify)
- **Design notes:** KTD1、KTD2、KTD7 字段校验、数据表。改字段名前 grep `life`、`slowPercent`，只动 boss 侧召唤卡与 `s_boar`。
- **Test scenarios:**
  - 超参考 12 级进门 → BOSS 实体 `maxHp = round 规则下的 hp × 1.84`（经 `startFight` + `stepRun` 读实体）；超 8 级仍 1.56；低于 −10 仍 0.65。
  - 剪 6 张不同卡开战，推进足够步数，6 个 `cut:<id>` 均实际起手过（记录每步新出现的预警 id）。
  - 读取器：`maxCuts` 不等、debuff 卡缺字段或带两个字段、召唤卡缺 `hp` → 抛错。
  - 内容不变式：28 张按类计数 7/9/8/4；可挣脱不等式；87 张任一单招面积 ≤ 预算。
- **Verification:** `npm run typecheck`、`npm run test:unit`。

#### U2. 双轨调度、50% 临界翻转、免疫
- **Milestone & Owner:** M1 · `ce-work`
- **Goal:** 专属与剪卡并行；临界状态一次性翻转；BOSS 不可击退/处决。
- **Covers:** R1, R2, R5；AE1（机制部分）、AE2
- **Dependencies:** U1
- **Files:** `src/game/boss/fight.ts` (modify)、`src/game/combat/bullets.ts` (modify)、`src/game/boss/moves.ts` (modify)、`src/content/bosses.ts` (modify)、`data/bosses.json` (modify：`once`/`hpTrigger` 招迁入 `critical`)、`src/render/warnings.ts` (modify，适配字段)、`tests/balance/bot.ts` (modify)、`tests/unit/game/boss-scheduler.test.ts` (create)、`tests/unit/game/boss-fight.test.ts` (modify)
- **Design notes:** KTD3–KTD5。M1 的 `critical.moves` 暂等于现有常规招 + 原一次性招放入 `entry`。
- **Test scenarios:**
  - 三层各跑 60 模拟秒、剪 6 张：任意步每轨至多一个活动招；相邻两次起手时间差 ≥ 该层 `bossCastGap`；每个预警 ≥ 0.6；两轨均持续起手（无饿死）。
  - 用真实玩家武器把 BOSS 打过 50%：`EVT_BOSS_PHASE` 全场恰 1 次、HP 单调不增、过线当步已存在的预警按原时间结算并对站在其中的主角扣血。
  - 把 BOSS HP 回调到 50% 以上再降（构造）→ 不二次触发。
  - 带击退武器经 `launch` 命中 BOSS：坐标不变、HP 下降；同武器击退普通怪仍生效。处决类效果对残血 BOSS 不即死。
- **Verification:** 同上。

#### U3. 执行器骨架：projectile / aoe / zone、归属清理、预算与安全点
- **Milestone & Owner:** M1 · `ce-work`
- **Goal:** `CutAction` 编译与统一结算；三类基础原型落真实动作。
- **Covers:** R9, R15（及 R2 的占轨判定）；F2
- **Dependencies:** U2
- **Files:** `src/game/boss/cutmoves.ts` (modify)、`src/game/boss/cutexec.ts` (create)、`src/game/boss/safety.ts` (create)、`src/game/boss/fight.ts` (modify)、`src/game/combat/spawns.ts` (modify)、`src/game/combat/zones.ts` (modify)、`src/game/enemies/ai.ts` (modify：`EnemyShot.casterId/castId`、请求队列)、`src/game/world/contracts.ts` (modify，仅加可选字段)、`src/game/world/run.ts` (modify)、`src/game/layers/transition.ts` (modify)、`src/game/index.ts` (modify)、`tests/unit/game/boss-cut-exec.test.ts` (create)、`tests/unit/game/boss-cutmoves.test.ts` (modify)、`tests/unit/game/cut.test.ts` (modify)
- **Design notes:** KTD6、KTD10。`buildCutActions` 对尚未实现的 kind 在本单元可保留现有静态结算，U4–U7 逐个替换；M1 结束时不得残留静态回退。
- **Test scenarios:**
  - `w_nway` 类：站在弹道上 → 弹体飞行后主角扣血；起手后侧移 → 不扣血；发射数 ≤ `shotsPerCast`，同屏 ≤ `shotsOnScreen`。
  - `w_gas`（持续）：站圈内跨多个跳频扣血多次；离开即停；到期消失。`w_quake`（瞬爆）：只扣一次。
  - `zone` 卡时长被钳到 5s；超面积预算时剪卡起手延后而专属轨照常。
  - 安全点：构造全覆盖场景 → 不起手；留一缺口 → 起手且主角沿缺口走不掉血。
  - BOSS 带在途弹体、地面区、待落地请求时被击杀：同步清空，其后 3 秒主角 HP 不变；过层与通关同样为零残留。
- **Verification:** 同上。

#### U4. 冲锋原语与 dash 原型
- **Milestone & Owner:** M1 · `ce-work`
- **Goal:** 施法者实体真实位移并按体接触结算。
- **Covers:** R9, R15
- **Dependencies:** U3
- **Files:** `src/game/boss/dash.ts` (create)、`src/game/boss/cutexec.ts` (modify)、`src/game/boss/fight.ts` (modify)、`src/game/enemies/ai.ts` (modify：冲锋中跳过常规移动)、`src/game/world/run.ts` (modify)、`tests/unit/game/boss-cut-dash.test.ts` (create)
- **Design notes:** KTD11。
- **Test scenarios:**
  - `s_bull`：BOSS 坐标沿锁定方向移动到终点；路径上主角恰扣一次血；预警期侧移出走廊 → 0 伤害。
  - `s_hopper`：两段冲锋之间各有 ≥ 0.6 预警。
  - 12 个非轴向角度、半径 78/92、主角与 BOSS 重合（d=0）无 `NaN`；高速一步跨过主角仍命中；终点钳在场内。
- **Verification:** 同上。

#### U5. 4 类减益
- **Milestone & Owner:** M1 · `ce-work`
- **Goal:** 28 张卡产生真实、封顶、不叠乘的状态。
- **Covers:** R10, R15；AE3
- **Dependencies:** U3
- **Files:** `src/game/combat/debuffs.ts` (create)、`src/game/boss/cutexec.ts` (modify)、`src/game/player/player.ts` (modify)、`src/game/cards/runtime.ts` (modify)、`src/game/combat/hero.ts` (modify)、`src/game/world/run.ts` (modify)、`src/game/layers/transition.ts` (modify)、`src/game/index.ts` (modify)、`tests/unit/game/boss-cut-debuff.test.ts` (create)
- **Design notes:** KTD7。
- **Test scenarios:**
  - 减速：相同输入下固定时间位移 = 基线 × 0.75；连续命中两次与不同幅度两张后位移仍 ≥ 基线 × 0.65。
  - 易伤：同一敌方伤害扣血 = 基线 × 1.2（护盾/护甲顺序正确），上限 1.3。
  - 攻频缓速：固定时长内武器对木桩敌人造成的总伤害下降相应比例；经济卡收益不变。
  - 牵引：静止时向圈心靠近且不越过；全速外移时距离每步递增；四类叠满 + 塌缩牵引仍净外移。
  - 持续时间到期后四项全部恢复；过层清空；圈外不上状态；28 张逐张参数化跑一次并断言对应效果出现。
- **Verification:** 同上。

#### U6. 触发窗与经济赏金
- **Milestone & Owner:** M1 · `ce-work`
- **Goal:** 5 张 trigger 卡的条件窗与击败赏金。
- **Covers:** R11, R15；AE4
- **Dependencies:** U3
- **Files:** `src/game/boss/windows.ts` (create)、`src/game/boss/cutexec.ts` (modify)、`src/game/boss/fight.ts` (modify)、`src/game/world/run.ts` (modify)、`tests/unit/game/boss-cut-trigger.test.ts` (create)
- **Design notes:** KTD8。
- **Test scenarios:**
  - `w_retaliate`：窗内玩家弹体命中 BOSS → 同步圈内主角扣血；圈外同样命中 → 不扣；窗内无伤害 → 不爆；每窗最多一次；预警期受击不触发。
  - `e_idle` 站定扣血 / 持续移动不扣；`e_roam` 相反；离圈均不扣。
  - `e_gamble`：击杀 2 只（走真实击杀路径）→ 金币增加且落在 10–30 × 系数；未达成圈内扣血；附属物击杀不计。
  - `p_chest`：走到标记金币 +20；第 4 次起不再发。
  - 击杀 BOSS：金币增量 = 常规结算 + `Σ floor(20 × 系数)`（两张经济卡验证衰减）；精英死亡无此项。
- **Verification:** 同上。

#### U7. 可摧毁敌方附属物
- **Milestone & Owner:** M1 · `ce-work`
- **Goal:** 6 张召唤卡生成可锁定、可拆、零收益的敌方体。
- **Covers:** R12, R15；AE5
- **Dependencies:** U3
- **Files:** `src/game/summons/hostile.ts` (create)、`src/game/summons/engine.ts` (modify)、`src/game/summons/reap.ts` (modify)、`src/game/summons/credits.ts` (modify)、`src/game/summons/deploy.ts` (modify)、`src/game/summons/index.ts` (modify)、`src/game/combat/spawns.ts` (modify)、`src/game/combat/bullets.ts` (modify)、`src/game/combat/hero.ts` (modify)、`src/game/enemies/runtime.ts` (modify)、`src/game/enemies/ai.ts` (modify)、`src/game/loot/pickups.ts` (modify)、`src/game/boss/fight.ts` (modify)、`src/render/stage.ts` (modify：身体不进怪群渲染)、`tests/unit/game/boss-cut-summon.test.ts` (create)、`tests/unit/game/summons.test.ts` (modify)、`tests/unit/game/summons-integration.test.ts` (modify)
- **Design notes:** KTD9、KTD10。
- **Test scenarios:**
  - 敌方体朝**主角**移动（而非最近敌人/BOSS）；接触与射击使主角扣血。
  - 玩家弹体、近战、区域、友方召唤分别能把身体 HP 打到 0；`summon` 同步移除。
  - 击杀附属物后：经验、金币、掉落物、击杀计数、`p_leftover` 进度全部不变；`s_firefly` 不分裂。
  - 附属物不占刷怪上限、不占主角召唤额度（友方召唤在敌方满员时仍能部署满额）；进门截断不误删。
  - BOSS 阵亡同步：召唤体与身体数量归零、其弹体不再伤人。
  - 单招 ≤ 3、同屏 ≤ 6；移速 ≤ 150；炮台不移动。
- **Verification:** M1 全门禁（见 Verification Contract）。完成即停。

### M2 — 三位 BOSS 本体

#### U8. 专属招动作词汇与断律巡狩者
- **Milestone & Owner:** M2 · `ce-work`
- **Goal:** `action` 白名单与结算；巡狩者按 §4.2 运行并移除 `sword-rain`。
- **Covers:** R1, R5, R6, R15；AE1
- **Dependencies:** M1 合入
- **Files:** `src/game/boss/moves.ts` (modify)、`src/game/boss/boss1.ts` (modify)、`src/game/boss/fight.ts` (modify)、`src/content/bosses.ts` (modify)、`data/bosses.json` (modify)、`src/game/combat/hazard.ts` (modify，如扩张环需要)、`src/render/warnings.ts` (modify)、`tests/unit/game/boss-hunter.test.ts` (create)、`tests/unit/game/boss1.test.ts` (modify)、`tests/unit/game/boss-fight.test.ts` (modify)
- **Design notes:** 数据表巡狩者行；扩张环每道对主角至多命中一次，缺口判定计入主角半径。
- **Test scenarios:**
  - 全场零 `sword-rain`；常规循环两招交替。
  - 十字：站线上扣血、站象限不扣。扩张环：在缺口方向静止整个扩张过程 0 伤害，带内恰一次。
  - 过 50% 后连续 3 轮：十字出现旋转 45° 第二段（站在第一段安全、第二段危险点上验证扣血时序）；环缺口每轮偏移 `gapStep`。
  - 零剪卡脚本化走位可击杀并进入第 2 层。
- **Verification:** `typecheck`、`test:unit`。

#### U9. 裂隙中枢
- **Milestone & Owner:** M2 · `ce-work`
- **Goal:** 顺序折射、实体折返撞角、移动棱镜弹幕。
- **Covers:** R7, R15；AE1、AE7
- **Dependencies:** U8, U4
- **Files:** `src/game/boss/moves.ts` (modify)、`src/game/boss/dash.ts` (modify：停顿与返回)、`src/game/boss/fight.ts` (modify)、`src/content/bosses.ts` (modify)、`data/bosses.json` (modify)、`src/render/warnings.ts` (modify)、`tests/unit/game/boss-prism.test.ts` (create)
- **Test scenarios:**
  - 折射各段按 `legInterval` 先后结算（逐步记录扣血时刻）；临界后出现第三段并在首个预警中即可见（并以第三段真实扣血验证）。
  - 撞角：BOSS 坐标到达终点 → 停 0.6（临界 0.9）静止 → 以返速回到起点附近；去程命中一次；返程不造成冲锋伤害。
  - 弹幕 5（临界 6）枚，相邻缝隙内静止 0 伤害。
- **Verification:** 同上。

#### U10. 终律核心
- **Milestone & Owner:** M2 · `ce-work`
- **Goal:** 持续裁决网、双螺旋、可挣脱塌缩、一次性终审。
- **Covers:** R1, R8, R15；AE1、AE7；F4
- **Dependencies:** U8
- **Files:** `src/game/boss/moves.ts` (modify)、`src/game/boss/fight.ts` (modify)、`src/game/combat/debuffs.ts` (modify：共享牵引施加)、`src/game/world/run.ts` (modify)、`src/content/bosses.ts` (modify)、`data/bosses.json` (modify)、`src/render/warnings.ts` (modify)、`tests/unit/game/boss-core.test.ts` (create)、`tests/unit/render/layers.test.ts` (modify)
- **Design notes:** 塌缩预警期设置 `ActiveWarning.pull` 并在 Move 阶段施加，起手推一次 `EVT_PULL`；裁决网用敌方区，持续期专属轨视为忙。终审 `entry` 全程不追踪主角。
- **Test scenarios:**
  - 裁决网：站圈内 3.2s 内按跳频多次扣血，3.2s 后归零。
  - 塌缩：静止者被拉近但不越过中心；背向全速者距离每步递增、爆发前出外圈、0 伤害；叠满减速+牵引减益者仍避开中心爆发。
  - 双螺旋：两组旋向相反；对任一起手角存在可达无伤轨迹（脚本化缺口走位）。
  - 终审：过 50% 恰一次；阶段顺序为安全区预览 → 连线重排 → 弹幕；固定缺口内静止 0 伤害且移动主角不改变弹道；结束后恢复常规循环。
  - 第 3 层击杀 → 胜利且无残留实体。
- **Verification:** M2 全门禁。完成即停。

### M3 — 精英与可读性

#### U11. 精英同源预演与护栏
- **Milestone & Owner:** M3 · `ce-work`
- **Goal:** 精英经同一执行器以 0.3 倍释放最近 2 张卡。
- **Covers:** R4, R13；AE6；F3
- **Dependencies:** M2 合入
- **Files:** `src/game/enemies/elites.ts` (modify)、`src/game/enemies/runtime.ts` (modify)、`src/game/boss/cutexec.ts` (modify)、`src/game/boss/safety.ts` (modify)、`src/game/boss/fight.ts` (modify)、`src/content/constants.ts` (modify)、`data/constants.json` (modify，如 U1 未写入)、`src/game/index.ts` (modify)、`tests/unit/game/elites.test.ts` (modify)
- **Design notes:** KTD10；删除旧 `scaleHazard` 静态路径中不再使用的导出；保留 `elite:cut:<id>` id。
- **Test scenarios:**
  - 守卫在镇域展开前无剪卡起手。
  - 召唤卡：实际只出现 1 个附属物且 HP/伤害 = 公式×0.3；冲锋卡：精英位移 ≤ 180。
  - 7 原型各用一张卡参数化跑一次，断言对应真实效果（HP/状态/实体）且伤害为 BOSS 版 0.3 倍。
  - 构造镇域/猎袭走廊 + 剪卡区封死 → 延后起手；主角始终存在无伤点。
  - 精英死亡同步清其附属物、弹体、区；无赏金；BOSS 构成不变；BOSS 战中存活精英不起手剪卡招。
  - 超参考 12 级精英血量修正 1.84。
- **Verification:** `typecheck`、`test:unit`。

#### U12. 舞台与 HUD 可读接线
- **Milestone & Owner:** M3 · `ce-work`
- **Goal:** KTD12 全部最小反馈。
- **Covers:** R14, R15；AE3（可见性）
- **Dependencies:** M2 合入
- **Files:** `src/render/fx/figures.ts` (modify)、`src/render/stage.ts` (modify)、`src/render/warnings.ts` (modify)、`src/render/looks.ts` (modify)、`src/render/fx/hazards.ts` (modify)、`src/ui/screens/hud.ts` (modify)、`src/app/game-app.ts` (modify：HudView 映射 `noticeLeft`、减益、当前剪卡索引)、`src/devtools/fx/main.ts` (modify，适配 `makeBoss` 签名)、`tests/unit/render/layers.test.ts` (modify)、`tests/integration/playthrough.spec.ts` (modify)
- **Design notes:** render/ui 只读状态；HUD 重绘键纳入当前剪卡索引与减益集合；文案克制（仅“临界”）。使用 PixiJS API 前查 `docs/engine-reference/web/`。
- **Test scenarios:**
  - 经真实 `stepRun` 产生的状态喂给映射函数：临界后横幅字段存在 1 秒后消失；中减益时 HUD 条目与剩余时间正确；剪卡起手时高亮索引对应卡。
  - 终审连线与冲锋轨迹形状由实际预警生成（对生成的图形端点与规则层坐标一致性断言）。
  - 三个 BOSS id 得到三种不同轮廓。
- **Verification:** `typecheck`、`test:unit`、`build:single`、`test:e2e` + 截图。

#### U13. 三层端到端与视觉证据
- **Milestone & Owner:** M3 · `ce-work`
- **Goal:** 两种极端构筑通关与证据留存。
- **Covers:** R16, Success Criteria；AE1–AE7 回归
- **Dependencies:** U11, U12
- **Files:** `tests/unit/game/boss-full-run.test.ts` (create)、`tests/integration/playthrough.spec.ts` (modify)、`tests/balance/bot.ts` (modify)、`production/qa/evidence/` (create：截图)
- **Test scenarios:**
  - 零剪卡与满 6 剪卡（至少两组组合，合计覆盖 7 原型）经 `stepRun` 三层打到胜利结算；有步数上限防死锁；每步坐标有限且在场内。
  - 87 张逐张单独剪入跑一个施法周期，每张产生其原型对应的可观测效果。
  - 原 e2e 的 `cut:` 前缀与剪卡数量文案断言继续成立。
- **Verification:** M3 全门禁。完成即停。

---

## Verification Contract

| 门禁 | 命令 | 适用 | 通过标准 |
|---|---|---|---|
| 类型 | `npm run typecheck` | 每单元 | 0 错误 |
| 单元与守卫 | `npm run test:unit` | 每单元 | 全绿，无 skip |
| 单文件构建 | `npm run build:single` | 每里程碑 | 成功产出 |
| 浏览器端到端 | `npm run test:e2e` | 每里程碑 | 全绿 |
| 视觉证据 | Playwright 截图存 `production/qa/evidence/` | 每里程碑 | 文件保留在盘 |
| 独立审查 | 只读 `ce-code-review` | 每里程碑 | 0 个 Blocking（P0/P1） |

**必须原样保持通过且不得放宽的守卫：** `tests/unit/tools/no-hardcoded-constants.test.ts`、`tests/unit/tools/no-skipped-tests.test.ts`（`DEBT` 保持空）、`tests/unit/tools/docs-structure.test.ts`、`tests/unit/architecture/boundaries.test.ts`；`data/card_roster.json` 零改动。

| 里程碑 | 必留截图 |
|---|---|
| M1 | 剪卡敌方区、红色附属物、剪卡弹体与专属招并行 |
| M2 | 巡狩者双裁与环缺口、中枢三段折射与撞角、核心裁决网 / 塌缩 / 终审连线 |
| M3 | 临界横幅、4 类减益图标与脚底、剪卡条高亮、三位 BOSS 轮廓、精英预演 |

**回归 grep（每里程碑交付前）：**
- `src/game/` 中无 `card.id ===`、`cardId ===` 玩法分支。
- 无 `sword-rain`（M2 起）、`hpTrigger`、`maxCuts: 5`。
- 无只靠 `pendingShots.length` 判定成功的新增测试。
- `git diff --stat data/card_roster.json` 为空。

---

## Definition of Done

**全局：**
- R1–R16 与 AE1–AE7 均有端到端结算测试可指认。
- 三个里程碑各自独立全绿、各自通过独立审查后合入。
- 零硬编码新增常量；层边界与五阶段顺序保持。
- 无静态红圈回退路径、无废弃字段与死代码残留。
- 汇报中列明任何偏离本计划的数值调整。

| 单元 | 完成判据 |
|---|---|
| U1 | 12 级超出得 1.84；6 张全入池；读取器拦截错误数据 |
| U2 | 1+1 与起手间隔成立；临界仅一次且不打断；BOSS 不动不被处决 |
| U3 | 弹体/瞬爆/持续区真实扣血；施法者死亡零残留 |
| U4 | 实体位移、单次命中、无 `NaN` |
| U5 | 28 张逐张生效且封顶、不叠乘、可挣脱 |
| U6 | 5 种条件与击败赏金金额精确 |
| U7 | 可拆、零收益、不占额度、同步清除 |
| U8 | `sword-rain` 消失；双裁与缺口轮换 |
| U9 | 顺序折射与折返可观测 |
| U10 | 塌缩可挣脱；终审一次后恢复循环 |
| U11 | 0.3 倍、护栏、清理成立 |
| U12 | KTD12 各项在真机可见并有截图 |
| U13 | 两种极端构筑通关；87 张无孤岛 |

---

## Risks & Dependencies

- **RK1 身体与召唤体双对象失步。** 缓解：单一写者规则（KTD9）、共享谓词与清理函数；测试断言两者数量恒等。
- **RK2 身体漏排除造成白给收益或怪群计数偏差。** 缓解：U7 按排除清单逐项测试；审查时 grep 所有遍历 `enemies.enemies` 的位置。
- **RK3 安全点检查与面积预算使剪卡轨长期饿死。** 缓解：单招面积内容测试、调度公平性测试、U13 断言每张剪卡实际起手。
- **RK4 安全点为采样近似。** 弹体与移动危害只近似覆盖；真机截图与脚本化缺口测试补充，最终手感归 Area E。
- **RK5 占轨定义拉长节奏。** 持续区与弹体存活期占轨，剪卡节奏可能偏慢；仅调数据冷却，不放宽 1+1。
- **RK6 现有测试与 bot 依赖单队列结构。** `boss-fight.test.ts`、`boss-cutmoves.test.ts`、`elites.test.ts`、`tests/balance/bot.ts`、`playthrough.spec.ts` 需随结构更新；只改适配，不删断言意图。
- **RK7 字段改名误伤。** `life`、`slowPercent` 在玩家侧或弹体语义中仍使用，禁止全局替换。
- **RK8 设计来源冲突（BF19）。** 经济卡剪卡赏金按本需求 R11 实施；旧基线文档未同步，是否回写由 Huangyu 决定（不在本计划改动范围）。
- **RK9 工作区未提交文档。** 里程碑分支要求干净 `main`；现有未提交改动须先由 Huangyu 决定入库。
- **依赖：** `04a3399` 的生成请求队列、敌方持久区、`SummonInstance.fromCut`、`pullFlows`、`EVT_BOSS_PHASE` 音效；无新增第三方依赖。
