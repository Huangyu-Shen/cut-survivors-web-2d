---
title: Cut Survivor Horde Art Direction - Plan
type: feat
date: 2026-12-05
topic: horde-art-direction
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-brainstorm
execution: code
---

# Cut Survivor Horde Art Direction - Plan

## Goal Capsule

- **Objective:** 同屏 2000 只怪时，玩家一眼能找到自己、危险和收获，画面仍然是剪纸的世界。
- **Means:** 在方案 B“裁纸台”上分层：普通怪退成背景压力，需要立刻反应的东西保持鲜艳和厚阴影。
- **Product authority:** 黄鱼。本计划只定战斗画面。
- **Open blockers:** 无。

---

## Product Contract

### Summary

沿用方案 B 的米黄纸底、手剪边和纸片阴影。
普通怪缩小、压淡、阴影变薄，主角、威胁、精英和 BOSS 保持原有分量。
受击、死亡、伤害数字和经验块都按海量场面收敛。

### Problem Frame

方案 B 的样张按约一百只怪设计，每片纸都有鲜艳颜色和双层阴影。
2000 只按原尺寸原画法铺开，整屏几乎全红，主角、危险区和经验块都会看丢。

朋友试玩时已经反映过：分不清范围打击是谁的，看不出伤害和成长，不知道哪张卡是主力，一地东西看不出是什么。

### Key Decisions

- **美术方向是方案 B“裁纸台”。** (session-settled: user-directed — chosen over A 白场、C 套色版画: 黄鱼已选定)
- **怪潮画法采用草图方案 2。** (session-settled: user-directed — chosen over 原样照搬、更小的平贴纸屑: 看得清，纸感还在) Governs R1, R2, R3.
- **靠缩小普通怪装下 2000 只，视野不变。** Governs R1, R5.
- **鲜艳和厚阴影是注意力资源，只给需要玩家反应或寻找的东西。** Governs R2, R3.
- **纸片外观预先做成图。** 取代旧美术圣经“全部实时代码绘制、不用位图”的规定。(session-settled: user-approved — chosen over 每帧实时绘制: 撑不起海量场面) Governs R11, R12.

### Requirements

**层次与辨识**

- R1. 普通怪缩到方案 B 样张的约六成，使用压淡的红、酒红和橙，保留手剪边、折痕和一层薄阴影，不画内部小记号。
- R2. 主角、敌方子弹、危险预警、精英和 BOSS 保持鲜艳颜色和厚阴影；主角带纸白衬底，敌方子弹带纸白描边。
- R3. 经验、金币和道具比任何敌方威胁小，颜色与怪群明显分开。
- R4. 敌种在缩小和压淡后仍能靠轮廓区分。
- R5. 普通怪的碰撞范围与画面大小一致。

**海量场面的反馈**

- R6. 普通怪受击只闪一下，死亡只碎出少量同形纸屑，同屏纸屑有上限。
- R7. 伤害数字只显示暴击和对精英、BOSS 的伤害，密集时合并。
- R8. 玩家能打开一个按卡片统计伤害的面板。
- R9. 地上经验块过多时合并成数量更少、面值更高的大块。
- R10. 敌方预警和危险区始终画在普通怪之上。

**素材**

- R11. 纸纹、手剪边和阴影预先做成图，战斗中不逐帧重画。
- R12. 普通怪只使用固定数量的朝向。

**保持不变**

- R13. BOSS 三层纸片、剪卡碎片的胶带贴法和剪卡演出沿用现有做法。

### Acceptance Examples

- AE1. **Covers R1, R2, R3.** 在 2000 只怪的战斗截图上，第一次看的人能立刻指出主角、敌方子弹、危险区和经验块。
- AE2. **Covers R4.** 把同一张截图转成灰度，冲锋、重型和射手三种怪仍能分开。
- AE3. **Covers R7.** 2000 只怪同时受到范围伤害且没有暴击时，屏幕上只出现精英和 BOSS 的伤害数字。

<!-- ce-section: work-relationships -->
### How This Work Fits Together

本计划只覆盖战斗画面在海量场面下的规则。下面的划分是当前理解，之后可以调整。

- 网页版架构（`docs/plans/2026-12-05-2155-refactor-web-architecture-plan.md`）。Shares R11 与其素材合图、预览页要求；它的压力测试样品应按本计划的画法验证帧率。
- 按上千只怪重新调整数值和手感。Depends on R1 和 R5。
- 菜单、图鉴、结算、三层场景和新怪物外形。Can proceed independently of 本计划，仍以方案 B 为基础。

### Scope Boundaries

- 不更换美术方向。
- 不设计菜单、图鉴、结算和三层场景。
- 不新增怪物外形。
- 不在本计划里重做平衡数值。

### Dependencies / Assumptions

- 草图只用于判断看感，帧率没有实测。
- 草图中的具体颜色和缩放比例是起点，实机试看后可以微调。

### Outstanding Questions

**Deferred to Planning**

- 同屏纸屑上限和伤害数字合并的具体数值。
- 经验块从多少开始合并。
- 普通怪使用几个朝向。
- 伤害统计面板放在暂停界面还是战斗画面边缘。

### Sources / Research

- `art/art-direction.html`：方案 B 样张。
- `art/horde-readability-sketch.html`：2000 只怪三种画法草图，`?s=2` 是选定方案。
- `old-design/art/art-bible.md`：方案 B 的颜色、形状和阴影层级；与本计划冲突处以本计划为准。
- `demo/docs/demo反馈.md`：试玩中的可读性反馈。
