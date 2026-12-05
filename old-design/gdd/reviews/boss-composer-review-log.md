# BOSS 组合器与召唤 GDD — 评审日志

系统：`design/gdd/boss-composer.md`（快照组合算法、循环队列调度器、预警表现、安全约束继承、剪卡视觉吸收、0 次剪卡 fallback）
评审技能：`.claude/skills/design-review/SKILL.md`
配置：`project.yaml` → `modes.rigor: full` → `review_mode: full`，`workflow: full`

---

## Review #1 — 2026-11-23

- **Mode：** full（8 节结构检查 + cross-system 边界审计 + formula boundary values + AC testability）
- **结构检查：** `gdd-structure-check.sh` → 8/8 节 PRESENT，无 PLACEHOLDER。
- **Cross-system 边界审计**：C1–C7 全部从 attributes-combat.md §3.9 继承，cut-boss 快照接口正确对接，enemies-rhythm BOSS base 数值（hp800/dmg20/move40/armor2）无覆盖。
- **裁决（初评）：** **NEEDS REVISION**（范围 S — 单文件，2 blocking + 2 recommended）。

### 阻塞项 — 已 CLOSED

| # | 发现 | 修订 | 状态 |
|---|------|------|------|
| B1 | 卡池 `boss:` 字段无 YAML schema — content designer 和 BOSS 组合器实现者之间缺硬契约 | §3.1 新增完整 schema：type(enum), count, pattern, cooldown, warning, damage_mult, sub_per_attack, duration, radius, summon_type + MVP enforce（warning≥0.6, sub≤5） | ✅ CLOSED |
| B2 | C3 安全约束范围模糊 — "预警≥0.6s"到底管内置 fallback 还是只管行为版 | §3.4 C3 行明确"约束范围：被剪卡行为版" + "内置攻击豁免"；§3.6 明确内置接触伤害无预警、环形弹幕 0.8s 单独定义 | ✅ CLOSED |

### 推荐项 — 已 CLOSED

| # | 发现 | 修订 | 状态 |
|---|------|------|------|
| R3 | C7 原型键作废只在 attributes-combat 提过，本 GDD 没引用 | §3.4 表格新增 C7 行 + §8 AC #8 明确 Godot 实现禁止 `boss_might`/`boss_haste` 等原型键 | ✅ CLOSED |
| R4 | Edge Cases 缺多同类卡剪卡示例 | §5 新增"多剪同类卡"条目：2 张追踪剑 → 队列 2 个攻击，final_i 分别 1.0 和 0.8，C2 clamp 共享 | ✅ CLOSED |

### Re-Review — 2026-11-23（手动，Scope S）

- **结构检查：** `gdd-structure-check.sh` → 8/8 PRESENT ✅
- **Cross-system C1–C7 审计：** 全部继承正确，无矛盾
- **4 项修订：** 全部 CLOSED
- **裁决（终审）：** **APPROVED** ✅

### Hash 收据

```
Reviewed-Content-Hash: design/gdd/boss-composer.md 8fdde5688e3d2bdf7ddc296353cfb35c8e688513
Reviewed-Content-Hash: design/registry/entities.yaml 7da40e476f2a76139f2bebe3e129b0472016e019
```

---

## 2026-11-24 试玩后修订（待复审）
BOSS 生命引用从固定 800 改为"召唤时等级 × 300、最少 1200"（`enemies-rhythm.md` §3.6），仅更新引用，无新规则。未经 `/design-review`。


## Lean re-check — 2026-11-24（单会话，无专家）
只改了 BOSS 血量的两处引用（折算等级 × 300，最少 1200），无新规则；C4/C6（BOSS 本体数值不受剪卡影响）仍成立，因为折算等级只看实力、不看剪了几张。结论：保持 Approved。
