---
title: Hero Top Layer, Damage Float Panel and Performance Monitor - Requirements
type: feat
date: 2026-12-10
topic: hero-top-layer-damage-panel-perf-monitor
artifact_type: requirements
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-brainstorm
source_skill: ce-brainstorm
execution: code
status: draft
---

# 主角置顶、伤害悬浮窗与性能监测 - Requirements

## Goal Capsule

- **Objective:** 战斗中玩家始终看得见自己，不暂停就知道哪张卡在输出；朋友说卡的时候，能把可核对的数据交给黄鱼。
- **Product Authority:** 黄鱼的原话和对追问的回答。
- **Open Blockers:** 无。

## Product Contract

### Summary

主角成为战场画面的最上层。伤害统计从单独页面变成战斗中屏幕左侧的半透明悬浮窗，三种样式可切换。游戏里加一个可开关的性能监测，带整局记录。

### Problem Frame

上一批只把自己的特效压到了主角下面，首领和精英的冲击与碎裂、升级光圈、伤害数字仍然盖住主角。看伤害要打开整页，战斗被打断。朋友说"卡"时，战报里没有任何性能信息。

### Key Decisions

- **主角置顶没有例外。** 推翻上一批"首领和精英碎裂、升级光圈留在主角之上"的决定。`session-settled: user-directed`
- **实时只显示帧数。** 浏览器读不到整机处理器和显卡占用。`session-settled: user-directed`
- **复制只在结算页。** 游玩中不放复制按钮。`session-settled: user-directed`
- **悬浮窗默认用最省的样式。** 三种都做，默认图标条。`session-settled: user-directed`
- **悬浮窗不接收鼠标。** 游戏支持按住左键朝光标走，能点的窗口会让左半边走位失灵。
- **游戏帧数不锁。** 60 帧上限只在压测页，游戏跟随屏幕刷新率，本批不改。
- **验收只看开发机。** `session-settled: user-directed`

### Requirements

**主角置顶**

- R1. 战场里任何东西都画在主角下面：双方特效、敌方预警和弹丸、首领和精英本体及其冲击与碎裂、升级光圈、伤害数字。
- R2. 敌方预警和敌方冲击仍画在玩家特效之上。
- R3. 主角受伤数字和"闪避"出现在主角上方，不被主角和血条挡住。

**伤害悬浮窗**

- R4. 战斗中屏幕左侧显示本局伤害统计，三种样式：
  - 图标条（默认）：图标加百分比，最多 6 行。
  - 紧凑榜：前 5 名，带名称和占比条。
  - 完整表：全部来源，带数值、总计和过量伤害，一屏显示完。
- R5. 按 Tab 依次切换：图标条、紧凑榜、完整表、隐藏；设置页可做同样选择。选择会记住。
- R6. 悬浮窗底板透明度可调，默认 50%；文字和图标保持清晰。
- R7. 悬浮窗不拦截鼠标，不与时钟、商人倒计时、状态图标、血条和卡槽重叠，也不挡住指向左侧的商人和传送门箭头。
- R8. 暂停页去掉"伤害构成"按钮；结算页"查看伤害"保留现有整页。

**性能监测**

- R9. 设置页提供总开关，默认关；打开后左上角只显示当前帧数，不挡时钟。
- R10. 打开期间记录整局，只算实际在打的时间，暂停、选卡、商店和切走窗口不计。关着时不记录。
- R11. 开启过监测的局，结算页"复制战报"附带性能段落：
  - 总体：记录时长、平均帧数、最差时段帧数、明显卡顿次数、最长一次停顿。
  - 逐分钟：平均帧数、最低帧数、怪物数量、层数、是否在打首领。
  - 环境：游戏版本、画面分辨率、显卡名称、估计的屏幕刷新率。
- R12. 中途打开的，战报写明从何时开始记录。

**不退步**

- R13. 同一种子、同样操作下，对局结果与改动前一致。
- R14. 悬浮窗和监测都开着、2000 只怪时，开发机两张显卡仍通过现有流畅度门槛；这一项要在真实游戏画面里量，现有压测页不含界面层。

### Key Flows

- F1. **边打边看。** 开局左侧是图标条，按 Tab 换到完整表核对，再按到隐藏；下一局沿用。Covers R4, R5.
- F2. **朋友反馈卡顿。** 暂停进设置打开监测，打完这一局，结算页复制战报发给黄鱼。Covers R9–R12.

### Acceptance Examples

- AE1. **Covers R1, R2.** 首领落点冲击正打在主角身上，主角完整可见；受击仍有屏幕红边、震屏和受伤数字。
- AE2. **Covers R1.** 精英死在主角脚下且同时升级，碎纸和光圈都在主角下面。
- AE3. **Covers R7.** 按住左键且光标停在悬浮窗上，主角照常向左走。
- AE4. **Covers R4.** 攻击卡和辅助卡满格、另有已剪卡和炸弹时，完整表每一行都可见。
- AE5. **Covers R10.** 暂停 5 分钟再继续，平均帧数和最长停顿不受影响。

### Success Criteria

首领战满屏混战时主角从不消失；不暂停能说出输出最高的卡；拿到朋友的战报能看出哪一分钟卡、当时有多少怪。

### Scope Boundaries

- 不改玩法数值和出怪。
- 不显示处理器、显卡占用率。
- 悬浮窗不做拖动、缩放和换边。
- 性能数据不自动上传。
- 不做帧数上限设置。
- 屏幕边缘红边和界面元素不算"主角之上的层"，保持原样。

### Dependencies / Assumptions

- 游戏卡死或直接关页面时，当局性能记录丢失，本批不做中途保存。
- 帧数上限就是屏幕刷新率；刷新率只能估算。
- 版本号升到 0.1.3：属于小改动批次，没有新的游戏内容。

### Outstanding Questions

**Deferred to Planning**

- "最差时段"和"明显卡顿"的口径，优先沿用现有压测门槛。
- 悬浮窗的尺寸和位置，实现后用截图确认。
- 设置页现有 6 行已接近占满画面，新增开关和透明度需要重排。
- 排名接近时行序不要来回跳。

### Sources / Research

- `src/render/fx/layers.ts`：`bursts` 和 `numbers` 两层在主角所在的 `actors` 层之上。
- `src/render/stage.ts`：主角是 `ACTOR_ORDER` 最后一项。
- `src/app/game-app.ts`：Tab、暂停页、结算页三处打开伤害页；设置从暂停页进入。
- `docs/brainstorms/2026-12-10-heavy-build-battlefield-readability-requirements.md`：被本文推翻的层级决定。
