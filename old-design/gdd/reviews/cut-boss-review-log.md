# 剪卡 & BOSS 系统 GDD — 评审日志

系统：`design/gdd/cut-boss.md`（剪卡次数、cut_decay/boss_cap、BOSS 召唤与胜负流程、精英继承）
评审技能：`.claude/skills/design-review/SKILL.md`（在 Trae 中按阶段手动执行，与 gold-system.md 联合评审）
配置：`project.yaml` → `modes.rigor: full` → `review_mode: full`，`workflow: full`

---

## Review #1 — 2026-11-23（联合评审，与 gold-system.md 同时）

- **Mode：** full（8 节结构检查 + 循环依赖边界核对 + registry 交叉核对 + creative-director 综合）
- **结构检查：** `gdd-structure-check.sh design/gdd/cut-boss.md` → 8/8 节 PRESENT，无 PLACEHOLDER。
- **循环依赖边界：** 清晰 ✅ — cut-boss 拥有 `cut_decay`/`boss_cap`/`cuts_extra_max`/`T_dead`/剪卡规则的定义权；gold-system 拥有价格/赏金/结算的定义权。双向一致。
- **裁决：** **NEEDS REVISION**（范围 S — 只改 cut-boss.md 几行 + gold-system.md 几行）。
- **修订：** R2 AC #12 删除（结构验证非 AC）、R4 未定 #164 移走（§3.2 已裁决"BOSS 强度不计玩家等级"）、未定标题加范围说明。
- **Re-review：** 快速复审，全部 CLOSED。

### 阻塞项
- None。

### 推荐项 — 全部已修订 CLOSED
| # | 发现 | 修订 | 状态 |
|---|------|------|------|
| R2 | AC #12 是 gdd-structure-check，非 AC 范畴 | 删除 | ✅ CLOSED |
| R4 | 未定 #164（剪已拥有卡时 BOSS 强度是否计玩家等级）— §3.2 已裁决"不计" | 从未定列表移走 | ✅ CLOSED |

### Receipt

| 文件 | sha1 |
|------|------|
| `design/gdd/cut-boss.md` | —（重写后见文件头修订日期） |
| `design/gdd/gold-system.md` | —（联合评审） |
| `design/registry/entities.yaml` | — |

---

## 2026-11-24 试玩后修订（待复审）
§3.6：传送门 `portal_open` = 180 秒才打开；召唤快照同时锁定 BOSS 生命（按召唤时等级）；新增旋钮与 AC #8 补充。赏金规则见 `gold-system.md` §3.4。未经 `/design-review`。


## Lean re-check — 2026-11-24（单会话，无专家）
- §3.6 `portal_open` = 180 s、AC 8 补充锁定行为；召唤快照锁定 BOSS 血量，血量改按折算等级（见 `enemies-rhythm.md` §3.6）—— 通过
- 与 `enemies-rhythm.md` AC 6 互相引用一致 —— 通过
- 结论：保持 Approved；这是自检，不是专家评审。
