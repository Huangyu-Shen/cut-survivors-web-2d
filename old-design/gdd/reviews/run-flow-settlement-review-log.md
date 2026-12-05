# 局流程与结算 GDD — 评审日志

系统：`design/gdd/run-flow-settlement.md`（游戏时钟 `t`、局状态机 `RUN→BOSS_ACTIVE→WON/LOST`、暂停、结算、死亡回顾、一键重开）
评审技能：`.claude/skills/design-review/SKILL.md`（在 Trae 中按阶段手动执行）
配置：`project.yaml` → `review_mode: full`，`workflow: full`，`automation: collaborative`

---

## Review #1 — 2026-11-24（首评）

- **Mode：** full（8 节结构检查 + 循环依赖/归属边界核对 + registry 交叉核对 + 6 specialist 对抗评审 + creative-director 综合）
- **Specialists consulted：** game-designer, systems-designer, qa-lead, godot-specialist, gameplay-programmer, ux-designer → creative-director
- **结构检查：** `gdd-structure-check.sh` → 8/8 节 PRESENT，无 PLACEHOLDER。
- **Registry：** `T_dead=600`、`T_hard=900`（source: cut-boss）与文档引用一致，`referenced_by` 已含本文；无冲突。
- **跨文档：** 状态机与 `cut-boss.md` L59-66 + AC #8/#9 逐字对齐，无功能冲突（cut-boss L65「任意状态」措辞偏宽，记为待对齐张力，非阻塞）。
- **裁决：** **NEEDS REVISION**（creative-director 综合）—— 骨架与归属边界正确，但「死得明白」幻想只为 BOSS 击杀兑现，且暂停/重开/同 tick 顺序三处机制契约留有会真实触发的 bug。
- **范围：** S — 只改 `run-flow-settlement.md`，不动已 Approved 文档（cut-boss 去重留待 `/review-all-gdds`）。

### 阻塞项 — 7 项，全部在本次修订中 CLOSED

| # | 发现（来源） | 修订 | 状态 |
|---|--------------|------|------|
| B1 | 死亡归因范围与支柱 3 承诺脱节：回顾只为 BOSS 行为版击杀附加来源卡，RUN 杂兵死亡只给近因（game-designer / CD） | 选方向 (a) 扩 MVP：回顾必含 `killer`/`damage_source`/`death_t`/`phase`/`last_cut`；WON/LOST 都加「本局剪卡记录」；BOSS 基础行为击杀标注「基础」（H22） | ✅ CLOSED |
| B2 | 单 tick 跨 T_dead+T_hard 时事件/转移顺序未定义，可致狂暴卡在 BOSS 战不终止（systems-designer） | Formulas 钉死升序广播 + 里程碑先于状态转移；加 H17 与 Edge #12 | ✅ CLOSED |
| B3 | 暂停用自定义 bool 不会真冻结世界；计时器模型未钉死；「暂停即时」降级为 ADR 选项（godot-specialist / gameplay-programmer / systems-designer） | 冻结强制 `get_tree().paused`+`process_mode` 矩阵（L46）；消费者绝对 `t` 域（`ready_at=t+cd`，H23）；暂停用 refcount（H19）；「暂停即时」升为硬约束（Game Feel） | ✅ CLOSED |
| B4 | 重开未重置 #7 内部锁存（`t_prev`/`t_dead_fired`/`t_hard_fired`/`pending_transition`），新 run 里程碑可哑火（systems-designer / gameplay-programmer / godot-specialist） | Core Rule 6 + H15 枚举完整复位集；加 H18；补生命周期/泄漏安全说明 | ✅ CLOSED |
| B5 | 同时死亡求值集中化缺失 + 结算 UX/可达性未定义（godot-specialist / ux-designer / game-designer） | 加「死亡求值集中化」硬契约（禁散落信号）；同时死亡→LOST 加解释文案、抑制 WON 视觉/音效、胜负区分非颜色（H20/H21） | ✅ CLOSED |
| B6 | 死亡回顾字段显示语义 + #6 致命一击契约 + killer 解析下限未定义（ux-designer / game-designer） | 定义 `killer`/`damage_source`/`cut_index` 语义；`cut_index` 锚定剪卡记录；加 #6 fatal-blow 契约 + 残留弹体/DoT/屏外 killer 解析下限（Edge #10） | ✅ CLOSED |
| B7 | H16「不触发游戏模拟」不可证伪 + L247 自证措辞错误（qa-lead） | H16 重写钉死可观察量（t/状态/事件总线增量==0/位置快照）；更正 qa 视角注释 | ✅ CLOSED |

### 推荐项 — 一并修订 CLOSED（廉价、无争议）
- 15:00 / `t` clamp 歧义（4 specialists 同指）→ 明确 `t` 不 clamp，BOSS 战继续显示。
- `delta` 未钳制 / 未断言 ≥0 → Formulas 加 `0 ≤ delta ≤ delta_max`、负/非有限值丢弃（Edge #12）。
- 零体验性 AC → 加 H25（死因即时：LOST 后 1s 内回顾可见）。
- RUN→BOSS_ACTIVE 清屏未定义 → Interactions #12 写明 MVP 不自动清除、夹杀靠 `killer` 归因。
- 暂停反馈不足 → UI Requirements 加显式「已暂停」文字标记（非可见来源持有时也显示）。
- 其余小项：事件发射顺序钉死（state_changed→entered_*）、结算 HUD 可见性策略、重开按钮键盘可达（H24）、转移表补初始 start→RUN 行、L84 补「（复活耗尽后）」、软化「Conflicting Facts」。

### Re-review — 2026-11-24（lean）
- 裁决：**PASS → Approved**。7 个阻塞项全部经 spec + AC 覆盖验证关闭；无回归；8/8 节 intact；registry 仍一致。残留非阻塞项已跟踪（见下）。

### 残留非阻塞项（不阻塞 Approved，防丢）
- `cut-boss.md` L59-66 状态机散文降为指向本文的摘要 + L65「任意状态」收窄 → Open Question #1，留待 `/review-all-gdds` 或 `/propagate-design-change`（本轮不动已 Approved 文档）。
- 上游/下游 GDD 未写：#2 数据加载、#6 玩家角色与操控、#18 HUD — 本文对其要求标 provisional，落地时确认/修订。
- 架构 ADR 待产出：#7 生命周期（autoload vs run-subtree）、`process_mode` 矩阵、时钟累加器位置（`_physics_process` 建议）、`delta_max` 初值、事件总线方案。设计约束（tree.paused 冻结 / 绝对 t 域 / delta 钳制 / 拉取式 t 分发）已在本文钉死，ADR 只需在有界空间内选型。

### Receipt

| 文件 | sha1 |
|------|------|
| `design/gdd/run-flow-settlement.md` | `671812ad86c8b008422e2fa1b796d587d34279b4` |
| `design/registry/entities.yaml` | `b8cd42379be7bc39f985cecc5772a046c5413cfb` |
| `design/gdd/cut-boss.md`（交叉核对，未修改） | `b54c6919c83ea72c24304c8cd896a78af3026466` |
