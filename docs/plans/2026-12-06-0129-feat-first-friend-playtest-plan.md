---
title: First Friend Playtest Build - Plan
type: feat
date: 2026-12-06
topic: first-friend-playtest
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-brainstorm
execution: code
---

# First Friend Playtest Build - Plan

## Goal Capsule

- **Objective:** 朋友能完整打一局，感到持续的压力、看得清战场，并能说出剪卡有没有意思、为什么。
- **Means:** 按新设计在现有网页底座上做出御剑者的完整一局：三层、三个 BOSS、剪卡、商店和完整卡池。
- **Product authority:** 黄鱼。本计划只覆盖第一次发给朋友的版本。Product Contract 决定做什么，Planning Contract 决定怎么做。
- **Open blockers:** 无。
- **Execution profile:** 分三个合并请求（PR1 第一层能打完，PR2 卡池做完整，PR3 三层与发给朋友），每个合并后主干都能打开试玩。本对话里只有黄鱼主动要求时才分派子代理或 Gemini。2026-12-06 核对后追加 PR4（U16–U20）补完接线与缺口，先于 PR2、PR3 的剩余内容完成。
- **Stop conditions:** 两块显卡中任一达不到 R24 时，带实测数据问黄鱼；任何需要改 Product Contract 的发现先问黄鱼。
- **Finishing:** 执行方负责审查、提交、合并和打包；把文件发给朋友由黄鱼决定。

**Product Contract preservation:** R1–R26 含义不变。R14 补明价格上涨按整局累计；按黄鱼确认的范围取舍新增 R27–R29 和“不放地图障碍物”；原“Deferred to Planning”的问题由 Planning Contract 的 KTD6–KTD11 和起始数值回答。2026-12-06 补完更新：Product Contract 一字未改；只在 Planning Contract 加 KTD12–KTD14，并在 Implementation Units 加 PR4（U16–U20）。U1–U15 的编号和内容不动。

---

## Product Contract

### Summary

做一个能完整打完一局的版本：御剑者两种姿态，三层三个 BOSS，目标 20–25 分钟。
玩法按 2026-12-06 的新设计，并解决朋友上次试玩的反馈。
三层全部做完才发给朋友。

### Problem Frame

朋友试玩旧版时，第一层中段起就能站着不动，成长失控后可以无限刷。
BOSS 不到一秒就死，玩家自己也有被直接秒掉的时候。
战场上分不清敌我范围，传送门、岩石和炮台子弹看不见。
剪卡看不懂，看懂了也觉得没必要，因为金币多到可以随便买。
还有不少角色和卡没生效，或生效了看不出来。

逐条记录和覆盖对照见 `docs/brainstorms/2026-12-06-demo-feedback-organized.md`。
朋友玩的版本与仓库里的试玩版不是同一版，“看不清”类问题要在新画面上重新确认。

### Key Decisions

- **按新设计做，不先完整复刻旧试玩版。** 朋友的反馈是整体性的问题，复刻会把这些问题一起搬过来。(session-settled: user-directed — chosen over 先完整复刻旧版再调整: 用户认可新设计，要求它覆盖全部反馈)
- **第一版带剪卡，三层全部做完才发。** (session-settled: user-directed — chosen over 先发只有战斗或只有第一层的版本: 要让朋友一次验证完整体验) Governs R1, R3.
- **只做御剑者，把它的体验做完整。** (session-settled: user-directed — chosen over 三个角色都做、卡池缩成点杀和弹幕两派: 范围收在一个角色上，但这个角色不打折) Governs R2, R5.
- **用持卡上限和商店涨价控制成长。** (session-settled: user-directed — chosen over 怪的数值按指数增强: 失控主要来自拿卡数量没有限制和金币过剩) Governs R6, R7, R14.
- **剪掉已持有的卡会腾出一个格子。** (session-settled: user-directed — chosen over 继续占格子: 让剪卡在持卡上限下有实在的好处) Governs R9.
- **怪从开局几十只涨到后期上千只。** (session-settled: user-directed — chosen over 沿用 80–150 的上限: 要海量割草) Governs R11.
- **狂暴一直变强、不设上限。** (session-settled: user-directed — chosen over 数量到顶就停: 逼玩家离开，不能无限刷) Governs R12.
- **第一版不做难度分级。** (session-settled: user-approved — chosen over 第一版就分难度: 先验证剪卡本身是否成立)
- **攻击卡是武器和召唤物，其余是辅助卡。** 分类要让玩家一眼看懂。Governs R6, R7, R8.
- **音效沿用旧试玩版，不做音乐。** Governs R25.
- **画面沿用方案 B 纸片剪裁和已定的怪潮画法。** Governs R23.
- **BOSS 战小怪有数量上限。** (session-settled: user-approved — chosen over 只按开打时怪量的一半: 怪太多会盖住 BOSS 预警) Governs R29.
- **两类格子都拿满时仍给三选一。** (session-settled: user-approved — chosen over 跳过这次升级: 升级始终有收获) Governs R28.
- **商人价格按整局累计上涨。** (session-settled: user-approved — chosen over 每次商人来访重新计价: 要整局收住金币) Governs R14.
- **按住左键朝光标移动默认开启。** (session-settled: user-approved — chosen over 只用键盘: 单手可玩) Governs R27.

### Requirements

下文“基线 R13”指 `docs/brainstorms/not-old-not-new/2026-12-06-six-schools-content-baseline-requirements.md` 里的编号。
“遭遇”指同目录的 `encounters-characters-2026-12-06.md`，“数值”指 `numeric-baseline-2026-12-06.md`，“卡表”指 `school-refinement-2026-12-06.md`。

**一局的内容**

- R1. 一局包含三层，每层找门、发育、打 BOSS，正常通关 20–25 分钟（基线 R38）。
- R2. 御剑者的追锋和连射两种姿态开局即可选，起始武器和角色特性按遭遇 §5。
- R3. 三层各有一个机制型 BOSS，行为按基线 R32–R37 和遭遇 §4。
- R4. 八种普通敌人和两种精英按基线 R24–R31、遭遇 §2–§3。
- R5. 卡池按基线 R1–R5 和 R7 做完整：六派首批卡位、通用功能卡、三张补缺口新卡，副流派每局从另外五派随机。

**构筑与成长**

- R6. 攻击卡和辅助卡各最多持有 6 张，起始武器占一个攻击格。
- R7. 某一类格子满了以后，升级和商店在这一类里只提供已持有卡的升级。
- R8. 升级三选一按基线 R8–R9 的权重和前期保底，同时服从 R7。
- R28. 两类格子都满且没有可升级卡时，空出的选项在回血、金币和主流派精华里给。

**剪卡**

- R9. 剪卡规则、次数、确认提示和奖励按基线 R11–R20。
- R10. 每张能被剪的卡都有看得见预警、能应对的 BOSS 版和精英缩小版行为。

**压力**

- R11. 同屏怪量开局几十只，后期上千只。
- R12. 狂暴先增加怪的数量，数量到顶后继续提高生命和伤害，不设上限，涨速平缓且预警规则不变。
- R13. 任何敌方攻击都有预警，不出现无预警秒杀（基线 R35、R39）。
- R29. BOSS 战的普通小怪取开打时目标怪量的一半，并设数量上限。

**经济与商店**

- R14. 商人的卡价随本局购买次数上涨，刷新价格随本局刷新次数递增（基线 R44）。
- R15. 商店的等级显示、整卡点击、到场和剩余时间提示按基线 R45–R46。

**看得清和信息反馈**

- R16. 己方效果、敌方预警、可互动物、传送门和界面层级按基线 R47–R50。
- R17. 每一种伤害和阻挡都有对应画面，角色有移动和待机表现（基线 R51–R52）。
- R18. 玩家能查看已持有卡的当前数值、全部卡的图鉴和召唤物的再次部署时间（基线 R53–R55）。
- R19. 玩家能打开按卡片统计伤害的面板，伤害数字按怪潮画法需求的 R7 显示。
- R20. 每张入池卡和两种起始武器都通过基线 R56–R57 的生效检查。

**指引、结算和记录**

- R21. 首次游玩、每一层和每种特殊玩法有指引，按遭遇 §6。
- R22. 结算页给出基线 R43 的记录，朋友能一键复制战报发回来。

**画面、声音和交付**

- R23. 画面沿用方案 B，怪群按 `docs/plans/2026-12-05-2227-feat-horde-art-direction-plan.md` 绘制。
- R24. 在本机集成显卡和独立显卡上，同屏 2000 只怪的实战画面保持 60 帧。
- R25. 现有试玩版的音效和音量设置搬到新版。
- R26. 朋友拿到一个单独的网页文件，电脑上打开即玩，纯单机。
- R27. 键盘移动之外，按住左键朝光标移动默认开启，可在设置里关掉。

### Key Flows

- F1. 打完一局
  - **Trigger:** 玩家在开局选姿态。
  - **Steps:** 副流派随机确定；在野外清怪、升级、选卡或剪卡、逛商人；进传送门打本层 BOSS；进入下一层。
  - **Outcome:** 打赢第三个 BOSS 或死亡，看结算页并复制战报。
  - **Covered by:** R1, R2, R3, R5, R22
- F2. 剪一张卡
  - **Trigger:** 升级时玩家选择剪卡且本层还有次数。
  - **Steps:** 选卡；看清失去什么、BOSS 多什么、得到什么；已持有卡再确认一次；奖励到账。
  - **Outcome:** 这次升级不再选卡，BOSS 剪影和 HUD 上能查到新增行为。
  - **Covered by:** R9, R10

### Acceptance Examples

- AE1. **Covers R6, R7.** 玩家持有 6 张攻击卡、4 张辅助卡时升级，三选一里不出现新的攻击卡，可以出现新的辅助卡。
- AE2. **Covers R6, R9.** 玩家攻击格已满时剪掉一张已持有的攻击卡，那张卡继续攻击但不再升级，之后可以拿到一张新攻击卡。
- AE3. **Covers R12.** 玩家在第一层一直不打 BOSS，狂暴到数量上限后，怪仍然一分钟比一分钟更硬、更痛。
- AE4. **Covers R3, R9.** 玩家整局一张不剪，三个 BOSS 只用自身机制，这一局能够通关。
- AE5. **Covers R20.** 连射和追锋各自在站着不动、敌人贴身时都能打死怪。

### Success Criteria

- 朋友无法靠站着不动打过一层。
- 朋友能在确认剪卡前说出会失去什么、BOSS 会多什么、自己得到什么。
- BOSS 战大致落在 60–90 秒，朋友能说出三个 BOSS 的区别。
- 朋友发回的战报足以按流派和剪卡选择找出问题。
- 按朋友反馈调整两轮后，如果剪卡仍然只是“多一个按钮”，对 BOSS 和 build 没有改变感觉，就认定这个设计没有成立，回头重新设计（`old-design/game-brief.md`）。

### Scope Boundaries

**以后的版本**

- 剑阵师、机关师和他们的四种姿态，以及购买角色用的局外金币。朋友上次遇到的剑阵师故障要到那时才能让他验证。
- 难度分级、玩家主动禁卡、套装效果、特殊事件。
- 音乐。

**不做**

- 手机端、手柄、联机、云存档、数据回收。
- 这一版地图不放障碍物。

<!-- ce-section: work-relationships -->
### How This Work Fits Together

本计划覆盖第一次给朋友的版本，下面的划分是当前理解，之后可以调整。

- 依赖已经完成的网页底座和 2000 只怪压力样品。
- 原路线里的核心战斗、剪卡与 BOSS、商店图鉴与结算、数值重做和反馈修复，并入本计划。
- 其他角色和新内容可以在朋友反馈之后单独规划。
- Unity 版本在网页版验证完之后再开始。

### Dependencies / Assumptions

- 新设计没写到的规则（道具、掉落、层间过渡、传送门、商人节奏等），先按 `old-design/decisions-2026-11-26.md`，它也没写的照 `demo/` 现有做法。
- 数值文档是首轮起点，其中按旧怪量写的部分要重算。
- 朋友要等全部做完才能试玩。第一层做完后由开发方自测，但剪卡好不好玩，自测判断不了。
- 卡表里很多卡标为需要重做，工作量主要在这里。
- 四个非御剑者主派（环绕近战、元素领域、召唤机关、护盾反打）在本版只作为副流派和随机卡出现，它们作为主派的体验这次验证不到。

### Sources / Research

- `docs/brainstorms/2026-12-06-demo-feedback-organized.md`：41 条反馈、原文行号对照、旧版故障的核实结果。
- `docs/brainstorms/not-old-not-new/`：基线、数值、遭遇、卡表四份新设计。
- `docs/architecture/architecture.md`：模块划分和从 `demo/` 逐模块移植的方式。
- `demo/src/ui/report.mjs`、`demo/src/audio/sfx.mjs`：现有战报复制和音效。
- `demo/src/sim/weapons.mjs`：剑环按冷却判定、内圈打不到，是剑阵师打不出伤害的原因，新版环绕武器要避开；它的范围查询遍历全部敌人，不能照搬。
- `docs/plans/2026-12-06-0020-feat-horde-stress-sample-plan.md`：实体池、网格、事件缓冲和双显卡测量的现有做法。
- `old-design/decisions-2026-11-26.md`：兽潮阵型、传送门距离、过层、赏金和单手移动。
- `docs/solutions/developer-experience/headless-installed-chrome-clips-pixi-text-2026-12-06.md`：无头截图里的画布文字不能用来判断。

---

## Planning Contract

### Key Technical Decisions

- KTD1. **一局正式状态替换现有占位场景和怪潮样品。** `src/game/world/` 持有唯一的一局状态和固定步长推进；`state.ts` 的方块场景和 `horde.ts` 的样品世界删除，压力页面改跑正式状态。保留两套世界会让性能结论和实际游戏脱节。
- KTD2. **实体放固定容量数组池，邻近查询走网格。** 沿用 `src/core/` 的池、网格和事件缓冲。任何武器和领域都不遍历全部敌人。环绕和持续区域的命中间隔按“敌人 × 生效中的卡”记录。生效卡最多是 12 个格子加 6 张封存卡。
- KTD3. **所有伤害走一个结算入口。** 它处理护甲、破甲上限、受击后无敌、同一步只取最高一次、护盾和闪避，并按来源卡记录有效伤害与过量伤害。R19 的面板、R22 的战报和平衡模拟读同一份记录。每次命中、阻挡、吸收和闪避都发事件，画面和声音只读事件。
- KTD4. **敌方预警和命中判定用同一份几何。** 圆、带缺口的环、直线、折线、扇形各有一个定义，画面按它画，结算按它判。BOSS、精英和普通敌人的招式都用它，预警和实际范围不会各写一遍。
- KTD5. **卡牌写成新的数据文件加有限的几种行为模板。** 模板为弹体、近战、区域、环绕、召唤、属性、触发、经济；每级一行完整数值；模板表达不了的卡按 id 挂专门处理函数。`demo/data/compiled-cards.json` 只作取值参考：它的编译脚本读的是旧路径，里面有 123 种成长字段。`src/content/` 启动时校验，缺字段时报出卡 id。
- KTD6. **BOSS 和精英的剪卡招由有限的招式原型执行。** 原型沿用旧版七类：弹体、范围、冲锋、召唤、区域、削弱、触发；每张卡给原型和参数，`family` 只决定衰减。BOSS 专属招按固定顺序循环；剪卡招各算冷却，两招之间的最短间隔第 1、2、3 层为 1.5、1.2、1.0 秒（旧决定）。同时最多一个专属高危招和一个剪卡高危招，BOSS 带全部被剪卡，精英带最近 2 张、按 0.3 缩小。
- KTD7. **界面用网页元素叠在画布上，不引入界面框架。** `src/ui/` 读状态、发命令；选卡、剪卡、购买等命令是 `src/game/` 里可无画面调用的函数。界面天然盖在战场上（R16），中文文字也不受画布文字裁切影响。场内标记仍由 `src/render/` 画。
- KTD8. **生效检查是一套无画面的卡牌场景测试。** 每张入池卡的每一级和 BOSS 版各跑一个固定场景，断言看得见的结果：造成伤害、属性变化或发出对应事件。新加卡没有通过场景时测试失败。覆盖 R20、R56、R57。
- KTD9. **数值靠固定种子的自动跑局校准。** 一个简单走位和选卡策略跑完整局，输出每层召唤时的折算等级、精英和 BOSS 用时、金币收支、死因。它判断数值是否落在区间，不判断好不好玩。
- KTD10. **怪量、掉落、强度和价格全部放数据文件。** 起始值见下面的“起始数值”，调整只改数据。
- KTD11. **精英和 BOSS 的等级修正改为参考等级以上每级 +7%，以下沿用原式。** 原式在超过 10 级后每级只加 2%，高等级时血量跟不上。折算等级按数值文档 §6.1。
- KTD12. **本机存档只放设置、已读指引和历史记录。** 放在 `src/platform/`。局中不存档。战报复制优先用剪贴板接口，失败时选中文本让玩家手动复制。
- KTD13. **跳层和指定卡组的调试入口只在 `devtools` 的单独页面。** 朋友版按现有依赖检查进不去。

### 补完阶段的做法（KTD12–KTD14）

2026-12-06 核对主干（3dea88f）发现：规则代码已写不少，但游戏不能玩。画面只画主角；选卡、剪卡、商人、图鉴、设置界面没有接进游戏；起手卡没有发给玩家；`cuts` 被当成击杀数；每张占位卡的每一级测试被 `it.skip`，生效检查上限 `PENDING_MAX` 没随实际数量下调；提交里的单元编号与本计划不一致；第 2、3 层只有数据，没有刷怪规则和 BOSS。根因是四条：单元只在隔离环境里测，没有任何检查要求“整局能玩”；接线没有负责人；跳过的测试和占位卡没有上限卡死；编号对不上，审查无从判断缺了什么。

- **KTD12. “单元做完”的定义。** 一个单元必须接进正在运行的游戏，并通过自动试玩（U16 建立）才算做完。只有规则代码和单元测试不算。每个合并请求的描述必须写明本次改动在试玩里能看到什么。
- **KTD13. 用检查代替文字规定。** 三道检查：(1) 自动试玩——整局跑约一分钟，要求屏幕上有敌人、发生击杀、能升级、有选卡、没有控制台报错；(2) 测试里不得出现 `it.skip`/`describe.skip`，占位卡数量与 `PENDING_MAX` 必须相等，只能减少；(3) 提交标题里的单元编号必须出现在本计划里。三道检查的报错信息写明怎么修。现存的跳过测试和占位卡记为欠账，只许减少，U19 清零。这样做是因为这几类错误可以机器判断，所以不写成文字规矩。
- **KTD14. 分工。** 战斗画面、界面接线和整局验收由 Claude 做（界面、动画、特效只能由 Claude 画，见既有约定）；规则、卡牌、层与 BOSS 数据由其他 AI 继续做。其他 AI 的每个单元自带接线，不另留给别人；其中画面部分只调用已有的纸片界面和特效接口，不改样式。`cuts` 的含义改回“剪刀数量”，击杀数另设字段。

### High-Level Technical Design

模块和数据流：

```mermaid
flowchart TB
  Data[data 数值与卡牌] --> Content[content 读取并校验]
  Content --> Game[game 一局状态与规则]
  Platform[platform 键鼠 存档 剪贴板] --> App[app 场景与固定步长]
  App -->|输入和命令| Game
  Game --> Core[core 实体池 网格 事件]
  Game -->|状态与事件| Render[render 画布]
  Game -->|状态与事件| Audio[audio 音效]
  Game -->|状态| UI[ui 网页界面]
  UI -->|选卡 剪卡 购买| App
```

一局的阶段：

```mermaid
stateDiagram-v2
  [*] --> 选姿态
  选姿态 --> 野外
  野外 --> BOSS战: 传送门确认召唤
  BOSS战 --> 过层: 打赢第 1 或第 2 层
  过层 --> 野外
  BOSS战 --> 结算: 打赢第 3 层
  野外 --> 结算: 死亡
  BOSS战 --> 结算: 死亡
  结算 --> [*]
```

升级选卡、商店、图鉴、伤害面板和暂停是叠加层，打开时战斗时钟和商人倒计时停住。

一张卡的两面：

```mermaid
flowchart TB
  Card[卡牌数据] --> Player[玩家模板或专门函数]
  Card --> Move[招式原型与参数]
  Player --> Damage[伤害结算入口]
  Cut[剪卡命令] --> Seal[已持有则封存并腾格]
  Cut --> List[本局被剪清单]
  List -->|全部| Boss[BOSS 招式调度]
  List -->|最近 2 张| Elite[精英招式调度]
  Move --> Boss
  Move --> Elite
  Boss --> Hazard[预警几何]
  Elite --> Hazard
  Hazard --> Damage
```

固定步内的顺序：时钟、属性、移动、传送门与商人、刷怪、武器与召唤、被动与经济、敌人、精英与 BOSS、掉落、玩家受击、死亡与复活。

### 起始数值

全部放数据文件，是首轮起点，由 U15 校准。没列出的沿用数值文档。

| 项目 | 起始值 |
|---|---|
| 同屏目标怪量，第 1 层（时间:数量） | 0:00 30，1:00 80，2:00 180，4:00 400，5:00 550，7:00 800 |
| 第 2 层 | 0:00 150，2:00 450，5:00 900，7:00 1200 |
| 第 3 层 | 0:00 250，2:00 700，5:00 1300，7:00 1600 |
| 狂暴 | 目标每 20 秒 +120，到 2000 为止；之后敌人生命每分钟 +12%、伤害每分钟 +6%，不设上限；每 90 秒一只小精英；掉落全额 |
| BOSS 战小怪（R29） | 开打时目标的一半，最多 200 |
| 第 1 层基础生命 | 追踪 24，疾行 14，远程 20，重装 100，分裂 36（碎影 12），冲锋 45，护卫 90，自爆 24；层倍率 1.0 / 2.0 / 3.2 |
| 同屏上限 | 远程 60，自爆 40，护卫 12，重装占比 5%，敌方子弹 150 |
| 经验 | 升级曲线沿用 40×1.15^(级-1)；普通怪必掉，面值 1 乘层时间倍率（0:00 3，1:00 1.5，2:00 0.6，5:00 0.35），特殊怪 2–6 倍；经验球超过上限时合并面值 |
| 金币与道具 | 普通怪 8% 掉 3 金；重装、冲锋、护卫必掉 5 金；回血 0.2%，吸铁石 0.06%，清屏炸弹 0.05% |
| 精英等级修正参考级 | 第 1 层 7 / 9，第 2 层 12 / 14，第 3 层 17 / 19 |
| 商人 | 档位价 C40 / B60 / A90 / S140 ×(1+0.5×已持有等级)×(1+0.25×本局购买次数)；刷新 20，每次 +15；回血 50 金不变；1:15、3:30、5:30 到场 45 秒，提前 10 秒提示 |
| 升级刷新 | 20 金，每次 +10 |
| 精华 | 不设上限，不随层增长 |
| 抽卡权重 | 沿用 50 / 30 / 20，副流派不另调 |
| 三张新卡 | 断罪剑痕：暴击叠 3 层后追踪斩 60，对 90 内 3 个敌人溅射 40%。回锋剑气：每第 3 次近战命中放一道剑气，24 伤害，射程 320。万刃归一：每 8 秒收拢 0.4 秒后向 1.8 倍半径爆开，伤害 2 倍 |

### Assumptions

- 第 2、3 层沿用同一套无边界地图，只换纸色和装饰。
- 需要重做的卡，按卡表“依据 / 后续动作”一栏在实现该卡时定机制和数值，写进数据文件的说明字段。
- 合并卡不单独入池，它的内容只作为目标卡的高等级分支。
- 复活仍是整局一次。

### Risks & Dependencies

- **卡牌工作量最大。** 87 张里很多要重做，BOSS 版也要逐张给原型。缓解：先定模板和招式原型（U3、U7），卡牌批次只填数据和少量专门函数。
- **上千只怪叠加满构筑特效可能掉帧。** 缓解：U4 起用压力页面持续测，U15 用后期构筑在两块显卡上验收。
- **自动跑局不是真人。** 它能发现数值明显偏离和死局，发现不了手感问题；每个合并请求结束时开发方自测一次。
- **预警在怪群里看不清。** 层级顺序和己方特效淡化在 U14 定稿，U6 起就按层级画。
- **本地文件打开的限制。** 单个网页文件下的存档、剪贴板和声音要在打包产物上实测（U13、U15）。

### Open Questions

**Deferred to Implementation**

- 起始数值的最终取值，由 U15 的跑局报告决定。
- 每张重做卡的具体参数。

### Considered and Not Built

- 局中存档：一局 20–25 分钟，关掉页面就重开。朋友反馈中途丢局时再考虑。
- 回放和远程数据回收：战报带随机种子和选择记录。战报不足以定位问题时再考虑。
- 寻路：没有障碍物，敌人直接朝主角走。

---

## Output Structure

```text
data/            characters, enemies, layers, constants, cards_<流派>.json
src/
  core/          现有实体池、网格、事件、随机数
  content/       数据读取与校验
  game/          world/ player/ combat/ cards/ enemies/ loot/ boss/ cut/ layers/
  render/        horde/ 与场内标记、预警、BOSS
  ui/            screens/ hud/
  audio/         sfx
  platform/      keyboard, pointer, storage, clipboard
  app/           场景流转
  devtools/      stress/ scenario/
tests/
  unit/game/     规则与卡牌场景
  integration/   浏览器流程
```

---

## Implementation Units

| U | 内容 | 主要位置 | 依赖 |
|---|---|---|---|
| U1 | 一局骨架与移动 | game/world, app, platform | — |
| U2 | 伤害与属性结算 | game/combat, game/player | U1 |
| U3 | 卡牌格式、模板、起始武器、生效检查 | data, content, game/cards | U2 |
| U4 | 敌人、刷怪、兽潮、狂暴、掉落 | game/enemies, game/loot | U2 |
| U5 | 升级、持卡上限、选卡界面和 HUD | game/cards, ui | U3, U4 |
| U6 | 预警、精英、传送门、第一层 BOSS | game/combat, game/boss | U4 |
| U7 | 剪卡与剪卡招原型 | game/cut, game/boss, ui | U5, U6 |
| U8 | 商人与经济 | game/loot, ui | U5 |
| U9 | 点杀与弹幕卡 | data, game/cards | U7, U8 |
| U10 | 环绕近战与元素领域卡 | data, game/cards | U9 |
| U11 | 召唤、护盾与通用卡 | data, game/cards | U9 |
| U12 | 第 2、3 层 | data, game/layers, game/boss | U7 |
| U13 | 指引、图鉴、面板、结算、设置 | ui, platform | U11, U12 |
| U14 | 画面与声音 | render, audio | U12 |
| U15 | 性能、数值校准与打包 | devtools, tools, tests | U13, U14, U20 |
| U16 | 整局自动试玩与卡死检查 | tests, app | — |
| U17 | 战斗画面接线 | render, app, game/world | U16 |
| U18 | 选卡、剪卡、商人、结算、图鉴、设置、声音接线 | app, ui, audio | U17 |
| U19 | 清零占位卡和被跳过的测试 | data, game/cards, tests | U16 |
| U20 | 第 2、3 层与 BOSS 2、3 接入（U12 的补完） | data, game/layers, game/boss | U17, U18 |

U16–U20 属于 PR4，在 PR1–PR3 剩余内容之前完成；U1–U15 保持原编号。

### PR1: 第一层能从头打完

Waits on: 无

### U1. 一局骨架与移动

- **Goal:** 用正式的一局状态替换占位场景，能选姿态、在无边界地图上移动、暂停和结束。
- **Requirements:** R1, R2, R27
- **Dependencies:** 无
- **Files:** `src/game/world/run.ts`、`src/game/world/clock.ts`、`src/game/player/`、`src/app/game-app.ts`、`src/platform/pointer.ts`、`src/ui/screens/stance.ts`、`src/content/index.ts`、`data/characters.json`、`data/layers.json`、`docs/architecture/architecture.md`、删除 `src/game/world/state.ts`；`tests/unit/game/run.test.ts`、`tests/integration/boot.spec.ts`
- **Approach:** 按 KTD1 建状态和固定步长；镜头 1600×900 居中跟随；沿用 `?manual=1` 手动步进；失去焦点自动暂停。样品世界 `horde.ts` 在 U4 接管后删除。
- **Patterns to follow:** `src/app/game-app.ts` 的场景切换、`src/core/step.ts`。
- **Test scenarios:**
  - 选追锋后生命 100、移速 200；选连射后生命 90、移速 205。
  - 同一种子和同一输入推进相同步数，主角位置一致。
  - 按住左键时朝光标移动；设置关掉后左键不移动；键盘输入优先。
  - 暂停时时钟不走。
  - 浏览器里从标题进入一局并看到主角移动。
- **Verification:** 打开页面能选姿态进入空战场并走动；类型和依赖检查通过。

### U2. 伤害与属性结算

- **Goal:** 全部伤害、治疗和护盾走一个可记录的入口。
- **Requirements:** R13, R17, R19
- **Dependencies:** U1
- **Files:** `src/game/combat/damage.ts`、`src/game/combat/record.ts`、`src/game/player/stats.ts`、`data/constants.json`；`tests/unit/game/damage.test.ts`
- **Approach:** KTD3；公式按数值文档 §2；属性汇总来源为姿态、卡牌、精华。
- **Execution note:** 先写公式测试。
- **Test scenarios:**
  - 7 护甲、单发 8：无破甲得 1，35% 得 3，60% 得 5；破甲来源相加超过 60% 时按 60%。
  - 玩家受击后 0.6 秒内第二次伤害无效；同一步两次伤害只结算高的。
  - 护盾先吸收，溢出扣生命，吸收量单独记录。
  - 对剩 5 生命的敌人打 30：有效 5、过量 25。
  - 每种结果各发出一个对应事件。
- **Verification:** 公式测试通过；记录能按卡汇总。

### U3. 卡牌格式、模板、起始武器与生效检查

- **Goal:** 定好卡牌数据和八种模板，两种起始武器可打，生效检查框架就位。
- **Requirements:** R2, R5, R20
- **Dependencies:** U2
- **Files:** `data/cards_precision.json`、`data/cards_barrage.json`、`src/content/cards.ts`、`src/game/cards/`、`src/game/combat/combat.ts`；`tests/unit/content/cards.test.ts`、`tests/unit/game/cards/effect.test.ts`
- **Approach:** KTD5、KTD2、KTD8；先落追踪剑、飞剑连射和两种姿态特性（遭遇 §5），每种模板至少一张样例卡。
- **Patterns to follow:** `src/content/horde.ts` 的逐项校验。
- **Test scenarios:**
  - 缺字段、未知模板、缺 BOSS 版的卡数据在读取时报出卡 id。
  - Covers AE5. 两种姿态站着不动、敌人贴身时，10 秒内都能打死敌人。
  - 追锋：追踪剑优先精英和远程目标；对同一精英的首次命中附加伤害 8 秒内只触发一次。
  - 连射：三次施放未受击后下一次多 1 发；受击清零。
  - 故意放一张什么都不做的卡，生效检查失败。
- **Verification:** 两种起始武器在页面上打得到怪；生效检查对所有已有卡运行。

### U4. 敌人、刷怪、兽潮、狂暴与掉落

- **Goal:** 八种敌人的行为、按曲线增长的怪群和掉落。
- **Requirements:** R4, R11, R12, R13, R29
- **Dependencies:** U2
- **Files:** `data/enemies.json`、`data/layers.json`、`src/game/enemies/`、`src/game/layers/spawner.ts`、`src/game/loot/`、`src/render/horde/`、`src/devtools/stress/`、`src/content/`、删除 `src/game/world/horde.ts`、`src/content/horde.ts` 和 `data/combat_horde.json`；`tests/unit/game/spawner.test.ts`、`tests/unit/game/enemies.test.ts`、`tests/unit/game/loot.test.ts`、`tests/integration/stress.spec.ts`
- **Approach:** 行为按遭遇 §2，兽潮阵型按旧决定；数值按起始数值；道具和掉落规则没写到的照 `demo/src/sim/pickups.mjs`。压力页面改为驱动正式状态（KTD1）。
- **Test scenarios:**
  - 第 1 层 0:00、2:00、5:00 的目标怪量等于数据里的关键点，中间线性插值。
  - 第 1 层 1:59 不出远程体，2:00 后出。
  - Covers AE3. 数量到 2000 后，再过 1 分钟新怪生命高 12%、伤害高 6%。
  - 远程体开火前有 0.45 秒蓄力，屏幕外不开火；冲锋体路径预警宽度等于碰撞宽度；自爆体被打死不爆。
  - 分裂体死亡出 2 个碎影；多个护卫光环只减 25%。
  - 超过经验球上限时合并，地上总面值不变。
  - 清屏炸弹对精英只打最大生命的 50%。
- **Verification:** 页面上怪量随时间上涨；压力页面在正式状态上给出结果。

### U5. 升级、持卡上限、选卡界面和 HUD

- **Goal:** 经验升级、三选一、6+6 格子和战斗信息显示。
- **Requirements:** R6, R7, R8, R15, R16, R18, R28
- **Dependencies:** U3, U4
- **Files:** `src/game/cards/pool.ts`、`src/game/cards/offers.ts`、`src/ui/screens/levelup.ts`、`src/ui/hud/`；`tests/unit/game/offers.test.ts`、`tests/integration/levelup.spec.ts`
- **Approach:** 抽池和权重按基线 R7–R9；攻击与辅助的分类在卡面和 HUD 上用形状加文字区分；鼠标停在已持有卡上显示当前实际数值。
- **Test scenarios:**
  - Covers AE1. 6 张攻击、4 张辅助时，三选一没有新攻击卡，可以有新辅助卡。
  - 起始武器在池内且占一个攻击格。
  - 第 1–3 次升级每次至少一张主或副流派进攻卡；第 4 次前没拿到主派核心时必给一张。
  - 两类都满且无可升级卡时，三个选项来自回血、金币、精华，选中后立即到账。
  - 刷新价格 20、30、40；金币不足时不扣。
  - 升级界面打开时战斗不推进；点整张卡即可选中。
- **Verification:** 页面上能升级、选卡、看当前数值；界面截图存入 `production/qa/evidence/`。

### U6. 预警、精英、传送门和第一层 BOSS

- **Goal:** 能找到传送门、打两种精英和断律巡狩者。
- **Requirements:** R1, R3, R4, R13, R16, R29
- **Dependencies:** U4
- **Files:** `src/game/combat/hazard.ts`、`src/game/boss/`、`src/game/enemies/elite.ts`、`src/game/layers/portal.ts`、`src/game/boss/bounty.ts`、`src/render/hazard.ts`、`src/render/boss.ts`、`src/ui/hud/boss-bar.ts`；`tests/unit/game/hazard.test.ts`、`tests/unit/game/boss1.test.ts`
- **Approach:** KTD4、KTD11；招式按遭遇 §3–§4；传送门距出生点 3000–6000，屏幕边缘箭头指向，靠近后确认才召唤；开打取消未到的精英和兽潮；狂暴中开打先退出狂暴。击杀赏金为 45 乘提前系数（0:00 为 2.0，线性降到 7:00 的 1.0）。U12 完成前，打赢第一层直接进结算。
- **Test scenarios:**
  - 圆、缺口环、直线、扇形内外各一个点，判定与几何一致。
  - 每个招式从预警出现到判定不少于 0.6 秒。
  - 剑环固定留 3 个缝，站缝里不受伤。
  - BOSS 生命首次到 50% 触发一次双裁，再掉到更低不重复。
  - 等级修正：参考级时系数 1，高 8 级为 1.56，低 10 级为 0.65。
  - 召唤瞬间地上经验球计入折算等级，之后捡球不改血量。
  - 3:00 出游猎型、5:00 出镇卫型。
  - BOSS 开打时小怪目标是当时的一半，最多 200，整场保持。
- **Verification:** 页面上能打完第一层 BOSS；预警截图存证。

### U7. 剪卡与剪卡招原型

- **Goal:** 完整的剪卡规则，七类原型让 BOSS 和精英用上被剪的卡。
- **Requirements:** R9, R10
- **Dependencies:** U5, U6
- **Files:** `src/game/cut/`、`src/game/boss/moves/`、`src/ui/screens/cut.ts`、`src/ui/hud/boss-silhouette.ts`；`tests/unit/game/cut.test.ts`、`tests/unit/game/boss-moves.test.ts`、`tests/integration/cut.spec.ts`
- **Approach:** 规则按基线 R11–R20；原型和调度按 KTD6；招式起始参数参考旧版 `bossSpec`。确认框列出失去什么、BOSS 多什么、得到什么，已持有卡二次确认。
- **Test scenarios:**
  - Covers AE2. 攻击格满时剪掉已持有攻击卡：它继续攻击、等级不变、不再出现在升级和商店，可拿一张新攻击卡。
  - 剪未持有卡：离开本局池，到账 25 金和对应流派精华，预览值等于到账值。
  - 次数 3 / 2 / 1 跨层保留；BOSS 战中不能剪；同一张卡不能剪两次。
  - 剪 5 张后 BOSS 带 5 张的招，精英带最近 2 张且按 0.3 缩小。
  - 同类行为第二张按 0.6 衰减，下限 0.15。
  - Covers AE4. 零剪卡时 BOSS 只放专属招。
  - 击杀赏金只有基础 45 乘提前系数。
- **Verification:** 页面上剪一张卡后能在 BOSS 剪影里查到，并在战斗中看到它的招。

### U8. 商人与经济

- **Goal:** 定时到场的商人和递增价格。
- **Requirements:** R14, R15, R16
- **Dependencies:** U5
- **Files:** `src/game/loot/merchant.ts`、`src/ui/screens/merchant.ts`；`tests/unit/game/merchant.test.ts`
- **Approach:** 价格按起始数值；货架逻辑参考 `demo/src/sim/merchant.mjs`；价格计数放在一局状态里。
- **Test scenarios:**
  - 第一次买未持有 B 档卡 60 金，买过一张后同档 75 金。
  - 本局第三次刷新 50 金，换一位商人不归零。
  - 货架显示买后等级；某类格满时只上该类已持有卡。
  - 提前 10 秒提示；到场 45 秒后离开；剩余时间按分秒显示。
  - BOSS 开打时商人离开。
- **Verification:** 页面上能买卡、回血、刷新。

### U9. 点杀与弹幕卡

- **Goal:** 御剑者两个主流派的全部首批卡和断罪剑痕可玩。
- **Requirements:** R5, R10, R20
- **Dependencies:** U7, U8
- **Files:** `data/cards_precision.json`、`data/cards_barrage.json`、`src/game/cards/handlers/`、`src/game/boss/moves/`；`tests/unit/game/cards/precision.test.ts`、`tests/unit/game/cards/barrage.test.ts`
- **Approach:** 卡单见 Appendix；机制按卡表“依据 / 后续动作”。
- **Execution note:** 每张卡先写场景断言，再填数据。
- **Test scenarios:**
  - 每张卡每一级通过生效检查，升级带来可测的变化。
  - 每张卡的 BOSS 版发出带预警的招，主角走开可以躲掉。
  - 专精的破甲 15 / 25 / 35%；贯穿掷自带 20% 只作用于自身。
  - 断罪剑痕叠满 3 层追加一次斩击，对 BOSS 不按百分比生命伤害。
  - 复数只增加弹体类数量。
- **Verification:** 两个姿态各用主流派打完第一层。开发方自测第一层并记录问题。

### PR2: 卡池做完整

Waits on: PR1（合并后开始，用到它的卡牌格式和招式原型）。项目说明要求主干开发，第一层能打完后先进主干。

### U10. 环绕近战与元素领域卡

- **Goal:** 两派首批卡、回锋剑气和万刃归一。
- **Requirements:** R5, R10, R16, R17, R20
- **Dependencies:** U9
- **Files:** `data/cards_melee.json`、`data/cards_element.json`、`src/game/cards/handlers/`、`src/render/effects/`；`tests/unit/game/cards/melee.test.ts`、`tests/unit/game/cards/element.test.ts`
- **Approach:** 环绕物持续判定（KTD2）；己方领域画淡并限制叠加层数。
- **Test scenarios:**
  - 每张卡每级和 BOSS 版通过生效检查。
  - 敌人紧贴主角中心时剑环仍造成伤害。
  - 万刃归一收拢期间仍有碰撞伤害；回锋剑气第 3、6 次命中触发。
  - 减速和领域对同一敌人的叠加按卡面上限。
  - 阻挡类效果挡住敌人或子弹时发出阻挡事件。
- **Verification:** 副流派随机到这两派时能玩；页面截图确认敌我范围可分。

### U11. 召唤、护盾与通用卡

- **Goal:** 剩下三组卡，完整卡池就位。
- **Requirements:** R5, R10, R17, R18, R20
- **Dependencies:** U9
- **Files:** `data/cards_summon.json`、`data/cards_guard.json`、`data/cards_common.json`、`src/game/cards/handlers/`、`src/game/player/revive.ts`；`tests/unit/game/cards/summon.test.ts`、`tests/unit/game/cards/guard.test.ts`、`tests/unit/game/cards/common.test.ts`
- **Approach:** 召唤物是有实体、可见弹道的单位，不做瞬时伤害；BOSS 的召唤附属物按基线 R34。
- **Test scenarios:**
  - 每张卡每级和 BOSS 版通过生效检查。
  - 炮台开火有弹道事件，HUD 显示下次部署剩余时间。
  - 借款类卡到账等于卡面数额并显示欠款。
  - 需要自选的卡弹出选择，未选前不生效。
  - 复活整局只触发一次；护盾破碎类效果在护盾归零时触发一次。
  - 本局卡池 59–60 张，主副流派和 16 张通用全在，其余四派各 5 张且含协同或补短板卡。
- **Verification:** 全部首批卡和三张新卡进入抽池并通过生效检查。

### PR3: 三层和发给朋友

Waits on: PR1 和 PR2（合并后开始，数值校准需要完整卡池）。项目说明要求主干开发，完整卡池先进主干。

### U12. 第 2、3 层

- **Goal:** 过层、第 2、3 层怪组、裂隙中枢和终律核心，能通关。
- **Requirements:** R1, R3, R4
- **Dependencies:** U7
- **Files:** `data/layers.json`、`src/game/layers/transition.ts`、`src/game/boss/`、`src/render/boss.ts`、`src/devtools/scenario/`、`vite.config.ts`；`tests/unit/game/transition.test.ts`、`tests/unit/game/boss2.test.ts`、`tests/unit/game/boss3.test.ts`
- **Approach:** 招式按遭遇 §4.3–§4.4；过层规则按旧决定；调试页按 KTD13。
- **Test scenarios:**
  - 过层后经验金币自动收取、敌人清空、回复缺失生命 50%、卡和金币保留。
  - 第 2 层加分裂和冲锋，第 3 层加护卫和自爆。
  - 折光的新增射线在第一次预警时就完整出现。
  - 终审的安全区先显示再重排，终幕弹幕只放一次。
  - 引律塌缩的牵引速度低于主角移速。
  - 打赢第 3 层进结算。
- **Verification:** 从开局到通关能走通一局。

### U13. 指引、图鉴、面板、结算和设置

- **Goal:** 玩家看得懂、查得到、能把战报发回来。
- **Requirements:** R18, R19, R21, R22, R25, R27
- **Dependencies:** U11, U12
- **Files:** `src/ui/screens/onboarding.ts`、`codex.ts`、`damage-panel.ts`、`settlement.ts`、`settings.ts`、`src/game/world/report.ts`、`src/platform/storage.ts`、`src/platform/clipboard.ts`；`tests/unit/game/report.test.ts`、`tests/integration/settlement.spec.ts`
- **Approach:** 指引时机按遭遇 §6；战报字段按基线 R43，另带版本号和种子；参考 `demo/src/ui/report.mjs`。界面文字写给第一次玩的人。
- **Test scenarios:**
  - 每条指引只在首次出现，刷新页面后不重复；设置里可以重置。
  - 图鉴列出全部卡，包括本局不在池里的。
  - 伤害面板合计等于结算记录合计。
  - 战报包含 R43 的每一项；复制按钮在打包文件里可用，失败时文本被选中。
  - 音量和左键移动设置重开后保留。
- **Verification:** 在打包出的单个文件里走完指引、图鉴、结算和复制；各界面截图存证。

### U14. 画面与声音

- **Goal:** 整局按纸片剪裁画法呈现，有移动表现和音效。
- **Requirements:** R16, R17, R19, R23, R25
- **Dependencies:** U12
- **Files:** `src/render/`、`src/audio/sfx.ts`、`assets/provenance.yaml`；`tests/unit/render/layers.test.ts`
- **Approach:** 画法按怪潮画法需求；层级从下到上为纸底、己方领域、掉落、小怪、己方弹体、敌方预警、敌方子弹、精英与 BOSS、传送门和可互动物、主角、数字。音效从 `demo/src/audio/sfx.mjs` 移植，由事件触发。
- **Test scenarios:**
  - 层级顺序测试：敌方预警和传送门在任何己方效果之上。
  - 每种伤害和阻挡事件都有对应画面和音效映射，缺映射时测试失败。
  - 同一帧大量命中时同类音效限量。
- **Verification:** 后期战场截图里主角、敌弹、预警、传送门和八种敌人可辨认；用有窗口的浏览器截图。

### U15. 性能、数值校准与打包

- **Goal:** 两块显卡达标，数值落在目标区间，产出发给朋友的文件。
- **Requirements:** R1, R11, R24, R26
- **Dependencies:** U13, U14
- **Files:** `src/devtools/stress/`、`data/devtools_stress.json`、`tests/balance/bot.ts`、`tests/balance/balance.test.ts`、`package.json`、`vite.config.ts`、`tools/package.mjs`、`README.md`、`production/qa/evidence/`
- **Approach:** 压力场景用 2000 只怪加第 3 层后期构筑。跑局按 KTD9，用固定种子；整局模拟耗时长，单独用 `npm run balance` 跑，不进单元测试。调数顺序按数值文档 §10。
- **Test scenarios:**
  - 站着不动的跑局在两种姿态下都死在第 1 层。
  - 固定种子集的召唤时折算等级中位数落在 8–12、13–17、18–22。
  - BOSS 战时长中位数在 60–90 秒。
  - 至少一个固定种子零剪卡通关。
  - 跑局通关时长落在 20–25 分钟。
- **Verification:** 两块显卡结果通过；打包文件从磁盘打开能打完整局；跑局报告和证据入库。

---

### PR4: 补完——让第一层真正能玩（按 U16 → U17 → U18 → U19 → U20 顺序）

Waits on: 无。合并顺序放在 PR1–PR3 已合并内容之后；它是对 U1–U15 缺口的补完，所以与它们同属一个交付，只是按“先能玩”排在 PR2 的剩余卡牌和 PR3 的第 2、3 层之前。

**2026-12-06 现状核对（主干 3dea88f）：**

| 原单元 | 现状 | 缺口由谁补 |
|---|---|---|
| U1、U2 | 基本完成（一局骨架、移动、结算） | 起手卡未发放；`cuts` 语义错 → U17 |
| U3 | 部分：格式和检查在，27 张占位，生效测试大量被跳过 | U16 加卡死检查，U19 清零 |
| U4 | 规则和运行时在，画面上看不到敌人和掉落 | U17 |
| U5 | 界面已做，未接进游戏；HUD 格子是空的 | U17、U18 |
| U6 | 第一层 BOSS 规则在，预警、BOSS 画面未接 | U17 |
| U7、U8 | 剪卡、商人规则在，界面未接 | U18 |
| U9–U11 | 部分，其余是占位 | U19 |
| U12 | 只有层数据，没有刷怪规则与 BOSS 2、3 | U20 |
| U13、U14 | 界面和特效已做，未接；声音未接 | U18 |
| U15 | 未开始 | 保持原位，最后做 |

### U16. 整局自动试玩与卡死检查

- **Goal:** 建一道机器检查，使“游戏不能玩”和“测试被悄悄跳过”无法再合并。
- **Requirements:** R1, R11, R20（整局可玩与每张卡生效的前提）
- **Dependencies:** 无
- **Files:** `tests/integration/playthrough.spec.ts`、`src/app/game-app.ts`（暴露试玩所需的只读状态，沿用 `window.game` 钩子）、`tests/unit/game/cards/effect.test.ts`、`tests/unit/guards/` 下的新守卫测试、`.github/workflows/`（若自动检查未覆盖 e2e 则补上）
- **Approach:**
  - 自动试玩用单文件构建打开页面，选姿态进入一局，由脚本按固定输入跑约 60 秒游戏时间（用手动步进，避免依赖真实时间）。
  - 通过标准：屏幕上敌人数大于 0 且逐渐增多、击杀数大于 0、至少升级一次并出现选卡、起手卡已在攻击格里、控制台零报错。
  - 守卫测试：扫描 `tests/` 里的 `.skip`，数量只许少于已登记的欠账；`PENDING_MAX` 必须等于数据里占位卡的实际数量；提交编号检查放在提交说明检查里，找不到则写入合并请求模板。
  - 先接的检查在现状下必然失败，这是预期：U17 起逐步让它通过，期间欠账登记为当前数。
- **Execution note:** 先写失败的试玩，再由 U17 让它通过。
- **Test scenarios:**
  - 在现状主干上运行试玩，因“屏幕上没有敌人”失败，报错信息指向 U17。
  - 新增一处 `it.skip`，守卫测试失败并提示“只许减少”。
  - 占位卡从 27 降到 20 但 `PENDING_MAX` 没改，守卫测试失败。
- **Verification:** 试玩和守卫在自动检查里能跑；报错信息说明怎么修。

### U17. 战斗画面接线（Claude 做）

- **Goal:** 玩家一进入一局就看到完整战场：敌人、子弹和攻击、掉落、预警、精英、BOSS，且起手卡已装备。
- **Requirements:** R2, R4, R11, R13, R16, R17（战场清晰与持续压力）
- **Dependencies:** U16
- **Files:** `src/render/stage.ts`、`src/render/fx/`（只接线，不改样式）、`src/app/game-app.ts`、`src/game/world/run.ts`、`src/game/cards/runtime.ts`（只用其出口）、`tests/unit/game/run.test.ts`、`tests/integration/playthrough.spec.ts`
- **Approach:**
  - 渲染按固定顺序画：桌面 → 掉落与敌群 → 预警 → BOSS、传送门、主角 → 攻击 → 红边（顺序见 `src/render/fx/stage.ts`）。
  - 每一帧从 `run` 取出敌人、`pendingShots`/攻击事件、掉落、预警，交给现有特效；击杀、升级、受伤触发对应特效和镜头反馈。
  - 开局调用 `addOwnedCard` 发起手卡；HUD 每帧用 `makeHud` 的数据更新。
  - `run.cuts` 改回剪刀数量，击杀数另设 `kills`；同步改所有读取处和测试。
  - 敌人数量上千时只改数据到节点的映射，不新建对象池之外的节点；性能按 U15 校准，这里只要不明显卡顿。
- **Test scenarios:**
  - 开局 5 秒内屏幕上有敌人，起手卡在攻击格里。
  - 站着不动被敌人打到会掉血并出现受伤反馈。
  - 击杀产生掉落，走近能拾取，经验条增长。
  - 第一层 BOSS 出场时有预警图形，预警结束后命中判定与图形一致（用同一份 `hazard`）。
  - `cuts` 只在拿到剪刀时增加，击杀不改变它。
- **Verification:** U16 的试玩通过；截图（含窗口浏览器）入库 `production/qa/evidence/`。

### U18. 选卡、剪卡、商人、结算、图鉴、设置、声音接线（Claude 做）

- **Goal:** 一局从标题到结算的所有界面都在游戏里出现并能操作，声音沿用旧版。
- **Requirements:** R6, R7, R8, R9, R14, R15, R18, R19, R21, R22, R25, R27（选卡、剪卡、商店、图鉴、指引、结算、声音、设置）
- **Dependencies:** U17
- **Files:** `src/app/game-app.ts`、`src/ui/screens/`（只接线，不改样式）、`src/audio/`、`src/platform/`、`tests/integration/playthrough.spec.ts`
- **Approach:**
  - 升级时暂停并 `showChoice`，把玩家选择作为命令交给 `game` 层；界面不持有规则。
  - BOSS 战结束出现剪卡画面；商人出现时打开商人界面；暂停菜单接图鉴、伤害统计、设置；死亡和通关进结算。
  - 声音沿用旧版音效，无音乐；触发走音频事件而不是界面直接调用。
  - 动画可跳过并遵守减弱动效设置。
- **Test scenarios:**
  - 升到下一级时出现选卡，按 1 选第一张后持卡数加一，继续游戏。
  - 持卡满格时选择新卡要求先换掉一张，且不会出现超过上限的状态。
  - 打赢第一层 BOSS 后出现剪卡；剪掉已持有卡后它继续生效但不占格。
  - 商人界面买卡扣金币，价格按整局累计上涨。
  - 死亡后进结算，显示击杀数和伤害统计。
  - 设置里关掉“按住左键移动”后，左键不再移动。
- **Verification:** 试玩脚本走完“升级选卡 → 打 BOSS → 剪卡 → 商人 → 结算”；截图入库。

### U19. 清零占位卡和被跳过的测试（其他 AI 做）

- **Goal:** 27 张占位卡有真实行为，所有生效测试都真跑，欠账归零。
- **Requirements:** R5, R20（卡池完整与每张卡生效）
- **Dependencies:** U16（要用它的卡死检查），可与 U17、U18 并行
- **Files:** `data/card_pending.json`、`data/cards_*.json`、`src/game/cards/`、`tests/unit/game/cards/effect.test.ts`
- **Approach:** 每次只处理一个流派；每张卡实现后从待办表移除、对应测试取消跳过、`PENDING_MAX` 同步下调，三者在同一个提交里。遵守“不得硬编码”：数值进数据文件。每个流派合并前，至少有一张该流派的卡在自动试玩里被装备并出手一次。
- **Test scenarios:** 沿用 U3 的“每张卡每一级生效”检查；另加：任一流派的代表卡能在试玩里打出可见效果。
- **Verification:** `PENDING_MAX` 为 0，仓库里没有 `it.skip`，U16 守卫测试通过。

### U20. 第 2、3 层与 BOSS 2、3 接入（其他 AI 做，沿用 U12 的内容）

- **Goal:** 第二、三层有各自的刷怪规则和 BOSS，一局能从第一层打到第三层。
- **Requirements:** R1, R3, R10, R12, R29（三层三 BOSS）
- **Dependencies:** U17、U18（先让第一层完整可玩），U7
- **Files:** `data/layers.json`、`data/bosses*.json`、`src/game/layers/spawner.ts`、`src/game/boss/`、`tests/unit/game/`、`tests/integration/playthrough.spec.ts`
- **Approach:** 逐层完成，每完成一层，自动试玩就增加一段“进入该层并出现该层 BOSS”；BOSS 的招式、预警和命中沿用 `hazard` 共用几何。不动已定的数值区间，调数留给 U15。
- **Test scenarios:**
  - 每层刷怪表只含该层的敌人，数量曲线符合数据。
  - BOSS 2、3 各自学会上一层被剪走的招（沿用剪卡规则）。
  - 试玩脚本在作弊开关下能连续进入三层并看到三个 BOSS。
- **Verification:** 三层试玩通过；BOSS 战场内小怪不超过约 200 只。

---

## Verification Contract

| 检查 | 适用 | 通过标准 |
|---|---|---|
| `npm run typecheck` | 全部单元 | 无类型错误 |
| `npm run test:unit` | 全部单元 | 全部通过，含模块依赖检查和卡牌生效检查 |
| `npm run test:e2e` | 有浏览器测试的单元 | 通过 |
| `npm run stress` | U4、U15 | U4 给出有效结果；U15 两块显卡都通过 |
| `npm run balance` | U15 | U15 列出的跑局场景通过，报告入库 |
| 整局自动试玩（U16） | U17 起每个合并请求 | 敌人在屏幕上、有击杀、能升级选卡、无控制台报错；随 U18、U20 扩展到剪卡、商人、三层 |
| 卡死检查（U16） | 全部单元 | 无 `it.skip`（欠账只减不增）；`PENDING_MAX` 等于占位卡实际数 |
| `npm run package` | 每个合并请求 | 生成单个网页文件，进不到调试页面 |
| 界面和画面截图 | U5–U8、U10、U13、U14 | 存入 `production/qa/evidence/`；画布文字用有窗口的浏览器判断 |
| GitHub 自动检查 `check` | 合并前 | 通过 |

---

## Definition of Done

- PR4（U16–U20，先于 PR1 的验收）：自动试玩通过，两种姿态能从标题打到结算，剪卡、商人、选卡都在游戏里出现；占位卡与跳过的测试清零；三层三 BOSS 各自在试玩里出现。
- PR1：两种姿态能用点杀和弹幕卡打完第一层，剪卡、商店可用，开发方自测过一局。
- PR2：首批卡和三张新卡全部进池并通过生效检查。
- PR3：R1–R29 各有实现或证据，AE1–AE5 通过，打包文件交给黄鱼。
- README、架构文档和项目说明里的命令与目录与代码一致。
- 试过又放弃的实现代码已从改动中删除。
- 每个合并请求经代码审查、自动检查通过后合并。

---

## Appendix

首批卡位，带 * 的是改后入池。

| 单元 | 流派 | 卡 id |
|---|---|---|
| U9 | 点杀剑击 | w_homing w_piercethrow w_boomerang w_backhammer* w_chain w_fireball w_icespike* p_crit p_focus* w_critshot w_strike，新卡 w_verdict |
| U9 | 弹幕射击 | w_volley w_fan w_nway w_bounce w_burst p_projspeed p_amount w_darkorb w_poisonfire w_firework w_clock w_frontgun |
| U10 | 环绕近战 | w_sweep w_thrust w_frenzy w_orbit w_aura w_wave p_area w_quake w_tornado，新卡 w_swordwave w_orbitburst |
| U10 | 元素领域 | w_gas w_firepool w_icearray w_lightbeam p_duration p_slowaura w_storm w_blizzard w_pillar w_erase w_linger w_singularity |
| U11 | 召唤机关 | w_drone w_turret p_leftover s_bull s_duck s_firefly s_mistletoe s_imp s_hopper s_boar s_hero s_cerberus |
| U11 | 护盾反打 | w_fist p_vitality p_regen p_armor p_shield p_shieldbreak p_revive p_lifesteal p_invuln p_evasion s_wall w_retaliate |
| U11 | 通用/经济 | p_might p_haste p_resonance p_luck p_curse p_growth p_magnet p_speed p_greed e_gamble e_idle e_roam e_debtblade e_banknote p_chest p_comprehension |

每张卡是否“改后入池”和要改什么，以 `docs/brainstorms/not-old-not-new/school-refinement-2026-12-06.md` 为准。
