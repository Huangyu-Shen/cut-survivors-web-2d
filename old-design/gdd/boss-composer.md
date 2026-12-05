# BOSS 组合器与召唤 (BOSS Composer & Summon)

> 状态：需复审。2026-11-26 按 [设定决定](../decisions-2026-11-26.md) 修订。每层 BOSS 都用本组合器；没有强制召唤，没有总量上限；三层 BOSS 本体差异待定。
> 本文档覆盖 **BOSS base 数值 + 被剪卡行为版的组合算法、循环队列调度器、预警表现（倒计时条 + 判定区高亮）、继承安全约束、剪卡视觉吸收表现**。它是剪卡钩子（支柱 2）的最终承载体——被剪卡的后果在此刻具象化为 BOSS 的可识别招式。
> Layer: Gameplay · Priority: MVP · 依赖：cut-boss（硬：快照 + 强度缩放）、attributes-combat（硬：安全约束 + 行为版只叠加不叠数值）、enemies-rhythm（硬：BOSS base 数值 + 传送门）、卡池（硬：`boss:` 字段 YAML schema，本 GDD §3.1 定义）、gold-system（软：BOSS 战刷怪）。

## 1. Overview

玩家走入本层传送门瞬间，系统执行**快照组合**：BOSS 本体 base（hp = 召唤时折算等级 × 300、最少 1200 / dmg 20 / 移速 40 / 护甲 2，`enemies-rhythm.md` §3.6 定义，召唤快照时锁定）+ 被剪卡的行为版（`cut-boss.md` 快照里按强度缩放后的版本）= 本层 BOSS（带上整局至今剪过的全部卡）。组合算法从卡池 `boss:` 字段解析每张被剪卡的**行为版脚本**（极简 YAML schema，§3.1 定义），按强度缩放数量/持续时间，按剪卡先后顺序排成**循环队列**。调度器让**每个攻击各算自己的冷却**，任意两次出招之间隔固定最短时间：**倒计时预警（≥ 0.6s）→ 判定区高亮 → 攻击生效 → 该招进入冷却**。每个攻击的冷却强制 × 2（attributes-combat 硬约束）。MVP 不写血量阶段（避免和"剪卡塑造 BOSS"钩子冲突），BOSS 行为就是攻击队列 + 血量变厚。

## 2. Player Fantasy

- **"这招我认得"**：每一个 BOSS 攻击都能追溯到一张被剪的卡——是我剪的追踪剑变成了 BOSS 弹幕，是我剪的护甲变成了 BOSS 的持续 AOE。每招都有自己的节奏，同时转好时按剪卡先后顺序出。
- **可预测但难躲**：0.6s 预警永远给玩家反应窗口（Pillar 3 "放松而公平"），剪卡越多出招越密、花样越多，直到本层最短间隔封顶。
- **0 次剪卡的 BOSS** 不是"没 BOSS"——仍有 1–2 个系统内置基础攻击（见 3.6），让不剪卡的玩家也能通关（虽然少了剪卡带来的"BOSS 有名字"的情感）。

## 3. Detailed Rules

### 3.1 快照组合（召唤瞬间执行一次，**不可修改**）

1. 从 `cut-boss.md` 快照拿所有被剪卡记录：卡 id、类型、`tags[0]`（同类）、`tier`（档位）、强度 `final_i`
2. 从**卡池**解析每张卡的 `boss:` 字段 → 生成**行为版脚本**（schema 见下）
3. 对每个行为版按强度 `final_i` 缩放（见第 4 节：先限子物体上限，再乘强度）
4. 经济卡有 `boss_behavior` 的照常进队列（另加赏金）；没有的只给赏金（`cut-boss.md` 3.3）
5. 合并成 BOSS 的**攻击队列** `boss_attacks[]`：内置环形弹幕排第一，之后按**剪卡先后顺序**
6. 快照后**所有数据锁定**——玩家升级、后续任何操作不影响 BOSS 构成。每条记录保留来源 `card_id` 与第几次剪（`cut_index`），供死亡回顾使用

**行为版数据结构（MVP）**

数据字段是卡数据里的 `boss_behavior: { prototype, params }`（`card-system.md` C.1）。`prototype` 取 7 种攻击模板之一；下面示例里的 `type` 即 `prototype`，其余键放在 `params`。卡池现有的一句话 `boss:` 文案只是说明，实现前要逐张填成结构化数据。常驻型行为（如减伤）不进出招队列，作为 BOSS 身上的常驻效果。弹速、射程、范围、持续伤害间隔、召唤物生命与伤害等逐模板参数随首批卡数据一起定。

每张卡的行为版脚本用以下 YAML 结构定义。这是**卡池 content designer 和 BOSS 组合器实现者之间的硬契约**。

```yaml
# 追踪剑（tier B、攻击卡）的 BOSS 版示例
boss:
  type: projectile          # 攻击类型枚举：projectile | melee | aoe | aura | summon
  count: 8                  # 基础数量（缩放后 = count × final_i，clamp 到 sub_per_attack_max）
  pattern: tracking_spread  # 发射模式（引擎内部枚举）
  cooldown: 2.0             # 玩家版冷却（秒）；BOSS 调度器强制 × 2 = 4.0s
  warning: 0.8               # 预警时长（秒，必须 ≥ 0.6）
  damage_mult: 1.0          # 伤害倍率（BOSS base dmg × 倍率 = 行为版伤害）
  sub_per_attack: 8         # 子物体数（clamp 到 sub_per_attack_max = 5）

# 护甲被动（tier B、持续 AOE）的 BOSS 版示例
boss:
  type: aoe
  count: 1                  # AOE 通常 count = 1
  pattern: static_circle
  cooldown: 3.0
  warning: 0.8
  damage_mult: 0.5          # 被动卡 AOE 伤害比武器低
  sub_per_attack: 1
  duration: 3.0             # AOE 持续时间（缩放后 = duration × final_i）
  radius: 80                # AOE 半径（不缩放，固定）

# 召唤类（召唤小怪）的 BOSS 版示例
boss:
  type: summon
  count: 1
  pattern: spawn_near_boss
  cooldown: 4.0
  warning: 1.0
  damage_mult: 0.0          # 召唤物有独立 hp/dmg，不是 BOSS base dmg × 倍率
  sub_per_attack: 3
  summon_type: normal_enemy # 召唤哪类敌人
```

**MVP 约束**（实现时 enforce）：
- `type` 必须是枚举内值，引擎按 type 走不同渲染逻辑
- `warning` 必须 ≥ 0.6（C3 硬约束）
- `cooldown` 必须 > 0
- `sub_per_attack` 必须 ≤ 5（C2 硬约束 clamp）

### 3.2 调度器（各算冷却 + 固定最短间隔）

BOSS 维护攻击队列 `boss_attacks[]`：

- 开场时所有招都视为已转好。
- 当距上一次**开始预警**已过 `boss_cast_gap`，且有转好的招：选**转好时间最早**的那一招（同时转好按队列顺序），开始预警。
- 预警结束 → 攻击生效 → 这一招开始冷却（玩家版冷却 × 2）。冷却从生效时刻起算。
- 持续型攻击生效后继续存在，不阻止下一招出手。
- 若出手会让 BOSS 同屏子物体超过 `sub_total_max`，这一招推迟，等有空位再出。
- BOSS 死亡时立即清除它的全部预警、弹体、区域和召唤物。
- **无随机**：同样的输入得到同样的出招顺序。

`boss_cast_gap` 暂定第 1 / 2 / 3 层 1.5 / 1.2 / 1.0 秒。招少时节奏由冷却决定，招多时由最短间隔封顶，所以难度随剪卡上升且有上限。

### 3.3 预警表现（倒计时条 + 判定区高亮）

每个攻击触发时：

1. **BOSS 头顶倒计时条**：`attack.warning` 秒倒计时（红色半透明矩形条从满到空）
2. **判定区高亮**（同时）：
   - **弹体类**：红色半透明矩形标记弹体**将要出现**的起始点 + 飞行方向指示线
   - **近战扇形**：BOSS 周围红色半透明扇形标记即将挥砍的角度范围
   - **AOE/光环**：红色半透明圆标记即将爆炸的位置（中心有脉冲动画）
   - **召唤类**：红色半透明圆圈标记召唤物出现的位置
3. 倒计时到 0 → **攻击生效**（弹体发射、挥砍、AOE 爆发、召唤物出现）
4. 判定区**只高亮预警，不实际伤害**——警告期内碰到判定区不受伤

**预警时长约束**：`attack.warning ≥ 0.6s`（C3 硬约束，卡池 schema enforce）

### 3.4 安全约束（继承，**不可突破**）

| # | 约束 | 来源 | 本 GDD 实现 |
|---|------|------|-----------|
| C1 | BOSS 攻击冷却 ≥ 玩家版 2× | attributes-combat R7 | 调度器强制 `attack.cooldown × 2`（所有被剪卡行为版 + 内置攻击**全部** enforce） |
| C2 | 子物体有限 | attributes-combat R7 | 单个行为版的弹体/召唤物 ≤ 5；BOSS 同屏总子物体 ≤ 20（含 base + 所有行为版） |
| C3 | 预警 ≥ 0.6s | attributes-combat R7 | **约束范围：被剪卡的行为版**（卡池 `boss.warning` enforce）。**内置攻击豁免**——接触伤害无预警，内置环形弹幕预警单独定义（§3.6） |
| C4 | 只叠加行为、不叠数值 | attributes-combat 3.9 | 叠加只改数量 × final_i / 持续时间 × final_i，**不改 BOSS base hp/dmg/移速/护甲** |
| C5 | 同类衰减 | cut-boss 3.4 | 快照阶段已完成强度缩放，本 GDD 消费 final_i，不重复定义 |
| C6 | BOSS base 数值永不修改 | attributes-combat 3.9 | 同 C4；BOSS hp/dmg/移速/护甲**只由 enemies-rhythm.md 定义**，永不被剪卡影响 |
| C7 | 原型数值继承键作废 | attributes-combat 3.9 | `config.js` 的 `boss_might`/`boss_haste`/`boss_swift`/`boss_vit`/`boss_armor`/`boss_pull` 等键**禁止在 Unity 实现里使用** |

### 3.5 剪卡视觉 → BOSS 吸收表现

**MVP 便宜版**（几何画风，不画复杂动画）：

- **剪卡瞬间**（UI 归反馈与特效 GDD，本 GDD 只验收行为）：卡面碎裂动画 + 冷色碎片飞向**右上角 BOSS 剪影**（不在主舞台）
- **召唤 BOSS 瞬间**：BOSS 本体从传送门里出现（2–3s 延迟，`enemies-rhythm.md` 已定义），剪影上被剪卡对应的形状**逐个亮起**：
  - 剪了武器卡（追踪剑）→ BOSS 头顶亮起剑形几何标记
  - 剪了被动卡（护甲）→ BOSS 身上亮起盾形几何标记
  - 剪了召唤卡 → BOSS 周围亮起召唤物的小标记
- **BOSS 战中 HUD**（UI 归 UX 规格，本 GDD 验收）：常驻显示 BOSS 已获招式（被剪卡的图标），**当前正在循环的那一招高亮**

### 3.6 内置攻击（一直都放）

无论剪了几张卡，BOSS 都有：

1. **接触伤害**（`enemies-rhythm.md` base：20 dmg / hit）—— 无预警（C3 豁免），不进队列
2. **环形弹幕**（进队列，不依赖卡池）：`prototype: projectile, count: 5, pattern: radial_spread, cooldown: 3.0, warning: 0.8, damage_mult: 1.0`；冷却 × 2 = 6.0 秒

- 内置攻击不受同类衰减影响
- 内置攻击的 BOSS 数值同样遵守 C7（原型键作废）
- 每层 BOSS 另加 1 个专属招（内容待定，第一层试玩版可暂缺）

**精英**用同一套调度器和数据放它带的缩小版招：强度 = `final_i × elite_scale`，伤害 = 精英基础伤害 × `damage_mult`。

## 4. Formulas

| 符号 | 含义 |
|---|---|
| `boss_attacks[]` | 本层 BOSS 攻击队列（行为版脚本数组） |
| `final_i` | 第 i 张被剪卡的强度（cut-boss 已算出，范围 [0.25, 1.0]） |
| `warning` | 卡池 `boss.warning`，≥ 0.6s |
| `cooldown_min` | 卡池 `boss.cooldown`（玩家版） |
| `sub_per_attack_max` | 单个攻击的子物体上限，暂定 5 |
| `sub_total_max` | BOSS 同屏总子物体上限，暂定 20 |

- 出招频率上限：`1 / boss_cast_gap` 次/秒；招少时约为 `Σ 1/(cooldown × 2 + warning)`
- 缩放（数量类）：`count = max(1, ceil(min(boss.count, sub_per_attack_max) × final_i))`
- 缩放（单发招，`boss.count = 1`）：数量保持 1，`damage × final_i`；范围半径不缩放
- 持续时间：`duration = boss.duration × final_i`
- 冷却：`cooldown = boss.cooldown × 2`（不缩放）；预警：`max(boss.warning, 0.6)`（不缩放）
- 伤害：`damage = floor(boss_base_dmg × damage_mult × layer_boss_dmg_mult)`，至少 1

**算例**
1. 追踪剑（count 8、cooldown 2.0），`final_i = 1.0` → `ceil(min(8,5) × 1.0) = 5` 发，冷却 4.0 秒。
2. 同类第 2 张，`final_i = 0.8` → `ceil(5 × 0.8) = 4` 发。
3. 护甲类区域招（count 1、duration 3.0），`final_i = 0.8` → 1 个区域，持续 2.4 秒，伤害 × 0.8。
4. 0 次剪卡 → 只有接触伤害和环形弹幕（5 发 / 6 秒）。

## 5. Edge Cases

- **队列只有内置弹幕**：按它自己的冷却重复。
- **招很多**：按最短间隔依次出手，转好的招排队，不丢失。
- **多剪同类卡**：剪 2 张同类追踪剑 → BOSS 队列里有 2 个追踪剑攻击，final_i 分别是 1.0 和 0.8（cut_decay 算出来的）；两张共享 C2 clamp（各 ≤ 5，合计 ≤ 10 ≤ 20）。
- **子物体超过单招上限**：先限到 5，再乘强度。
- **同屏子物体到 `sub_total_max`**：新的出招推迟，不清除已在场的。
- **玩家在预警期间走到判定区里**：不受伤——判定区只高亮，不实际伤害。攻击生效的那一刻才判定。
- **0 次剪卡**：内置攻击生效。
- **剪卡后立刻走入传送门**：快照在走入瞬间触发，剪卡已经计入（cut-boss 定义）。
- **同类衰减到 `min_strength` (0.25)**：攻击仍然执行（只是规模缩小），不会被删除（cut-boss 定义）。

## 6. Dependencies

- **cut-boss.md**（硬）：
  - 快照数据（被剪卡列表、final_i、cut_decay）
  - 召唤时机（传送门走入）
  - 剪卡规则（哪些卡能被剪、经济卡的行为版与赏金）
- **attributes-combat.md**（硬）：
  - 安全约束 C1–C7（全部来自此，C3 约束范围明确为"被剪卡行为版"）
  - 行为版叠加规则（只叠加不叠数值；3.9 原型键作废）
- **enemies-rhythm.md**（硬）：
  - BOSS base 数值（hp = `max(1200, 300 × 折算等级)` / dmg 20 / 移速 40 / 护甲 2 / 追踪玩家）
  - 传送门位置 / 召唤流程
  - BOSS 战刷怪 base 密度
- **卡池**（硬）：
  - 每张卡的 `boss:` 字段 → 行为版脚本（schema 见 §3.1）
- **gold-system.md**（软）：
  - BOSS 战刷怪量上升（本 GDD 提供 base，gold-system 乘倍率）
  - BOSS 赏金计算（本 GDD 不管，快照时 cut-boss 已算好）
- **registry `entities.yaml`**：安全约束、默认值注册。

## 7. Tuning Knobs

| 旋钮 | 暂定值 | 安全范围 | 影响 |
|---|---|---|---|
| 冷却倍率（C1） | × 2 | 固定 × 2 | 让 BOSS 永远比玩家慢 |
| 预警最小（C3） | 0.6s | 固定 ≥ 0.6 | 让玩家永远有反应窗口 |
| sub_per_attack_max（C2） | 5 | 3–10 | 单个攻击的视觉复杂度 |
| sub_total_max（C2） | 20 | 10–30 | 同屏总弹幕上限（防性能 + 防无脑弹幕） |
| 内置基础攻击 | 接触 + 环形弹幕 | 1–3 个 | 0 次剪卡的 fallback |
| 内置弹幕冷却 | 3.0s → ×2 = 6.0s | 4–10s | 0 次剪卡 BOSS 节奏 |
| 内置弹幕预警 | 0.8s | ≥ 0.6s | 同上 |

> BOSS base hp/dmg/移速/护甲 全部归 enemies-rhythm.md，本 GDD 不重复定义。

## 8. Acceptance Criteria

1. **快照组合**：召唤瞬间 BOSS 攻击队列按剪卡先后顺序排列；行为版数量 × final_i、持续时间 × final_i；冷却 × 2；预警 ≥ 0.6s；经济卡不增加攻击；BOSS base hp/dmg/移速/护甲不被修改。
2. **调度器**：循环队列严格按顺序执行；每个攻击流程 = 预警 → 攻击 → 冷却 → 下一个；**无随机**。
3. **预警表现**：BOSS 头顶倒计时条 + 判定区高亮（类型对应形状）；倒计时到 0 才伤害；判定区高亮期不受伤。
4. **C1 enforce**：所有被剪卡的行为版攻击冷却 = 玩家版冷却 × 2；内置环形弹幕冷却也 × 2。
5. **C2 enforce**：单个攻击子物体 ≤ 5；BOSS 同屏总子物体 ≤ 20；超限自动 clamp / 清理。
6. **C3 enforce**：所有被剪卡的行为版攻击预警 ≥ 0.6s（卡池 schema enforce）。**内置接触伤害豁免**——无预警。
7. **C4/C6**：剪卡**不修改** BOSS base hp/dmg/移速/护甲；叠加只改数量/持续时间。
8. **C7**：原型 `boss_might`/`boss_haste`/`boss_swift`/`boss_vit`/`boss_armor`/`boss_pull` 数值继承键**禁止**在 Unity 实现中使用。
9. **0 次剪卡 fallback**：内置接触伤害 + 环形弹幕生效；接触伤害无预警（C3 豁免）；环形弹幕预警 0.8s、冷却 6.0s（×2）。
10. **视觉吸收表现**：剪卡时碎片飞向 BOSS 剪影；召唤瞬间剪影上被剪卡形状逐个亮起；HUD 常驻显示 BOSS 已获招式，当前循环中高亮。
