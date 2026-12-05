# 升级与选卡系统 GDD — 评审日志

系统：`design/gdd/upgrade-card-select.md`（经验曲线、升级触发、三选一、暂停、抽卡算法、刷新/剪卡/选卡、免费武器选择、卡池耗尽）
评审技能：`.claude/skills/design-review/SKILL.md`
配置：`project.yaml` → `modes.rigor: full` → `review_mode: full`，`workflow: full`

---

## Review #1 — 2026-11-23

- **Mode：** full（8 节结构检查 + cross-system 边界审计 + formula boundary values + AC testability）
- **结构检查：** `gdd-structure-check.sh` → 8/8 节 PRESENT，无 PLACEHOLDER。
- **Cross-system 边界审计**（核心检查）：9 处引用全部钉死——剪卡对象（cut-boss 3.2）、刷新价格（gold-system 3.3）、免费武器触发（card-system Edge Cases）、暂停机制（card-system Dependencies）、幸运/成长/吸取语义（attributes-combat §3.1）、剪卡禁用（cut-boss 3.6）。零冲突。
- **裁决：** **NEEDS REVISION**（范围 S — 单文件，2 blocking + 4 recommended）。
- **修订：** 2 blocking（经验曲线 n 起点 + 刷新价格范围约束）+ 4 recommended（AC 表述精度 + Edge Cases 补全）。
- **Re-review：** 快速复审，6 项全部 CLOSED，cross-system 边界零冲突。

### 阻塞项 — 全部 CLOSED

| # | 发现 | 修订 | 状态 |
|---|------|------|------|
| B1 | 经验曲线 `exp_for_level(n)` n 起点未定义，`growth^n` 与算例矛盾 | §3.1 / §3.4 / §4 / AC #8 四处统一改为 `base_exp × growth^(n−1)`，n 从 1 起 | ✅ CLOSED |
| B2 | 刷新价格公式无范围约束，n 超过上限（3）时会算出荒谬值 | §3.7 / §4 加 `1 ≤ n ≤ max_refreshes_per_level`；超上限置灰、公式不调用 | ✅ CLOSED |

### 推荐项 — 全部 CLOSED

| # | 发现 | 修订 | 状态 |
|---|------|------|------|
| R3 | AC #2 未区分新卡 install 与已持有 set_level 两条路径 | 明确两条路径 | ✅ CLOSED |
| R4 | AC #3 未提 card-system.cut() 的构筑同步移除副作用 | 明确 cut 同时处理卡池移除 + 构筑卸下 | ✅ CLOSED |
| R5 | AC #5 未提免费武器选择"不消耗升级名额" | 加此说明 | ✅ CLOSED |
| R6 | Edge Cases 缺"刷新后新三张里仍可剪"场景 | 补充该条目 | ✅ CLOSED |

### Receipt（Review #1 评审时的哈希）

| 文件 | sha1 |
|------|------|
| `design/gdd/upgrade-card-select.md` | —（修订后见文件头修订日期） |
| `design/registry/entities.yaml` | — |
| `.claude/skills/design-review/SKILL.md` | — |

---

## 2026-11-24 试玩后修订（待复审）
§3.3 新增"允许攒经验 / 球过多合并不删除"（`orb_cap` 600）、AC #10–11、一次连升多级 Edge Case。依据：验证版第 6 局攒经验后一秒连升 8 级。未经 `/design-review`。


## Lean re-check — 2026-11-24（单会话，无专家）
- §3.3 攒经验与合并不删除、AC 10–11：通过
- 发现并修正一处预先存在的算术错误：`exp_for_level = 20 × 1.15^(n−1)` 下，15 次升级累计约 951（原文写约 2000），25 次约 4256（原文约 6500），升到 Lv15 的单次经验约 123（原文约 158），29 次累计约 7544（原文约 10000）。原"一局约升 15–25 次"的设计目标不变；真人试玩 4–5 分钟升到 16–20 级，与公式一致，所以曲线本身不是错的，错的是文字
- 补了对 `enemies-rhythm.md` 的反向依赖
- 结论：保持 Approved；这是自检，不是专家评审。
