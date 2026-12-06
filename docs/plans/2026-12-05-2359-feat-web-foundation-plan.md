---
title: Cut Survivor Web Foundation (Stage 0) - Plan
type: feat
date: 2026-12-05
topic: web-foundation
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-brainstorm
execution: code
---

# Cut Survivor Web Foundation (Stage 0) - Plan

## Goal Capsule

- **Objective:** 黄鱼随时能拿到一个可以放心发给朋友试玩的版本，之后往里加玩法时代码不会越改越乱。
- **Means:** 在现有起始工程上立好模块边界（KTD1、KTD2）、朋友版出包（KTD3）和自动检查（KTD4）。
- **Product authority:** 黄鱼。本计划只覆盖第 0 阶段“底座”，后续阶段不在范围内。
- **Execution profile:** 一个合并请求，从功能分支提交到 `main`。
- **Stop conditions:** 需要改动产品范围、需要把游戏公开发布到网上、或需要花钱时停下问黄鱼。
- **Finishing:** 执行者负责提交、开合并请求、等自动检查通过、合并并在本机出一份朋友版。
- **Open blockers:** 无。

---

## Product Contract

**Product Contract preservation:** 需求、示例和范围未改；原“Deferred to Planning”的三个问题已由 KTD2、KTD3、KTD4 回答并移除。

### Summary

按已定的架构分好模块，把现有的标题画面和方块拆进去。
加一条出朋友版的命令，并让代码推到 GitHub 后自动检查。

### Problem Frame

现在只有一个起始工程，大部分逻辑挤在入口文件里，模块之间没有边界。

给朋友测试只能手工拿构建产物，分不清是哪一版，也不保证发出去的版本通过了检查。
改动推上仓库后没有任何自动检查。

这些规矩越晚立，要返工的代码越多。

### Key Decisions

- **按阶段路线推进，每一步都能玩；先做底座。** (session-settled: user-approved — chosen over 走 Game Studios 整套流程、逐个模块做完: 项目是已有需求和试玩版的重做) Governs R1.
- **朋友版这次只出单个网页文件。** 网址分享要先决定放在哪里、谁能打开。(session-settled: user-approved — chosen over 同时上线可访问的网址: 单个文件已能发给朋友) Governs R3.
- **不做游戏内反馈按钮。** 朋友直接发文字给黄鱼，用版本号对应版本。(session-settled: user-approved — chosen over 游戏里加反馈功能: 现在还没有玩法可反馈) Governs R4.
- **只建这次有实际内容的模块目录。** (session-settled: user-approved — chosen over 预先建全部空目录: 空目录不提供任何约束) Governs R1.

### Requirements

**模块**

- R1. 现有代码按 `docs/architecture/architecture.md` 的模块划分拆开，画面和操作与拆分前一致。
- R2. 代码违反该文档第 3 节的依赖规则时，自动测试失败并指出是哪个文件引了不该引的内容。

**朋友版**

- R3. 一条命令生成单个网页文件，在断网电脑的浏览器里双击即可玩。
- R4. 文件名和游戏标题画面显示同一个版本号和日期。
- R5. 类型检查或自动测试没有通过时，该命令不产出新文件，并说明哪一项没过。

**自动检查**

- R6. 代码推到 GitHub 或发起合并请求时，自动运行类型检查和自动测试。

### Acceptance Examples

- AE1. **Covers R2.** 在玩法模块里故意引用画面库，测试失败，信息里有这个文件名和被引用的库。
- AE2. **Covers R3, R4.** 在断网电脑上双击生成的文件，标题画面的版本号和日期与文件名一致，按回车后能用方向键移动方块。
- AE3. **Covers R5.** 故意让一个测试失败后运行出包命令，命令报出失败的测试，成品文件夹里没有新文件。

<!-- ce-section: work-relationships -->
### How This Work Fits Together

本计划只覆盖第 0 阶段。下面的划分是当前理解，之后可以调整。

- 第 1 阶段：同屏 2000 只怪的压力样品。Depends on 本计划的模块划分。
- 第 2 到 4 阶段：把旧版核心战斗、剪卡与 BOSS、其余系统逐步搬过来。Depends on 第 1 阶段达到帧率；每阶段用 R3 的命令发朋友版。
- 第 5 阶段：按上千只怪重做数值、修试玩反馈、加新内容。Depends on 旧版搬完。
- 网址分享（[网页版架构需求](2026-12-05-2155-refactor-web-architecture-plan.md) R18 的前半）。Can proceed independently of 本计划；Still to decide 放在哪里、谁能打开。

### Scope Boundaries

- 不新增任何玩法内容，画面仍是起始工程的标题和方块。
- 不做网址发布。
- 不做游戏内反馈功能。
- 不做 2000 只怪压力样品。
- 不改旧试玩版 `demo/`，不修它现有的失败测试。
- 不建 `ui/`、`devtools/` 等本阶段没有内容的目录；现有的标题文字仍由画面模块绘制。
- 考虑过但不做：出包时强制要求代码已全部提交。版本标记带时间已能区分文件；如果出现“对不上代码”的反馈再加。

### Sources / Research

- `docs/architecture/architecture.md`：模块划分、依赖规则、打包方式。黄鱼确认第 0 阶段范围时一并确认按它执行。
- `docs/plans/2026-12-05-2155-refactor-web-architecture-plan.md`：整体架构需求，R15、R18、R19 与本阶段相关。
- `src/main.ts`：输入、声音、场景、画面和主循环都在这里。
- `src/hook.ts`：自动检查操作游戏的接口；`tests/integration/boot.spec.ts` 依赖它。
- `docs/engine-reference/web/breaking-changes.md`：TypeScript 7 没有程序接口，不能用它来分析引用关系。
- `playwright.config.ts`：浏览器由 `.claude/scripts/page-shot.sh --which` 查找，`PAGE_SHOT_BROWSER` 优先。

---

## Planning Contract

### Key Technical Decisions

- KTD1. **“不使用浏览器接口”用单独的类型检查配置保证。** `tsconfig.core.json` 只包含 `core`、`game`、`content`，不加载浏览器类型，用到即报错。比按名字扫描可靠。
- KTD2. **依赖规则用项目自带的小检查器，作为单元测试运行。** 扫描 `src/` 的引用语句，对照架构文档第 3 节的表。不引入第三方依赖检查工具：规则很少，且 TypeScript 7 没有程序接口可供工具使用。规则内容：
  - 跨模块引用必须符合该表，且只能引目标模块的 `index.ts`。
  - 只有 `render` 能引用 `pixi.js`。
  - `src/hook.ts` 只允许 `app` 和 `platform` 引用。
  - `src/main.ts` 只引用 `app`。
- KTD3. **版本标记 = `package.json` 的版本号 + 本机日期 + 时间。** 例：标题显示 `v0.1.0 · 2026-12-06 09:30`，文件名 `CutSurvivor-v0.1.0-20261206-0930.html`。版本号由人改；时间让同一天的多次出包不会混淆。出包时把标记注入构建，开发时标题显示 `dev`。
- KTD4. **自动检查跑在 GitHub Actions 上，用测试工具自带的浏览器。** `playwright.config.ts` 在自动检查环境且未指定浏览器时，不再去找本机浏览器，结果不随运行机器上装了什么而变。
- KTD5. **出包命令先跑完整检查，被测过的那个文件就是发出去的文件。** 带版本标记运行类型检查和 `npm test`（其中会构建单文件并从磁盘打开测试），全部通过后才把产物复制进 `release/`。

### High-Level Technical Design

模块引用方向（箭头表示“引用”）：

```mermaid
flowchart TB
  main[main.ts] --> app
  app --> render
  app --> audio
  app --> platform
  app --> game
  app --> content
  render --> game
  render --> content
  render --> core
  audio --> core
  platform --> core
  game --> content
  game --> core
  content --> core
```

图里画的是本阶段预期出现的引用；允许范围以架构文档的表为准。

出朋友版：

```mermaid
flowchart TB
  A[生成版本标记] --> B[类型检查]
  B --> C[单元测试]
  C --> D[带标记构建单文件]
  D --> E[从磁盘打开测试]
  E --> F[复制到 release]
  B -- 失败 --> X[报出失败步骤并退出]
  C -- 失败 --> X
  D -- 失败 --> X
  E -- 失败 --> X
```

### Output Structure

```text
src/
  main.ts
  hook.ts
  app/index.ts          app/game-app.ts
  core/index.ts         core/rng.ts        core/step.ts
  content/index.ts
  game/index.ts         game/world/state.ts
  render/index.ts       render/stage.ts
  audio/index.ts        audio/sound.ts
  platform/index.ts     platform/keyboard.ts
tools/
  boundaries.mjs        package.mjs
tests/unit/
  architecture/  core/  game/  tools/
.github/workflows/ci.yml
tsconfig.core.json
release/                # 生成物，不入库
```

文件名是预期布局，实现时可以调整；模块目录以架构文档为准。

### Assumptions

- 第一个版本号定为 `0.1.0`。
- 出包命令只需要在黄鱼的 Windows 电脑上运行。

### Risks

- GitHub Actions 的官方动作版本晚于模型训练时间；写配置时先查各动作的当前发布版本。
- Linux 上用软件方式绘图的浏览器测试尚未在本项目跑过；以第一次自动检查结果为准。

---

## Implementation Units

### U1. 拆出底层、数据和玩法模块

- **Goal:** 不依赖浏览器的部分进入 `core`、`content`、`game`。
- **Requirements:** R1；KTD1。
- **Dependencies:** 无。
- **Files:** `src/core/index.ts`、`src/core/rng.ts`、`src/core/step.ts`、`src/content/index.ts`、`src/game/index.ts`、`src/game/world/state.ts`、删除 `src/game/rules.ts`、`tsconfig.core.json`、`tsconfig.json`、`package.json`、`tests/unit/core/rng.test.ts`、`tests/unit/game/world.test.ts`、删除 `tests/unit/rules.test.ts`。
- **Approach:** `content` 读取 `data/config.json` 并给出带类型的数值；`game` 从参数接收数值。`package.json` 增加 `typecheck` 脚本跑两份配置，两个构建脚本改用它。
- **Patterns to follow:** `src/game/rules.ts` 现有的纯函数写法和注释。
- **Test scenarios:**
  - 同一种子的随机数序列重复一致，且都在 0 到 1 之间。
  - 向右走 60 步，方块移动距离等于配置速度。
  - 持续推向左下角，方块停在场地边界内。
- **Verification:** 两份类型检查通过；在 `core` 里临时写一个浏览器接口调用时类型检查报错。

### U2. 拆出画面、声音、操作和组装模块

- **Goal:** 入口文件只启动 `app`，其余按职责归位。
- **Requirements:** R1。
- **Dependencies:** U1。
- **Files:** `src/main.ts`、`src/app/index.ts`、`src/app/game-app.ts`、`src/render/index.ts`、`src/render/stage.ts`、`src/audio/index.ts`、`src/audio/sound.ts`、`src/platform/index.ts`、`src/platform/keyboard.ts`、`tests/integration/boot.spec.ts`。
- **Approach:**
  1. `platform` 管按键状态和单步清除。
  2. `audio` 管首次手势启动、发声和静音；`AudioContext` 的来源由 `app` 传入。
  3. `render` 持有全部 PixiJS 用法，只读游戏状态和场景名。
  4. `app` 管场景切换、固定步长循环、手动步进和 `window.game`。
- **Execution note:** 这是行为不变的搬移；先确认现有浏览器测试通过，搬完后它们不改断言仍须通过。
- **Patterns to follow:** `src/main.ts` 现有分段。
- **Test scenarios:**
  - 打开单文件停在标题画面，没有页面错误。
  - 脚本操作回车加向右 60 步，方块移动正确，同一种子两次结果相同。
  - 游戏中按 P 进入暂停，暂停时步进不移动方块，再按 P 恢复。
- **Verification:** 现有两个浏览器测试通过；标题画面截图与拆分前一致。

### U3. 模块越界检查

- **Goal:** 引错模块时测试失败并说清楚。
- **Requirements:** R2；AE1；KTD2。
- **Dependencies:** U1、U2。
- **Files:** `tools/boundaries.mjs`、`tests/unit/architecture/boundaries.test.ts`、`docs/architecture/architecture.md`。
- **Approach:** 检查器是纯函数，输入文件路径和源码，输出违规列表；测试一边用假代码验证它，一边扫描真实的 `src/`。错误信息写出文件、被引内容和改法。架构文档第 3 节只加一句指向这个检查。
- **Test scenarios:**
  - Covers AE1. `game` 里的文件引用 `pixi.js`，报出该文件和 `pixi.js`。
  - `game` 引用 `render` 的入口，报违规。
  - `app` 引用 `render/stage` 而不是 `render` 入口，报违规。
  - `export ... from`、动态 `import()`、仅类型引用三种写法的越界都能报出。
  - 注释里出现的引用语句不报。
  - 模块内部文件互相引用不报。
  - 扫描当前 `src/` 结果为零违规。
- **Verification:** 上述用例通过；临时在真实玩法文件里加一行违规引用时 `npm run test:unit` 失败。

### U4. 版本标记和出朋友版命令

- **Goal:** 一条命令得到可发给朋友的单个文件。
- **Requirements:** R3、R4、R5；AE2、AE3；KTD3、KTD5。
- **Dependencies:** U2。
- **Files:** `tools/package.mjs`、`vite.config.ts`、`src/app/game-app.ts`、`src/render/stage.ts`、`package.json`、`.gitignore`、`tests/unit/tools/package.test.ts`、`tests/integration/boot.spec.ts`。
- **Approach:**
  1. `npm run package` 生成版本标记，经环境变量传给构建。
  2. 标题画面底部显示标记；页面根元素同时记录它，供测试读取。
  3. 按 KTD5 的顺序执行；任一步失败时以非零状态退出并说出步骤名。
  4. 成功后打印成品的完整路径。
- **Patterns to follow:** `playwright.config.ts` 里在 Windows 上查找工具的写法。
- **Test scenarios:**
  - 给定版本号和时间，标题标记和文件名按 KTD3 的格式生成，月日时分补零。
  - Covers AE3. 某一步返回失败时，复制步骤不执行，结果里有该步骤名。
  - 全部步骤成功时，复制一次，目标在 `release/`。
  - Covers AE2. 浏览器测试里页面记录的标记等于传入的标记；未传时为 `dev`。
  - Covers AE2. 从磁盘打开单文件的整个过程没有任何网络请求。
- **Verification:** 在本机运行出包命令得到一个文件；打开它的截图能看到与文件名一致的版本和日期，保存到 `production/qa/evidence/web-foundation/`。

### U5. 自动检查和说明更新

- **Goal:** 推送和合并请求自动跑检查，文档与现状一致。
- **Requirements:** R6；KTD4。
- **Dependencies:** U1、U3、U4。
- **Files:** `.github/workflows/ci.yml`、`playwright.config.ts`、`README.md`、`docs/architecture/architecture.md`、`CLAUDE.md`。
- **Approach:** 工作流在推送 `main` 和合并请求时运行：Node 24、按锁定版本安装依赖和浏览器、类型检查、`npm test`。说明里补上出包命令，去掉“待加”。
- **Execution note:** 配置类改动，以合并请求上的实际运行结果为证。
- **Test expectation:** none -- 工作流配置，由实际运行验证。
- **Verification:** 合并请求上的检查通过；说明文件里的命令都能在本机运行。

---

## Verification Contract

| 检查 | 命令 | 证明 |
|---|---|---|
| 类型检查 | `npm run typecheck` | KTD1 |
| 单元测试 | `npm run test:unit` | R2 和各模块行为 |
| 全部测试 | `npm test` | R1、R4 |
| 出朋友版 | `npm run package` | R3、R5 |
| 自动检查 | 合并请求上的 GitHub Actions | R6 |
| 人眼检查 | 打开 `release/` 里的文件并截图 | AE2 |

## Definition of Done

- U1 到 U5 的 Verification 全部满足。
- AE1、AE2、AE3 都有实际运行的证据。
- 合并请求的自动检查通过并已合并到 `main`。
- `release/` 里有一份从合并后代码打出的朋友版，但没有提交入库。
- 试验性改动和为验证临时加入的违规代码、失败测试都已删除。
