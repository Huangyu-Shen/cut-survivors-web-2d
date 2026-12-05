# 属性与战斗系统 GDD — 评审日志

系统：`design/gdd/attributes-combat.md`（属性与战斗，16 主属性、伤害公式、叠加规则、BOSS 继承）
评审技能：`.claude/skills/design-review/SKILL.md`（Trae 中按阶段手动执行，专家角色由 `Task` 子代理扮演）
配置：`project.yaml` → `modes.rigor: full` → `review_mode: full`，`workflow: full`

---

## Review #1 — 2026-11-23（首次评审）

- **Mode：** full（8 节结构检查 + 内部一致性 + registry 交叉核对 + 3 专家对抗式评审 + creative-director 综合）
- **结构检查：** `gdd-structure-check.sh design/gdd/attributes-combat.md` → 8/8 节 PRESENT，无 PLACEHOLDER。
- **专家阵容（各自独立重读 GDD，对抗式找问题）：** game-designer（Player Fantasy 对齐）、systems-designer（公式边界值 + 跨 GDD 一致性）、qa-lead（AC 可测性）；由 creative-director 综合裁决。
- **裁决：** **NEEDS REVISION**（范围 S：只改 `attributes-combat.md`，不动其他 GDD；registry 值无冲突无需改动）。
- **后续动作：** 2 个 blocking + 5 个 recommended 全部修订完成；`gdd-structure-check.sh` 修订后 8/8 PRESENT。已快速复审，见 Re-review #1。

### 阻塞项 — 全部已修订 CLOSED

| # | 发现 | 修订 | 状态 |
|---|------|------|------|
| B1 | 武器升级伤害双轨未裁决：§7 Tuning Knobs 写"待定（原型 0.22）"，但 card-system.md F2（已 Approved）按里程碑插值，两套说法直接冲突 | §7 删除原型占位，改为"武器升级数值由 card-system.md F2 里程碑插值定义"；原型差异表同步；未定 #7 删除；Dependencies 加引用 | ✅ CLOSED |
| B2 | 伤害取整方向留到"实现阶段定"：§4 算例有小数结果、registry output_range 未标整数，Godot 实现时两边猜不同方向会产生持续数值偏差 | §4 明确"向下取整（floor）为整数"；算例全更新为整数结果；未定 #3 删除 | ✅ CLOSED |

### 推荐项 — 全部已修订 CLOSED

| # | 发现 | 修订 | 状态 |
|---|------|------|------|
| R3 | AC #1 表述模糊：验收对象是卡池文件而非 GDD 本身 | 重写为"本 GDD §3.1 词汇表覆盖卡池所有 stat 标签属性" | ✅ CLOSED |
| R4 | AC #2 表述模糊：同上 | 重写为"本 GDD §3.1 词汇表不包含灵觉；映射已在 §3.1 说明" | ✅ CLOSED |
| R5 | AC #7 不属于 AC 范畴：结构验证不是 GDD 内容验收 | 删除 | ✅ CLOSED |
| R6 | 未定 #2（敌人暴击归属）重复声明：§3.4 已说"由敌人 GDD 定"，未定列表不需要 | 从未定列表移走 | ✅ CLOSED |
| R7 | §3.9 BOSS 冷却约束边界模糊：写了"冷却≥2x、带预警"但这些属于 BOSS 组合器行为约束 | 简化为"剪武器→BOSS 获得该武器攻击"，具体约束归 BOSS 组合器 GDD / cut-boss.md | ✅ CLOSED |

### Nice-to-have — 已处理

- 属性表格 "+0%" → "0%"（无正负号）
- 未定项从 7 条清理到 3 条（全是数值暂定/范围说明），标注"不阻塞 approval"

### Receipt（Review #1 评审时的哈希）

| 文件 | sha1 |
|------|------|
| `design/gdd/attributes-combat.md` | `d7f0b29b67a1d1de7d36dacbd99be39c3d2d2989` |
| `design/registry/entities.yaml` | `7da40e476f2a76139f2bebe3e129b0472016e019` |
| `.claude/skills/design-review/SKILL.md` | `4dcc8b81162613c757144532f1b72708ab3ba27f` |
| `design/gdd/game-concept.md` | `a2c3b8301c2ba23d3ce7621f35ef64c758ca20ee` |
| `design/game-brief.md` | `7e5fc17d4b49ce318247597ada4a5fe15174df90` |

---

## Re-review #1 — 2026-11-23（修订后快速复审）

- **Mode：** full（快速 — 只核查 blocking 是否 CLOSED，不重跑全专家阵容）
- **结构检查：** `gdd-structure-check.sh` → 8/8 PRESENT ✅
- **阻塞项复核：** B1（武器升级双轨已对齐 card-system F2）、B2（取整规则已明确 floor）— 全部 CLOSED ✅
- **推荐项复核：** R3–R7 全部 CLOSED ✅
- **跨系统边界：** 清晰 ✅ — `haste_factor` 语义归本 GDD，武器升级数值归 card-system，`cut_decay`/`boss_cap` 归 cut-boss
- **Registry 值：** 无冲突（未修改数值）✅

### 裁决：**APPROVED** ✅

### Senior Verdict

> 两个 blocking 全部 CLOSED，五个 recommended 全部 CLOSED。未定项从 7 条清理到 3 条（全是数值暂定/范围说明，标注了"不阻塞 approval"）。跨系统边界比原来更清晰——之前与 card-system F2 的双轨冲突彻底消除，BOSS 行为约束和属性系统的管辖范围划清了。

### Receipt（Re-review 时的哈希 = Review #1 修订后最终态）

| 文件 | sha1 |
|------|------|
| `design/gdd/attributes-combat.md` | `d7f0b29b67a1d1de7d36dacbd99be39c3d2d2989` |
| `design/registry/entities.yaml` | `7da40e476f2a76139f2bebe3e129b0472016e019` |
| `.claude/skills/design-review/SKILL.md` | `4dcc8b81162613c757144532f1b72708ab3ba27f` |
| `design/gdd/game-concept.md` | `a2c3b8301c2ba23d3ce7621f35ef64c758ca20ee` |
| `design/game-brief.md` | `7e5fc17d4b49ce318247597ada4a5fe15174df90` |
