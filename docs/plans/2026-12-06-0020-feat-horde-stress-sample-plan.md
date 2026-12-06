---
title: Cut Survivor Horde Stress Sample - Plan
type: feat
date: 2026-12-06
topic: horde-stress-sample
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-brainstorm
execution: code
---

# Cut Survivor Horde Stress Sample - Plan

## Goal Capsule

- **Objective:** 搬旧版玩法之前，黄鱼有实测依据知道新版在同屏 2000 只怪时能否流畅。
- **Means:** 用正式的战斗底层搭一个只在本机用的固定测试场景，一条命令在两块显卡上跑出结果（KTD1、KTD5、KTD7）。
- **Product authority:** 黄鱼。本计划只覆盖第 1 阶段“压力样品”，其余阶段不在范围内。
- **Execution profile:** 一个合并请求交付全部单元。性能优化以实测数字为依据。
- **Stop conditions:** 需要改系统显卡设置或重启电脑时停下问黄鱼（R10）。任一显卡在现有方案内用尽办法仍不达标时，带数据问黄鱼（R11）。需要下载新依赖或浏览器时先问黄鱼。
- **Open blockers:** 无。

---

## Product Contract

**Product Contract preservation:** 要求、编号和验收示例未改；增加了黄鱼在规划时确认的 Success Criteria 和一条范围边界；原“待规划问题”已由下方技术决策解决。

### Summary

一个缩小版的战斗场景：2000 只怪追着主角，攻击、子弹、经验块、伤害数字和纸屑同时在场。
屏幕上能看到帧数和耗时，集成显卡与独立显卡分别实测。

### Problem Frame

旧试玩版按每层 80 到 150 只普通怪设计，朋友试玩时反映怪量不够。
新版要撑住 2000 只，但目前只有标题画面和一个能移动的方块，没有任何帧数实测。

如果等旧版玩法搬完才发现撑不住，返工的是整套战斗代码。

### Key Decisions

- **两块显卡都要达标。** 独立显卡即使轻松通过也要实测。(session-settled: user-directed — chosen over 只以集成显卡为准、只以独立显卡为准: 两个结果都要有) Governs R8, R9.
- **只在本机测。** (session-settled: user-directed — chosen over 另出一份测试版发给朋友: 本阶段不需要朋友的数据) Governs R12.
- **不靠砍内容过关。** (session-settled: user-approved — chosen over 达不到时自行减少怪数或降低画质: 目标本身不由执行者改) Governs R11.
- **样品是缩小版战斗，不是只画怪。** 只画移动的怪不能说明带战斗时也流畅。Governs R1, R2.

### Requirements

**场景内容**

- R1. 同屏 2000 只普通怪持续追着主角移动，画法按[怪潮美术需求](2026-12-05-2227-feat-horde-art-direction-plan.md)的 R1 到 R5。
- R2. 范围攻击持续命中怪群，双方子弹、经验块、伤害数字和死亡纸屑同时在场，收敛方式按怪潮美术需求的 R6、R7、R9、R10，数量取偏多的水平。
- R3. 怪被打死后立即补充，整个测试过程同屏保持 2000 只。
- R4. 主角可以用方向键走动，不会死亡。
- R5. 场景是固定的，同样的设置每次运行可以互相比较。

**测量**

- R6. 运行时屏幕上显示实时帧数和各部分耗时。
- R7. 每次测试给出一份可保存的结果，包含帧数、卡顿情况、实际使用的显卡和画面大小。

**达标判定**

- R8. 在黄鱼这台电脑上插电、全屏，集成显卡和独立显卡分别运行固定场景至少 1 分钟，都保持 60 帧且没有周期性卡顿。
- R9. R7 记录的显卡不是要测的那块时，该次结果不算数。
- R10. 测试需要改系统显卡设置或重启电脑时，先问黄鱼。
- R11. 任一显卡达不到时先在现有方案内优化；办法用尽仍达不到，带着数据问黄鱼。

**交付**

- R12. 压力场景不进朋友版。
- R13. 达标的结果和画面截图保留在项目里。

### Success Criteria

R8 的“保持 60 帧、没有周期性卡顿”按下表判定。帧间隔指相邻两次画面更新之间的时间；画面封顶每秒 60 次。

| 项目 | 达标线 |
|---|---|
| 热身 | 开始后 5 秒不计 |
| 统计时长 | 之后连续 60 秒 |
| 平均帧数 | 不低于 59 |
| 慢帧（间隔超过 20 毫秒） | 不超过总帧数的 1% |
| 明显卡顿（间隔超过 30 毫秒，即至少丢一帧） | 不超过 3 次 |
| 最长一次间隔 | 不超过 50 毫秒 |

### Acceptance Examples

- AE1. **Covers R8, R9.** 让浏览器使用集成显卡运行场景 1 分钟，结果里的显卡名是集成显卡，帧数达标。
- AE2. **Covers R2, R3.** 测试进行到最后几秒时截图，同屏仍是 2000 只怪，子弹、经验块、伤害数字和纸屑都在。
- AE3. **Covers R12.** 打开出包命令生成的朋友版，进不到压力场景。

<!-- ce-section: work-relationships -->
### How This Work Fits Together

本计划只覆盖第 1 阶段。下面的划分是当前理解，之后可以调整。

- 第 0 阶段底座（[计划](2026-12-05-2359-feat-web-foundation-plan.md)）。已合并；本计划在它的模块划分上做。
- 第 2 到 4 阶段：搬核心战斗、剪卡与 BOSS、其余系统。Depends on 本计划达标。
- 第 5 阶段：按上千只怪重做数值。Depends on 旧版搬完。

### Scope Boundaries

- 不做升级、剪卡、BOSS、商店和结算。
- 不搬旧版的武器、卡牌和数值，场景里的攻击只为产生测帧数需要的负载。
- 不做菜单和正式界面，不做新怪物外形。
- 场地就是一屏大小，不做镜头跟随和大地图。
- 不发给朋友测试。
- 后台线程和底层语言加速仍按[网页版架构需求](2026-12-05-2155-refactor-web-architecture-plan.md)处理：只在证明现有方案不够时重新讨论。
- 评估过、本次不做：把画图素材改成构建时自动合图（架构需求 R8）和素材预览页（R10）。样品在启动时用代码画出素材即可测帧数；换手绘素材时再做。
- 评估过、本次不做：测量显卡自身耗时。帧间隔和各部分耗时已能判定是否达标；如果不达标又分不清瓶颈在哪，再加。

### Dependencies / Assumptions

- 本机两块显卡是 Intel Iris Xe 和 NVIDIA RTX 3070 Ti（2026-12-06 查询），以这台电脑的集成显卡代表“带集成显卡的普通笔记本”。
- 屏幕分辨率 2560×1440、刷新率 240Hz；达标只要求 60 帧。
- 画法草图只验证过看感，帧数没有实测过。

---

## Planning Contract

### Key Technical Decisions

- KTD1. **战斗底层按正式代码写，下一阶段直接沿用。** 实体存放在固定容量的数组池里，邻近查询走均匀网格，命中和死亡用预分配的事件缓冲传给画面；运行中的循环里不新建对象。这满足架构需求的“查询耗时不随敌人总数两两相乘”和“画面只读状态”。(session-settled: user-approved — chosen over 只写一次性演示代码: 样品通过后第 2 阶段不用重写)
- KTD2. **小怪之间轻微互相挤开。** 2000 只全部追主角时不处理会叠成一团，画面和计算量都不代表真实战斗。邻居查询走 KTD1 的网格。(session-settled: user-approved — chosen over 怪可以完全重叠: 样品要接近真实战斗)
- KTD3. **画面用逻辑尺寸 1600×900，按全屏的实际像素渲染，本机即 2560×1440。** 沿用草图和旧版的视野。它比普通笔记本常见的 1920×1080 更吃力。(session-settled: user-approved — chosen over 按 1920×1080 渲染: 过关结论更稳)
- KTD4. **画面用 PixiJS 的粒子容器，素材在启动时用画布画到一张大图上。** 造型和颜色取自草图方案 2，小怪 16 个朝向，受击闪白用单独的白色帧。同一容器的粒子必须共用一张图，每帧只更新位置和贴图区域等会变的属性。粒子容器在 8.22.0 仍标为实验性接口。
- KTD5. **压力场景是 `devtools` 里的独立页面和独立构建。** 朋友版只从 `index.html` 打包，正式模块按现有依赖检查不得引用 `devtools`，所以压力场景进不了朋友版（R12）。场景专用的数量和路线放 `data/devtools_stress.json`，只有 `devtools` 读它。
- KTD6. **同屏数量固定。** 普通怪 2000，精英 3，敌方子弹约 150，主角射弹约 100，经验块最多 400（超过时合并），纸屑最多 600，伤害数字最多 60，危险区 3。每秒击杀目标约 100 只。(session-settled: user-approved — chosen over 较少的数量: 样品负载应偏高)
- KTD7. **一条命令自动完成两块显卡的测试。** 命令打开本机已装的 Chrome 全屏运行，分别带 `--force_low_power_gpu` 和 `--force_high_performance_gpu` 启动。2026-12-06 实测：前者报告 Intel Iris Xe，后者报告 RTX 3070 Ti，不需要改系统设置或重启。页面读出实际显卡名，与要测的不一致时结果标为无效（R9）。(session-settled: user-approved — chosen over 手动打开页面测量: 黄鱼不用点任何东西)
- KTD8. **测量时主角走固定路线，方向键不生效；不测量时可以自由走。** 固定种子加固定步长，相同步数的状态相同（R4、R5）。(session-settled: user-approved — chosen over 测量时手动操作: 结果可以互相比较)
- KTD9. **帧数、显卡和画布尺寸由页面里的纯函数判定。** 电源状态只有命令能读到，命令把它写进结果，没插电时把结果标为无效。达标线见 Success Criteria，数值放在 `data/devtools_stress.json`。

### High-Level Technical Design

```mermaid
flowchart TB
  Cmd[测试命令 tools/stress.mjs] -->|带显卡启动参数打开全屏| Page[压力页面 src/devtools/stress]
  Data[data/combat_horde.json 与 data/devtools_stress.json] --> Page
  Page -->|每个固定步| Game[怪潮规则 src/game]
  Game --> Core[实体池 网格 事件缓冲 src/core]
  Page -->|读状态和事件| Render[怪潮画面 src/render]
  Page --> Judge[帧间隔与耗时判定]
  Judge -->|结果| Cmd
  Cmd --> Evidence[production/qa/evidence/horde-stress]
```

一帧的顺序：按经过时间运行 0 到多个固定步，画面读状态和本帧事件并更新粒子，提交绘制，记录本帧间隔和各部分耗时。

绘制层次从下到上：纸底、经验块、小怪、纸屑、危险区、子弹、精英、主角、伤害数字。

### Assumptions

- 这台电脑的 Chrome 全屏时画布能达到 2560×1440；命令把实际画布尺寸写进结果，达不到时结果标为无效。
- 命令能读到电源状态，用来确认插电（R8）；读不到或用电池时结果标为无效。

### Risks

- 240Hz 屏幕上把画面封顶到 60 次时，封顶方式本身可能让帧间隔忽快忽慢，造成假的慢帧。实现时先用空场景确认间隔稳定在约 16.7 毫秒，再跑负载。
- 两块显卡共用同一块屏幕，集成显卡渲染的画面可能要经过独立显卡输出。结果以实测帧间隔为准；如果出现与负载无关的固定卡顿，按 R10 和 R11 带数据问黄鱼。
- 自动打开浏览器会带上自动化参数。若数字异常，用同样的启动参数手动打开页面对照一次。

---

## Implementation Units

### U1. 战斗底层：实体池、空间网格、事件缓冲

- **Goal:** 提供容量固定、运行中不分配内存的实体存放、邻近查询和事件传递（KTD1）。
- **Requirements:** R1, R3, R5.
- **Dependencies:** 无。
- **Files:** `src/core/pool.ts`, `src/core/grid.ts`, `src/core/events.ts`, `src/core/index.ts`, `tests/unit/core/pool.test.ts`, `tests/unit/core/grid.test.ts`, `tests/unit/core/events.test.ts`
- **Approach:** 实体属性用并列的数值数组存放，空位复用。网格每步按当前位置重建，查询返回圆形范围内的实体编号并写进调用方给的缓冲。事件缓冲每帧由读取方清空。
- **Patterns to follow:** `src/core/rng.ts` 的文档注释和用法示例；`.claude/rules/engine-code.md`；`tsconfig.core.json` 禁用浏览器类型。
- **Test scenarios:**
  - 池满时申请返回“没有空位”；释放后同一空位能再次申请，遍历只访问存活实体。
  - 固定种子生成的 2000 个点上，网格圆形查询的结果与逐个比较的结果一致，含落在格子边界和场地边缘的点。
  - 查询半径大于一个格子时仍返回全部范围内实体。
  - 事件缓冲写入超过容量时丢弃多出的事件并计数，清空后计数归零。
- **Verification:** 单元测试通过，类型检查确认 `core` 没有引用其他模块。

### U2. 怪潮战斗规则

- **Goal:** 不开画面就能运行的缩小版战斗（R1 到 R5，KTD2、KTD6）。
- **Requirements:** R1, R2, R3, R4, R5; AE2.
- **Dependencies:** U1.
- **Files:** `src/game/enemies/`, `src/game/combat/`, `src/game/loot/`, `src/game/world/horde.ts`, `src/game/index.ts`, `src/content/index.ts`, `data/combat_horde.json`, `tests/unit/game/horde.test.ts`
- **Approach:** 小怪分四种轮廓，朝主角移动并互相挤开；另有少量精英。范围攻击和主角射弹打死小怪并产生命中、死亡事件；精英和暴击产生伤害数字事件。敌方子弹和危险区只作为在场内容，不扣血。经验块超过上限时就近合并，面值相加。补充的怪出现在离主角较远处。数值从 `data/combat_horde.json` 经 `content` 校验后作为参数传入。
- **Patterns to follow:** `src/game/world/state.ts` 的纯函数写法；`.claude/rules/gameplay-code.md`。
- **Test scenarios:**
  - Covers AE2. 连续运行 600 步且持续有击杀时，每一步结束后普通怪都是 2000 只。
  - 相同种子和相同输入运行 600 步两次，两份状态一致。
  - 主角站在怪群中 600 步后仍然存在且可以移动。
  - 经验块超过上限后数量不超过上限，场上经验总面值与已掉落总值相等。
  - 敌方子弹、射弹和危险区数量保持在数据表给定的值附近，且不超过上限。
  - 只有暴击和打到精英时产生伤害数字事件。
  - 两只完全重合的小怪在若干步后分开。
  - 数据表缺字段时，错误信息指出是哪张表的哪一项。
- **Verification:** 单元测试在 Node 里通过；依赖检查确认 `game` 只引用 `core` 和 `content` 的类型。

### U3. 怪潮画面

- **Goal:** 按草图方案 2 画出 U2 的全部内容（KTD3、KTD4）。
- **Requirements:** R1, R2; AE2.
- **Dependencies:** U2.
- **Files:** `src/render/horde/`, `src/render/index.ts`
- **Approach:**
  1. 启动时把纸片造型画到一张大图：小怪 4 种乘 16 朝向及其白色受击帧、精英、主角、子弹、经验块、纸屑、数字。
  2. 按设计图的层次建粒子容器，每帧只读状态和事件并更新。
  3. 纸屑和伤害数字是画面自己的固定容量效果，密集的数字合并。
  4. 画布按全屏实际像素渲染，并对外提供实际显卡名和画布尺寸。
  5. 现有标题画面和朋友版行为不变。
- **Patterns to follow:** `art/horde-readability-sketch.html` 的造型、颜色和缩放（方案 2）；`docs/engine-reference/web/pixijs.md`；PixiJS 接口以 `node_modules/pixi.js` 的 8.22.0 类型声明为准。
- **Test scenarios:** Test expectation: none -- 画面外观由 U4 的浏览器检查和 U6 的截图验证。
- **Verification:** 截图上能认出主角、敌方子弹、危险区、经验块和四种轮廓；现有 4 个浏览器测试仍通过。

### U4. 压力页面、耗时面板和判定

- **Goal:** 一个独立构建的页面，运行固定场景，显示帧数和耗时，给出结果（KTD5、KTD8、KTD9）。
- **Requirements:** R4, R5, R6, R7, R8, R9, R12; AE1, AE3.
- **Dependencies:** U2, U3.
- **Files:** `stress.html`, `src/devtools/index.ts`, `src/devtools/stress/`, `data/devtools_stress.json`, `vite.config.ts`, `package.json`, `tools/package.mjs`, `tests/unit/devtools/judge.test.ts`, `tests/unit/tools/package.test.ts`, `tests/integration/stress.spec.ts`
- **Approach:**
  1. 增加压力页面的单文件构建，输出目录与朋友版分开并忽略提交。
  2. 页面组装 U2、U3，面板显示帧数、帧间隔和各部分耗时（移动与挤开、攻击与子弹、掉落、画面更新、提交绘制），面板自身低频刷新。
  3. 测量模式：热身、统计、生成结果；结果含 Success Criteria 各项、各部分耗时、显卡名、画布尺寸、是否通过及无效原因。
  4. 页面接入现有的 `window.game` 检查接口。
  5. 浏览器测试和出包前检查包含压力页面的构建。
- **Patterns to follow:** `src/app/game-app.ts` 的固定步长循环和手动模式；`tests/integration/boot.spec.ts`。
- **Test scenarios:**
  - 全部间隔 16.7 毫秒时判定通过。
  - 慢帧占比超过 1%、明显卡顿 4 次、单次间隔 60 毫秒、平均低于 59，各自单独出现时判定不通过并指出是哪一项。
  - 热身期内的长间隔不影响判定。
  - Covers AE1. 要测集成显卡而显卡名是 NVIDIA 时结果无效；反之亦然。
  - 画布尺寸不是预期值时结果无效。
  - 浏览器测试：压力页面启动无报错，手动步进后普通怪为 2000 只；方向键在非测量模式下移动主角。
  - Covers AE3. 朋友版构建里不含压力页面的标记字符串，带 `?scene=stress` 打开仍是标题画面。
  - 任一构建或检查失败时出包命令不生成朋友版。
- **Verification:** `npm run test:e2e` 和 `npm run package` 通过；生成的朋友版进不到压力场景。

### U5. 一条命令跑两块显卡

- **Goal:** 黄鱼不点任何东西就能得到两块显卡的结果和截图（KTD7）。
- **Requirements:** R7, R8, R9, R10, R13; AE1, AE2.
- **Dependencies:** U4.
- **Files:** `tools/stress.mjs`, `package.json`, `tests/unit/tools/stress.test.ts`, `README.md`, `docs/architecture/architecture.md`, `CLAUDE.md`
- **Approach:** `npm run stress` 先构建压力页面，再依次用两组启动参数打开已装的 Chrome 全屏运行。统计结束后立即截图，把结果和截图按时间与显卡名存到 `production/qa/evidence/horde-stress/`。最后用中文打印每块显卡是否达标、关键数字和不算数的原因。不修改任何系统设置。文档补上命令、`devtools` 页面和架构里的新目录。
- **Patterns to follow:** `tools/package.mjs` 的步骤编排、可注入的执行函数和中文失败提示。
- **Test scenarios:**
  - 任一显卡结果不达标或无效时命令以失败结束，另一块仍会测完。
  - 用电池供电时两份结果都标为无效。
  - 构建失败时不启动浏览器。
- **Verification:** 在本机从 PowerShell 直接运行命令，得到两份结果和两张截图，显卡名分别为 Intel 和 NVIDIA。

### U6. 实测、优化和留档

- **Goal:** 两块显卡都达到 Success Criteria，证据留在项目里。
- **Requirements:** R8, R10, R11, R13; AE1, AE2.
- **Dependencies:** U5.
- **Files:** `production/qa/evidence/horde-stress/`, 以及实测指出瓶颈的 U1 到 U4 文件
- **Approach:** 插电运行命令。不达标时按各部分耗时找瓶颈，在现有方案内优化，每次优化前后记录数字。不减数量、不降画质和分辨率；办法用尽仍不达标按 R11 问黄鱼。
- **Execution note:** 结论只来自本机实测；记录里写明显卡名、画布尺寸和电源状态。
- **Test scenarios:** Test expectation: none -- 本单元的证据就是实测结果和截图。
- **Verification:** 证据目录里有两份通过且有效的结果和对应截图，截图上 2000 只怪与各类内容同时在场。

---

## Verification Contract

| 检查 | 适用 | 通过标准 |
|---|---|---|
| `npm run typecheck` | 全部单元 | 无类型错误 |
| `npm run test:unit` | U1, U2, U4, U5 | 全部通过，含模块依赖检查 |
| `npm run test:e2e` | U3, U4 | 现有浏览器测试和压力页面测试通过 |
| `npm run package` | U4 | 生成朋友版，且进不到压力场景 |
| `npm run stress` | U5, U6 | 两块显卡的结果都有效且通过 |
| 看截图 | U3, U6 | 主角、敌方子弹、危险区、经验块、四种轮廓可辨认 |
| GitHub 自动检查 | 合并前 | 通过 |

---

## Definition of Done

- R1 到 R13 各有对应实现或证据，AE1 到 AE3 通过。
- `production/qa/evidence/horde-stress/` 里有集成显卡和独立显卡各一份通过的结果与截图。若按 R11 停下问黄鱼，则本阶段未完成。
- 朋友版行为与合并前一致。
- README、架构文档和项目说明里的命令与目录与代码一致。
- 试过又放弃的实现代码已从改动中删除。
- 改动经代码审查、自动检查通过后合并。

---

## Appendix

### Sources / Research

- `docs/plans/2026-12-05-2155-refactor-web-architecture-plan.md`：R1、R3、R5、R6 和 AE1 是本阶段的来源。
- `docs/plans/2026-12-05-2227-feat-horde-art-direction-plan.md`：海量场面的画法。
- `docs/architecture/architecture.md`：模块划分；测试面板属于不进朋友版的 `devtools`。
- `tools/boundaries.mjs`：模块依赖检查；只有 `render` 能引用 PixiJS。
- `art/horde-readability-sketch.html`：`?s=2` 是选定画法的 2000 只静态草图。
- `demo/src/sim/weapons.mjs`：旧版 `forEachTargetInRange` 遍历全部敌人，新版不能照搬。
- `demo/src/render/renderer.mjs`：旧版视野 1600×900。
- `node_modules/pixi.js/lib/scene/particle-container/shared/ParticleContainer.d.ts`：粒子容器的接口、动态属性和实验性说明。
- 2026-12-06 本机探测：已装 Chrome 带 `--force_low_power_gpu` 时 WebGL 报告 Intel Iris Xe，默认和带 `--force_high_performance_gpu` 时报告 RTX 3070 Ti；当时插电。
