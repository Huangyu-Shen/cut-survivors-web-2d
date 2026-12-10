---
title: Heavy-Build Battlefield Readability and Effect Budget - Requirements
type: feat
date: 2026-12-10
topic: heavy-build-battlefield-readability
artifact_type: requirements
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-brainstorm
source_skill: ce-brainstorm
execution: code
status: confirmed
---

# Heavy-Build Battlefield Readability and Effect Budget - Requirements

## Goal Capsule

- **Objective:** 后期构筑成型、2000 只怪满屏混战时，玩家仍能一眼找到主角，分清"我的攻击"和"敌方危险"；这些特效在 Windows 集成显卡笔记本上也不拖慢帧率。
- **Means:** 只改战斗画面"怎么画"：玩家特效改回玩家配色并压到主角之下，主角加常驻轮廓，同屏玩家大面积特效设总量上限，特效图形改为复用，最后在本机 Intel 集成显卡和苹果电脑上实测。
- **Product Authority:** 本文只覆盖 **Area G：重度构筑下的战场可读性与特效预算**。*How This Work Fits Together* 中的其他候选区不属于本次范围。
- **Open Blockers:** 无。

---

## Product Contract

### Summary

玩家的爆炸只用玩家的颜色，画在主角下面；主角始终有一圈在任何底色上都看得出的轮廓；同屏玩家大面积特效超过上限后，新特效自动变淡变小，主角身边一圈额外压淡。特效图形改为复用，并在本机集成显卡上重新实测流畅度。

### Problem Frame

Area F 把配色定成"品红、暗紫只给敌方危险，彩色光谱给玩家"，但玩家火球的爆炸调用的仍是 BOSS 落点冲击那一套效果，填的是敌方危险品红，碎屑也混着敌方颜色。玩家看到品红爆炸星时，分不清是自己打的，还是 BOSS 招式要落地。

这层冲击画在主角之上。主角本体是白纸色，只有一层淡投影，没有描边，和爆炸内芯同色。M3 技能构筑压测截图里（2000 怪，火球、回旋刃、断罪剑痕、点杀全开），画面中央被几十个橙、白、品红爆炸星完全覆盖，看不到主角。README 写明的目标"怪再多也能一眼找到主角、危险和收获"，在后期强构筑下实际没有做到。

同时，攻击特效只有"最多 160 个"这一个数量上限，没有面积或透明度上的约束。每个攻击特效和每圈冲击波都是触发时新建、播完销毁，冲击波圈数没有上限。苹果 M1 上帧率仍是 60，但带技能构筑时提交绘制时间（平均 1.20 毫秒）高于不带技能构筑时（约 0.93 毫秒）。Windows Intel 集成显卡最后一次实测是 12 月 6 日，在合批改造和 Area F 技能特效之前，当前版本没有集成显卡上的证据。

### Key Decisions

- **只动画面，不动玩法。** 炸点、半径、伤害、命中都由规则决定，画面只决定怎么画，因此平衡指纹和 G1–G8 不受影响。(session-settled: user-approved — chosen over 同时调整技能数值或范围: 用户明确这一轮战斗数值和平衡一律不动) Governs R1–R8.
- **超预算时"变淡变小"，不直接丢弃。** 丢掉特效会让玩家以为技能没触发；变淡仍保留"打中了"的信息。后期满屏大爆炸的视觉冲击会因此收一些，这是有意的取舍。(session-settled: user-approved — chosen over 只改顺序和颜色、或拥挤时改成空心描边: 只改颜色和顺序时满屏爆炸本身仍会糊成一片；空心描边会改变特效风格，需要另出样图挑选) Governs R4, R5.
- **主角轮廓常驻，不只在被盖住时出现。** 规则简单、表现一致，玩家不会看到轮廓时有时无。(session-settled: user-approved — chosen over 仅在被特效覆盖时显示轮廓: 用户确认范围时接受了常驻方案) Governs R3.
- **不新增颜色。** 轮廓和所有改色只用现有色板，延续 Area F 的配色规则。Governs R1, R3.

<!-- ce-section: work-relationships -->
### How This Work Fits Together

本文只负责 Area G 这一块。下面是 v0.1.0 之后优化方向的当前理解，不是已承诺的路线图。

- **高潮瞬间停一拍**（BOSS 倒下、通关、升级、阵亡先完整播完演出再弹界面；击杀精英或 BOSS 时短暂停顿；普通怪死亡有弹开效果）
  - `Shares` 事件到特效的分发入口；本区先改其中的颜色和层级，后续节拍沿用同一入口。
  - `Can proceed independently of` 本区。
- **战场活起来**（地面纸纹、碎屑作为移动参照，怪群走动起伏）
  - `Can proceed independently of` 本区，改的是地面和怪群，不碰特效。
- **声音升级**（纸和剪刀的声音、音乐）
  - `Still to decide` 需要先做几套试听，由 Huangyu 挑方向。
- **手柄、标题主视觉、界面层每帧小开销**
  - `Still to decide` 价值偏低，暂不排期。

---

### Requirements

**归属、层级与主角轮廓**

- R1. 玩家技能产生的所有特效只用玩家或流派配色；品红、暗紫等敌方危险色只出现在敌方弹幕、敌方预警、BOSS 落点冲击和敌方身体碎裂上。范围包括火球爆炸本体及其碎屑。
- R2. 玩家技能特效全部画在主角和敌方预警之下；敌方预警与 BOSS 落点冲击保持在玩家特效之上，危险始终最先被看到。
- R3. 主角始终有一圈常驻轮廓，在纸面、白色爆炸芯、橙色爆炸和墨黑怪群上都能一眼辨认，且画在所有玩家特效之上。

**同屏特效预算与开销**

- R4. 同屏玩家大面积特效（爆炸、扩散圈、落点、满层爆裂）有一个总量预算；超出后，新特效按比例降低不透明度和尺寸，主角周围一圈内的玩家特效再额外压淡，但每次触发仍可见。预算、压淡范围和压淡程度都从数据表读取。
- R5. 电脑系统开启"减少动态"时，玩家大面积特效使用更低的预算。
- R6. 攻击特效、冲击波圈等战斗特效改为复用图形，战斗中不再为单个特效新建或销毁图形对象；现有写死在代码里的特效数量上限一并移入数据表。

**不退步与实测**

- R7. 任何对局结果不变：同一种子下改动前后的游戏时间、击杀数、金币、伤害记录一致，平衡指纹不变，`data/card_roster.json` 零改动。
- R8. 压测页面的技能构筑模式记录同屏玩家特效数量和预算触发次数；技能构筑下的 2000 怪压测在苹果 M1、本机 Intel 集成显卡和 NVIDIA 独显上都通过现有门槛。

---

### Key Flows

- F1. 后期满屏混战
  - **Trigger:** 玩家带火球、回旋刃、断罪剑痕、点杀等构筑，在上千只怪中走位，BOSS 同时出招。
  - **Steps:** 火球爆炸以橙红色出现在主角之下 → 同屏爆炸超过预算后，新爆炸自动变淡变小，主角身边更淡 → 主角轮廓始终清晰 → BOSS 落点预警以品红浮在玩家特效之上。
  - **Outcome:** 玩家始终看得见自己，分得清哪些是自己的攻击、哪些是要躲的危险。
  - **Covered by:** R1, R2, R3, R4

---

### Acceptance Examples

- AE1. **Covers R1, R2.** 前提：装备火球，在 BOSS 战中让火球爆炸与 BOSS 落点冲击同时发生。结果：截图里火球爆炸和碎屑中没有品红或暗紫，BOSS 冲击是品红；火球爆炸画在主角之下，BOSS 冲击画在火球爆炸之上。
- AE2. **Covers R3, R4.** 前提：压测页面技能构筑，2000 怪。动作：热身后每隔 5 秒截图，共 10 张。结果：每张都能在主角位置看到完整轮廓；主角周围一圈内玩家特效的平均不透明度低于预算设定值。
- AE3. **Covers R4.** 前提：同屏玩家大面积特效已达预算。动作：再触发一次火球爆炸。结果：这次爆炸仍然出现，只是更淡更小，不会被直接丢弃。
- AE4. **Covers R5.** 前提：电脑系统开启"减少动态"。结果：同一场景下同屏玩家大面积特效数量明显少于默认设置，主角轮廓不受影响。
- AE5. **Covers R6.** 前提：技能构筑压测 60 秒。结果：热身结束后，攻击特效与冲击波的图形对象新建次数为 0。
- AE6. **Covers R7.** 前提：同一种子、同一操作脚本。结果：改动前后对局记录逐项相同，`npm run balance` 的 G1–G8 全绿且平衡指纹不变。
- AE7. **Covers R8.** 前提：`npm run stress -- --skills` 在本机两块显卡上各跑一次，苹果 M1 再跑一次。结果：三次都通过；结果文件里有同屏玩家特效数量和预算触发次数。

---

### Success Criteria

- 同一压测场景改动前后各截一张图并排放：改动前找不到主角，改动后一眼能找到主角，并能分出哪些是 BOSS 预警。
- 技能构筑下的提交绘制时间不高于改动前的技能构筑基线。

---

### Scope Boundaries

- 不改任何玩法数值、命中范围、伤害、卡牌行为、掉落和出怪。
- 不新增颜色，不改流派配色表。
- 不加游戏内"特效强度"或"减少动态"开关，只跟随电脑系统设置。
- 不做击中停顿、高潮节拍、怪群动画、地面纹理、声音、手柄（见 How This Work Fits Together）。
- 不换渲染引擎，不引入外发光一类的滤镜效果；主角轮廓用描边或底片实现。
- 不改特效的造型风格（例如改成空心描边），只改颜色、层级、透明度和尺寸。

---

### Dependencies / Assumptions

- 依赖 Area F 已定的敌我配色（`data/render_looks.json` 的 enemy 与 schools 两节）。
- 火球爆炸的显示大小可以按预算缩小，但判定范围仍以规则给出的半径为准。
- 本机有 Intel 集成显卡和 NVIDIA 独显；`npm run stress` 会在两块显卡上各全屏跑一次，期间约 3 分钟不能碰电脑。苹果 M1 的复测需要换到那台电脑上进行。

---

### Outstanding Questions

**Deferred to Planning**

- 预算按"同屏特效个数"还是"近似覆盖面积"计算：面积更准，个数更省。
- 主角周围压淡区域的半径与压淡程度的初值；交付后由 Huangyu 实机试玩微调。
- 敌方身体碎裂（BOSS、精英死亡）目前也画在主角之上，是否一并下移，以截图实测为准，不改其配色。

---

### Sources / Research

- `src/render/fx/events.ts:84-88`：火球爆炸事件同时调用玩家爆炸和 BOSS 落点冲击。
- `src/render/fx/bursts.ts:61-64`：冲击用 `ENEMY.warning` 填色，碎屑混用敌方颜色，每次新建冲击波圈且没有上限。
- `src/render/fx/events.ts:77`：BOSS 落点冲击是另一个且唯一的冲击调用方，配色正确。
- `src/render/fx/layers.ts:13`、`src/render/fx/stage.ts:99-102`：层级自下而上为地面区域、怪群、玩家攻击、预警、角色、爆散、数字；爆散层在主角之上。
- `src/render/fx/figures.ts:22`、`src/render/fx/cut.ts:12-14`：主角是白纸本体，带淡投影，没有描边。
- `src/render/fx/attacks.ts:33-41`：攻击特效上限 160，每个新建图形、到期销毁。
- `src/render/stage.ts:127`：已读取系统"减少动态"，目前只关闭拖尾。
- `tools/stress.mjs:9-20, 73, 302`、`src/devtools/stress/page.ts:64, 215-221`：技能构筑压测入口、两块显卡的切换，以及结果字段。
- `production/qa/evidence/horde-stress/20261210-173505-darwin-gpu-m3-skills2.png` 与同名 `.json`、`20261210-173352-darwin-gpu-m3-ac2.json`、`20261206-004822-intel.json`：当前画面问题、绘制时间对比和最后一次集成显卡实测。
- `docs/brainstorms/2026-12-10-playtest-polish-visual-decoupling-and-skill-fidelity-requirements.md`：Area F 敌我配色解耦规则（R7）。
