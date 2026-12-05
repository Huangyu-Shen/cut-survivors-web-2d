# 金币系统 GDD — 评审日志

系统：`design/gdd/gold-system.md`（金币来源、去向、BOSS 赏金、债务、局外接口）
评审技能：`.claude/skills/design-review/SKILL.md`（在 Trae 中按阶段手动执行，与 cut-boss.md 联合评审）
配置：`project.yaml` → `modes.rigor: full` → `review_mode: full`，`workflow: full`

---

## Review #1 — 2026-11-23（联合评审，与 cut-boss.md 同时）

- **Mode：** full（8 节结构检查 + 循环依赖边界核对 + registry 交叉核对 + creative-director 综合）
- **结构检查：** `gdd-structure-check.sh design/gdd/gold-system.md` → 8/8 节 PRESENT，无 PLACEHOLDER。
- **循环依赖边界：** 清晰 ✅ — cut-boss 拥有剪卡次数/cut_decay/boss_cap 定义权；gold-system 拥有价格/赏金/结算定义权；双向一致。
- **裁决：** **NEEDS REVISION**（范围 S — 只改 gold-system.md 几行 + cut-boss.md 几行）。
- **修订：** B1 AC #9 删掉"剪卡按钮置灰、额外剪卡名额不可购买"（越界）；R3 AC #1 重写；R5 未定补充 drop_rate/幸运关系；未定标题加范围说明。
- **Re-review：** 快速复审，全部 CLOSED。

### 阻塞项 — 已修订 CLOSED
| # | 发现 | 修订 | 状态 |
|---|------|------|------|
| B1 | AC #9 越界：写了"剪卡按钮置灰、额外剪卡名额不可购买"，这是 cut-boss 的职责 | 删掉半句，AC #9 只管商人 + 金币 + 刷怪量 | ✅ CLOSED |

### 推荐项 — 已修订 CLOSED
| # | 发现 | 修订 | 状态 |
|---|------|------|------|
| R3 | AC #1 验收对象是卡池文件而非 GDD 本身 | 重写为验收 GDD §3.2 规则覆盖范围与跨系统一致 | ✅ CLOSED |
| R5 | Dependencies 提到"drop_rate 与幸运关系未定"但未定列表缺失 | 补充到未定列表末尾 | ✅ CLOSED |

### Receipt

| 文件 | sha1 |
|------|------|
| `design/gdd/gold-system.md` | —（重写后见文件头修订日期） |
| `design/gdd/cut-boss.md` | —（联合评审） |
| `design/registry/entities.yaml` | — |

---

## 2026-11-24 试玩后修订（待复审）
§3.4 新增剪卡赏金 `cut_reward_per_pt` = 30（每剪一张非经济卡，打赢 BOSS 的赏金加 30 × 档位点数 × 招式强度），算例改为第 180 秒召唤，AC #11；说明它与 systems-index #14"剪卡赏金不得抵消剪卡的代价"的关系（存款不能花，所以不抵消；存款可花后需重评）。依据：验证版试玩中"一张不剪速推"最优。未经 `/design-review`。


## Lean re-check — 2026-11-24（单会话，无专家；与 enemies-rhythm 完整复审同步进行）
- §3.4 剪卡赏金：算例 502、412 用验证版实测复核一致；§3.4 已写明与 systems-index #14"剪卡赏金不得抵消剪卡代价"的关系 —— 通过
- §3.2：已明写 `drop_rate` 只管金币、不影响道具；新增 `drop_heal`/`drop_magnet`/`drop_nuke`/`item_heal_amount` 登记 —— 通过
- 新增两条未定：商人回血与回血道具的分工；金币"必掉面值"与"有概率掉 1 枚"口径不一致，导致一局 700 金币目标无法核算（300 次击杀约 900）。不阻塞，但需要在商人系统落地前定
- 结论：保持 Approved；这是自检，不是专家评审。


## Lean re-check — 2026-11-25（单会话；economy-designer 的意见已采纳）
- §3.4/§4：提前系数改为在 `[portal_open, T_dead]` 内归一化（最高恒为 2.0），`bank_rate` 25%→10%，新增"提前系数必须赢过囤金币"的不等式（每晚 1 分钟赏金少 40，存款多约 11–19）；算例重算为 472 / 562 / 400，已用验证版逐条复核
- 未定新增：商人时间表与回血限购、BOSS 战刷怪公式两边不一致、剪卡赏金在 P ≥ boss_cap 后封顶
- 结论：保持 Approved，但提前系数与 bank_rate 属于大改，等 enemies-rhythm 复核完成时一并由专家复核。这是自检，不是专家评审。
