# Cut Survivor 网页版：项目架构与文件夹结构

日期：2026-12-05　状态：已确认（随第 0 阶段需求）
需求来源：[网页版架构需求](../plans/2026-12-05-2155-refactor-web-architecture-plan.md)、[怪潮美术需求](../plans/2026-12-05-2227-feat-horde-art-direction-plan.md)

## 1. 原则

- 按职责分模块，每个模块只有一个对外入口（`index.ts`），别的模块不能绕过它引内部文件。
- 玩法规则不依赖画面、界面、声音和浏览器，可以不开画面直接跑（测试、自动跑局、以后对照搬到 Unity）。
- 数值和卡牌在 `data/`，素材在 `assets/`，改它们不用改代码。
- 任何时候都能一条命令打出给朋友测试的单个网页文件。

## 2. 文件夹结构

```text
cut-survivors-web-2d/
├── index.html           # 游戏页面
├── stress.html          # 压力测试页面（入口在 src/devtools/）
├── src/
│   ├── main.ts          # 入口，只负责启动 app
│   ├── hook.ts          # 自动检查用的操作接口（脚手架自带）
│   ├── app/             # 组装各模块、主循环、场景切换
│   ├── core/            # 通用底层：固定步长、随机数、实体池、空间网格、事件队列
│   ├── game/            # 玩法规则（不碰画面和浏览器）
│   │   ├── world/       #   一局的状态与推进
│   │   ├── player/      #   主角与成长
│   │   ├── enemies/     #   怪、精英、刷怪
│   │   ├── combat/      #   武器、子弹、伤害结算
│   │   ├── cards/       #   卡牌与效果
│   │   ├── cut/         #   剪卡
│   │   ├── boss/        #   BOSS
│   │   ├── loot/        #   经验、掉落、商店
│   │   └── layers/      #   层与传送门
│   ├── content/         # 读取并校验 data/ 里的表
│   ├── render/          # PixiJS 画面：怪潮、特效、镜头、剪卡演出
│   ├── ui/              # 网页界面：菜单、HUD、升级、商店、结算
│   ├── audio/           # 声音
│   ├── platform/        # 键鼠输入、本机存档
│   └── devtools/        # 压力测试、耗时面板、素材预览页（不进朋友版）
├── data/                # 数值表（JSON）
├── assets/              # sprites/  audio/  fonts/
├── tools/               # 合图、卡牌表检查、打包和压力实测脚本
├── tests/
│   ├── unit/            # 按模块分子目录
│   └── integration/     # 打开打包后的网页做检查
├── release/             # 发给朋友的成品（自动生成）
├── demo/                # 旧试玩版，保持原样
├── docs/  design/  production/
└── old-design/  art/    # 旧设计与美术草图
```

子目录在真正写到对应功能时才建，不预先放空文件。

## 3. 模块依赖

| 模块 | 可以引用 |
|---|---|
| `core` | 无 |
| `game` | `core`、`content` 的数据类型 |
| `content` | `core` |
| `render`、`audio` | `core`、`content`、`game`（只读状态和事件） |
| `ui` | `core`、`content`、`game`（读状态、发指令） |
| `platform` | `core` |
| `app` | 以上全部 |
| `devtools` | 全部；正式模块不得引用它 |

画面层级与可读性（`render/fx`）：玩家自己的效果画在主角和敌方预警之下，敌方冲击、精英与 BOSS 碎裂、升级在最上层；大面积玩家特效按面积占用一份共享预算（`budget.ts`），超出后变淡、爆炸缩小、主角身边再淡一些；特效图形开局建好、反复使用。数值都在 `data/render_looks.json`。

只有 `render` 能引用 PixiJS。`core`、`content` 和 `game` 不使用浏览器接口（`tsconfig.core.json` 的类型检查保证）。

数据流向：

```text
键鼠 / 界面 ──指令──▶ game ──状态与事件──▶ render / ui / audio
data/ ──content 校验──▶ game
```

依赖规则由自动测试检查（`tools/boundaries.mjs`，随 `npm run test:unit` 运行），违反时指出是哪个文件引了不该引的模块。

## 4. 打包与发给朋友

| 命令 | 产物 | 用途 |
|---|---|---|
| `npm run dev` | 本机开发页面 | 自己边改边看 |
| `npm run build` | `dist/` | 以后放到网址上分享 |
| `npm run build:stress` | `dist-stress/stress.html` | 压力测试页面，单个文件 |
| `npm run stress` | `production/qa/evidence/horde-stress/` | 在本机两块显卡上实测压力页面，留下结果和截图 |
| `npm run package` | `release/CutSurvivor-v<版本>-<日期>-<时间>.html` | 发给朋友，电脑浏览器双击即玩 |

`npm run package` 会先跑类型检查和测试，通过后才出文件。
标题画面显示版本号、日期和时间，朋友反馈时能对上是哪一版；版本号在 `package.json` 里改。
推送到 `main` 和发起合并请求时，GitHub 上自动跑类型检查和测试。
朋友版不含压力测试和预览页。

为保证单文件离线可玩：素材和数据一律在代码里引入（打包时内嵌），不从网络或旁边的文件夹读取。

## 5. 第一局的当前约定

- `game/world/run.ts` 的 `Run` 是一局的唯一状态入口；`stepRun` 接收移动向量与调用方的固定步长，并在移动时归一化向量。`clock.elapsed` 是有效战斗时间，界面暂停与 `run.phase === 'settlement'` 都停止推进。
- `data/characters.json` 定义追锋、连射的生命、移速和初始武器；`data/layers.json` 定义三层名称与数值倍率。旧的 `config.speed` 占位配置已移除。
- 战场逻辑尺寸固定为 **1600×900**，世界无边界；镜头把主角保持在画面中心，地面纹理随主角坐标滚动。DOM HUD 和纸片弹窗独立缩放。
- 键盘 WASD/方向键优先；按住鼠标左键朝光标移动，距主角 20 逻辑像素内为死区。弹窗打开、暂停、结算或窗口失焦时清空移动。
- `?scene=play|pause|settlement|stance` 可直接进入对应场景；`?manual=1` 停止自动循环，由 `window.game.step(n)` 推进并立即绘制。

## 6. 旧试玩版怎么搬

`demo/` 不改。按模块逐个用 TypeScript 重写进 `src/game/`，玩法规则保持一致，差异逐条记录。
顺序：先 `core` 与 2000 只怪压力测试样品，达到帧率后再搬玩法。
