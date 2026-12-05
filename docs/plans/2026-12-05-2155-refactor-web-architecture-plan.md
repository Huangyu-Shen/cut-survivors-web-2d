---
title: Cut Survivor Web Architecture - Plan
type: refactor
date: 2026-12-05
topic: web-architecture
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-brainstorm
execution: code
---

# Cut Survivor Web Architecture - Plan

## Goal Capsule

- **Objective:** 网页版 Cut Survivor 在同屏上千只怪时依然流畅，美术好管理，玩法能快速改、快速验证，性能问题能定位。
- **Means:** 按方案甲重建网页版底座：TypeScript、Vite、PixiJS，加自写的战斗核心。
- **Product authority:** 黄鱼。本计划只覆盖底座架构和现有玩法的迁移。
- **Open blockers:** 无。

---

## Product Contract

### Summary

用 TypeScript、Vite、PixiJS 和自写的海量实体战斗核心重建网页版。
菜单与界面继续用网页技术，美术、数值和卡牌从代码里分离。
现有试玩版原样保留作对照。

### Problem Frame

网页版是要长期打磨的完整游戏，之后依次做 Unity 2D（Steam）、3D、VR。

现在的试玩版按每层 80 到 150 只普通怪设计，朋友试玩时反映出怪量不够。
它用 Canvas 2D 逐个实时绘制画面，范围攻击每次遍历全部敌人，撑上千只怪的余量没有依据。

造型和颜色分散在渲染代码与数值文件里。
打包靠自写的正则脚本拼接模块。
卡牌编译脚本仍指向搬动前的目录，相关自动测试因此失败。

### Key Decisions

- **网页版是完整独立的游戏。** `old-design/decisions-2026-11-26.md` 中“不做网页版”的说法不再适用。(session-settled: user-directed — chosen over 网页版只做玩法验证: 路线是先做网页版，再做 Unity 2D、3D、VR)
- **同屏上千只怪。** (session-settled: user-directed — chosen over 一百多只或几百只: 要海量割草规模) Governs R1, R2, R5.
- **只保证电脑端。** (session-settled: user-directed — chosen over 电脑和手机都保证: 与之后的 Steam 版一致) Governs R1.
- **纯单机。** (session-settled: user-directed — chosen over 数据回收、排行榜云存档、联机: 不引入服务器) Governs R17.
- **方案甲：PixiJS 加自写战斗核心，菜单界面用网页技术。** (session-settled: user-directed — chosen over 整套游戏框架 Phaser、后台线程加底层语言的极限性能路线: 兼顾美术管理、迭代和性能优化) Governs R2, R3, R4.
- **暂不引入现成的实体组件库。** 自写部分更容易读懂和修改。(session-settled: user-approved — chosen over 引入现成库: 在方案甲说明中一并提出并被接受) Governs R3.
- **先过压力测试，再大规模迁移。** 帧数不达标时回头调整架构，代价最小。Governs R5.
- **保留纸片剪裁风格，细节适度简化。** 实时绘制的毛边和叠影改为预先生成的图。Governs R9.

```mermaid
flowchart LR
  Data[数值与卡牌表] --> Core[战斗核心与规则]
  Art[美术素材] --> Atlas[自动合图]
  Atlas --> Render[PixiJS 画面]
  Core --> Render
  Core <--> UI[网页界面]
  Core --> Check[自动测试与模拟跑局]
```

### Requirements

**性能**

- R1. 带集成显卡的普通笔记本上，同屏 2000 只怪时保持 60 帧，子弹、经验球和特效按同局实际数量一起计入。
- R2. 怪、子弹、掉落物和伤害数字的数量增长时，不产生周期性卡顿。
- R3. 战斗核心由项目自己实现，范围与碰撞查询的耗时不随敌人总数两两相乘。
- R4. 画面只读取战斗状态，战斗核心可以脱离画面单独运行。
- R5. 大规模迁移前，先用一个包含 2000 只怪的可运行样品证明 R1 能达到。
- R6. 项目提供固定的压力测试场景和分项耗时显示，两次改动的结果可以直接比较。

**美术管理**

- R7. 造型、颜色和特效定义集中存放，与战斗规则分开。
- R8. 素材在构建时自动合并成大图，新增素材不需要手工拼图。
- R9. 现有纸片剪裁造型能生成素材使用，之后任一素材可以单独换成手绘图而不改规则代码。
- R10. 有一个预览页，能看到所有角色、敌人、BOSS、卡牌和特效。

**迭代**

- R11. 数值、卡牌、敌人和波次是独立的数据表，格式能被之后的 Unity 版直接读取。
- R12. 修改数值后，开发中的游戏无需重新开局即可看到效果。
- R13. 只组合现有效果的新卡，只改数据就能加入。
- R14. 电脑能自动批量模拟跑局，并输出用于判断平衡的统计。
- R15. 类型检查和自动测试在改动合并前自动运行，数据表的错误会指出是哪张表的哪一项。

**迁移与交付**

- R16. 迁移后的版本保持现有试玩版的玩法规则，规则差异逐条记录。
- R17. 游戏不依赖任何服务器，存档保存在玩家自己的电脑上。
- R18. 日常以网址分享，同时能打出一个可在电脑浏览器离线打开的单个网页文件。
- R19. 现有试玩版保持可打开，不在原地改写。

### Acceptance Examples

- AE1. **Covers R1, R6.** 在目标笔记本上运行压力测试场景，2000 只怪持续移动并受到范围攻击，帧率保持 60，耗时面板显示各部分占用。
- AE2. **Covers R9.** 把一种敌人的素材换成一张手绘图后，游戏和预览页都显示新图，没有改动任何规则代码。
- AE3. **Covers R13, R15.** 在数据表里新增一张组合现有效果的卡，游戏中能抽到并生效；故意写错一个字段时，检查会指出这张卡和这个字段。
- AE4. **Covers R18.** 断网的电脑上双击单个网页文件，能开始并打完一局。

### Success Criteria

- 之后做 Unity 版时，R11 的数据表和 R9 的素材可以直接搬过去，规则能对照 R15 的测试逐条核对。

<!-- ce-section: work-relationships -->
### How This Work Fits Together

本计划只覆盖底座架构和现有玩法迁移。下面的划分是当前理解，之后可以调整。

- 按上千只怪重新平衡经验、掉落、伤害数字和 BOSS 强度。Depends on 本计划。
- 修试玩反馈：成长失控、商店不涨价、剪卡无感、敌我和传送门看不清。Depends on 本计划的迁移完成；其中纯数值部分 Can proceed independently of 本计划。
- 六流派内容基线（`docs/brainstorms/not-old-not-new/`）。Depends on R11 和 R13。
- Unity 2D 版。Depends on 网页版的玩法和数值定型。

### Scope Boundaries

- 不做手机端适配和触屏操作。
- 不做联网、账号、排行榜和联机。
- 不在本项目里写 Unity 代码；战斗核心的代码不要求能搬到 Unity。
- 本计划不新增玩法内容，也不重做平衡。
- 后台线程和底层语言加速暂不做，只在压力测试证明方案甲不够时重新讨论。

### Dependencies / Assumptions

- “上千只怪”按同屏 2000 只设定验收目标。
- 2000 只怪下的帧率尚未实测，由 R5 的样品验证。
- 目标笔记本的具体型号尚未指定。

### Outstanding Questions

**Deferred to Planning**

- 用哪台机器代表“带集成显卡的普通笔记本”。
- 压力测试场景里子弹、经验球、伤害数字的具体数量。
- 复杂界面（图鉴、天赋树）是否引入界面框架。
- 现有自动测试哪些原样迁移，哪些按新结构重写。

### Sources / Research

- `demo/src/render/renderer.mjs`：现有 Canvas 2D 画面。
- `demo/src/sim/weapons.mjs`：`forEachTargetInRange` 遍历全部敌人。
- `demo/data/layers.json`：普通怪上限 80 到 100，狂暴上限 120 到 150。
- `demo/scripts/build.mjs`：现有单文件打包脚本。
- `demo/scripts/compile-cards.mjs`：仍读取 `design/card-pool/`，该目录现位于 `old-design/card-pool/`。
- `demo/docs/demo反馈.md`：朋友试玩反馈。
- PixiJS ParticleContainer 官方说明（https://pixijs.com/8.x/guides/components/scene-objects/particle-container）：接口标为实验性，粒子不支持子节点和滤镜。
