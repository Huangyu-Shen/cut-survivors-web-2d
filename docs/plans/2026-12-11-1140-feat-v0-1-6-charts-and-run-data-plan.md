---
title: v0.1.6 Charts and Run Data - Plan
type: feat
date: 2026-12-11
topic: v0-1-6-charts-and-run-data
origin: docs/brainstorms/2026-12-11-v0-1-6-charts-and-run-data-requirements.md
artifact_contract: ce-unified-plan/v1
artifact_readiness: implementation-ready
product_contract_source: legacy-requirements
execution: code
---

# v0.1.6 Charts and Run Data - Plan

## Goal Capsule

- **Objective:** 朋友打完一局能发回带时间的完整数据，打的人能看图。
- **Authority:** `origin` 决定做什么，本文决定怎么做。
- **Execution:** Claude 自己实现，一个分支，独立审查后合入、发布 0.1.6。
- **Stop conditions:** 记录改变了对局结果且修不掉。

## Planning Contract

- KTD1. **记录器只读。** 放在 `src/app`，每个固定步在 `stepRun` 之后读一次 `run`；剪卡、升级、首领、复活等事件靠前后状态对比得出。只有界面层才知道的事（给了哪些备选、买了什么、暂停、切走）由 `game-app.ts` 直接记。不改 `src/game`。
- KTD2. **采样间隔、网格大小、保留局数、图表配色放 `data/stats_view.json`。**
- KTD3. **性能监测一直记录**，设置开关只决定左上角显示。监测器多给一个"取走本段统计"的口子供记录器按时间点对齐。
- KTD4. **数据文件是纯文本**：现有中文战报 + 承伤来源 + 分节的逗号分隔表（事件、时间点、伤害来源、热力网格）。本机直接存这段文本，补存时原样下载。
- KTD5. **本机保存**用独立的存储键，进行中的局按采样间隔覆盖写；存储不可用时静默退回内存。
- KTD6. **图表用手写 SVG**，纯数据进、节点出，放 `src/ui`；数据换算放 `src/app`。配色用在纸面上通过色盲检查的 5 色加灰色"其他"；双量纲拆成上下两图，不用双纵轴。

## Implementation Units

### U1. 记录器
- **Requirements:** R1–R6
- **Files:** `src/app/recorder.ts`、`src/app/perf.ts`、`data/stats_view.json`、`src/content/stats-view.ts`、`tests/unit/app/recorder.test.ts`、`tests/unit/app/perf.test.ts`
- **Test scenarios:** 每隔固定游戏秒一个点；暂停不产生点；剪卡、首领出现与倒下、升级各记一条带时间的事件；同种子带与不带记录器结果一致（AE3）；性能关着也有帧数记录。

### U2. 数据文件、本机保存、按钮
- **Requirements:** R7–R9
- **Dependencies:** U1
- **Files:** `src/app/run-file.ts`、`src/platform/run-store.ts`、`src/platform/download.ts`、`src/app/game-app.ts`、`src/ui/screens/settlement.ts`、`tests/unit/app/run-file.test.ts`、`tests/unit/platform/run-store.test.ts`
- **Test scenarios:** 文件里伤害之和、承伤、击杀与战报一致（AE2）；只留最近 5 局；存储抛错不影响游戏；未结束的局标"未完成"（AE4）。

### U3. 图表组件与图表页
- **Requirements:** R10–R13
- **Dependencies:** U1
- **Files:** `src/ui/charts/`、`src/ui/screens/charts.ts`、`src/ui/screens/panels.ts`、`src/app/chart-view.ts`、`tests/unit/app/chart-view.test.ts`
- **Test scenarios:** 空记录、只有一个点、超过 13 个来源都能出图；饼图超出前 5 名并入"其他"。

### U4. 浏览器检查、文档、版本
- **Dependencies:** U2, U3
- **Files:** `tests/integration/charts.spec.ts`、`FRIEND-GUIDE.md`、`CHANGELOG.md`、`package.json`
- **Test scenarios:** 单文件离线打开，进图表页、下载出文件（AE6）；开局即结束时图表页不报错（AE5）。

## Verification Contract

`npm run typecheck`、`npm test`、`npm run package` 全过；实机截图每个新界面存 `production/qa/evidence/`；压测页对比记录开销。

## Definition of Done

AE1–AE6 都有测试或截图为证；0.1.6 发布。
