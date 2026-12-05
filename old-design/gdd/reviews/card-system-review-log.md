# 卡牌系统 GDD — 评审日志

系统：`design/gdd/card-system.md`（卡牌系统，含武器与自动攻击）
评审技能：`.claude/skills/design-review/SKILL.md`（在 Trae 中按其阶段手动执行，专家角色由 `Task` 子代理扮演）
配置：`project.yaml` → `review_mode: full`，`automation: collaborative`，`workflow: full`

---

## Review #1 — 2026-11-23（首次评审）

- **Mode：** full（8 节结构检查 + 内部一致性 + registry 交叉核对 + 6 专家对抗式评审 + creative-director 综合）
- **结构检查：** `gdd-structure-check.sh design/gdd/card-system.md` → 8/8 节 PRESENT，无 PLACEHOLDER。
- **专家阵容（各自独立重读 GDD，对抗式找问题）：** game-designer、systems-designer、qa-lead、ux-designer、godot-specialist、performance-analyst；由 creative-director 综合裁决。
- **裁决：** **NEEDS REVISION**（范围信号 L：只需改 `card-system.md` + registry 的小修正，不动其它 GDD）。
- **后续动作：** 7 个 P0–P3 阻塞簇已全部修订（见下），registry 同步 4 个新常量 + 修 notes；`registry.sh validate` 与 `gdd-structure-check.sh` 修订后均通过（exit 0）。已重跑完整复审，见 Review #2。

### Receipt（修订后、复审前的状态哈希，sha1）

| 文件 | sha1 |
|------|------|
| `design/gdd/card-system.md` | `1a482953e249ebd6692d17f07543cf9aea751038` |
| `design/registry/entities.yaml` | `fa1b0fc58b9abdfc676fb0f56b56bc8f9cb7730b` |
| `design/gdd/attributes-combat.md` | `efd3f8a512d3a0e9890dd3a99880acbdaa5c028b` |
| `design/gdd/cut-boss.md` | `5b8a99d116e06401254982b0528317453983fb65` |
| `design/gdd/gold-system.md` | `47e04187eb30a92b9e12212caca49e304deff0c7` |
| `design/game-brief.md` | `10a63577ec6e04b5ce25faa21feecf7d374dcd37` |

### 阻塞项（P0–P3）— 全部已修订

| 优先级 | 发现 | 修订 | 状态 |
|--------|------|------|------|
| P0 | 数据契约缺失：`base_cooldown`、里程碑、`boss_behavior` 只有散文，运行时无机器可读 schema | C.1 加 blockquote：`base_cooldown`（float 秒，被动/经济留空）、`milestones`（typed 数组）、`boss_behavior`（`{prototype, params}` stub） | ✅ 已修订 |
| P0 | AC-1 与真实数据矛盾：要求字段齐全但当前卡池数据全缺 → 所有卡都不合法、无法开局 | AC-1 重定位为**构建时数据校验门**（非运行时池拒绝），标 provisional；"当前卡会失败"是预期阻塞，非 bug | ✅ 已修订 |
| P1 | F2 只给区间插值，L ≤ 首里程碑 / L ≥ 末里程碑、离散量（枚数、`behavior`）阶跃规则未定义 | F2 改写为显式**三段规则**；离散量阶跃、`behavior` 二值开关 | ✅ 已修订 |
| P1 | 无里程碑严格递增约束，`m2=m1` 会除以零；无"必有 Lv1 里程碑"不变式 | C.4 加数据不变式；数据校验段覆盖；F2 注明除零防护 | ✅ 已修订 |
| P2 | `haste_factor` 语义未定：`cooldown_final` 引 attributes-combat 3.1，但该节无换算公式与 `>1` 含义，AC-F4 不可测 | F4 加 TBD 注（OQ#5）；AC-F4 标 provisional；`max(cd_floor, …)` 保证不低于下限 | ✅ 已修订（provisional） |
| P2 | registry 不一致：`free_pick_size` GDD 用了未登记；`cooldown_final` notes 过时声称 `haste_factor` 已定义 | registry 新增 4 常量；修正 `cooldown_final` notes | ✅ 已修订 |
| P3 | 触发型连锁无安全上限：命中→爆炸→再命中在密集敌群可击穿帧预算 | C.7 加 3 个 provisional cap：`trigger_depth_max=2`、`trigger_events_per_frame_max=200`（超出丢弃不排队）、`trigger_entity_cooldown_min=0.1s`；Edge Cases 攻击段同步 | ✅ 已修订（provisional，垂直切片调） |

### 推荐项（P4–P7）— 未阻塞，已挂起，分头跟踪

| 优先级 | 发现 | 去向 | 状态 |
|--------|------|------|------|
| P4 | 武器伤害双轨：F2 按里程碑插值 vs attributes-combat 第 7 节 0.22 模型，缺省关系未定 | 留 attributes-combat 评审（OQ#11） | ⏳ 挂起 |
| P5 | `boss_behavior` 最终字段形状 + 卡池 `boss:` 散文旧措辞 | BOSS 组合器 GDD；OQ#2 卡池填充任务 | ⏳ 挂起 |
| P6 | `get_eligible_offers()` 返回原因枚举（UI 区分槽满/已剪/池耗尽）+ 剪卡确认交互 | 留给 `/ux-design` | ⏳ 挂起 |
| P7 | 被动环可读性验证门：8–10 周验证关口应加一条 pass/fail 项（creative-director 明确要求） | **尚未写入任何文档**，待补 | ⏳ 挂起（未落地） |

另有非阻塞建议未做：godot 同帧清理谓词、AC-6 与粉碎 VFX 矛盾、handler-registry 契约；qa-lead 的若干 AC 细化（AC-6 来源 id 隔离断言、AC-12 "装上 Lv3" 措辞、AC-16、AC-10、AC-E2 阈值参数化、补"剪未持有卡 / 同帧多卡卸顺序无关"AC）；performance 的投射物需求包络公式、压力测试 pass/fail 阈值、音频 voice-cap placeholder（触发上限已加，其余待垂直切片）。

### 标 provisional 的验收（数据/公式未定前不转自动化）

- **AC-1**：数据校验门，待卡池数据填充（OQ#2）。
- **AC-F4**：`haste_factor` 公式，待 attributes-combat 评审（OQ#5）。
- **AC-X1**：`boss_behavior` 内容正确性，待 BOSS 组合器 GDD。

### 验证（修订后）

- `bash .claude/scripts/registry.sh validate` → exit 0；23 entities，duplicate 0 / path_missing 0 / status 0 / layout 0。
- `bash .claude/scripts/gdd-structure-check.sh design/gdd/card-system.md` → 8/8 节 PRESENT，无 PLACEHOLDER；exit 0。

---

## Review #2 — 2026-11-23（复审，修订后重跑）

- **Mode：** full（重读当前 GDD → 结构检查 → 内部一致性/registry 交叉核对 → 6 专家并行复审（全新子代理，不复用 Review #1，避免旧结论偏见）→ creative-director 综合裁决）。
- **结构检查：** 8/8 节 PRESENT，无 PLACEHOLDER；`registry.sh validate` exit 0（23 entities，无重复/缺路径）。
- **Phase 3 交叉核对（orchestrator）：** 4 个新常量全部已登记；`cd_step` 正确归 attributes-combat 未重复登记；GDD 引用的标识符均为本地数据字段/事件，**无悬挂 registry 引用**。
- **专家阵容：** game-designer、systems-designer、qa-lead、ux-designer、godot-specialist、performance-analyst 各自独立重读修订后的 GDD + 本日志；creative-director 综合。
- **裁决：** **NEEDS REVISION**（范围信号 L：仅 `card-system.md` + 可选 `entities.yaml`，不动其它 GDD）。
- **Review #1 的 P0–P3 确认**：6 专家逐一核对，**7 项全部已解决、无回归**（C.1 数据契约、C.4 不变式、C.7 触发上限、F2 三段规则、F3/F4、AC-1/2/F4、registry 4 常量，数值全文一致）。

### Review #2 新发现分流（合并 6 专家重复项）

#### 🔴 阻塞（本轮必修）— 已修订

| ID | 发现 | 修复 | 状态 |
|----|------|------|------|
| B1 | "卡池"状态模型自相矛盾：C.2/States 说 install 移出池，AC-2 说池=S 全部（含已装起始武器）、AC-X2 把已持有未满级算作可提供 → 3 条 AC 不可测 | 定 **Model B**：`pool = S \ {已剪}`，持有卡留池，资格由 `get_eligible_offers()` 过滤；重写 C.2 与 States 表，对齐 AC-X2 | ✅ 已修订 |
| B2 | AC-1 把"缺 base_cooldown"列为无条件失败，与 C.1（被动/经济可留空合法）直接矛盾 | AC-1 拆为 AC-1a（合成数据校验，立即可测）+ AC-1b（真实卡池集成，provisional）；GIVEN 补全 C.1 全部不变式 | ✅ 已修订 |

#### 🟠 重要（本轮应修）— 已修订

| ID | 发现 | 修复 | 状态 |
|----|------|------|------|
| M1 | `cooldown_mult` 是死字段（C.1 schema 列了，F3 从不读），与 damage 走里程碑插值不对称 | 从 schema 删除；注明冷却统一由 F3/`cd_step` 决定 | ✅ 已修订 |
| M2 | ⚠️ 修订引入的回归：milestones 无 `display_text`，UI 仍读旧 `lv` 散文；非里程碑级（Lv2/Lv4）无显示内容 | milestones 加 `display_text`；UI Requirements 改写显示来源 + 非里程碑级显示插值数值变化 | ✅ 已修订 |
| M3 | provisional 标得过宽且不一致：AC-1 整条、AC-X1、AC-F4 与缺口/日志对不上 | AC-1 拆分；AC-F4 case C 标可测；AC-X1 只验字段透传（不再误标 provisional）；缺口 item 2/6 对齐 | ✅ 已修订 |
| M4 | 已定义行为缺 AC：剪未持有卡、同帧多卡卸顺序无关、AC-6 未断言来源 id 隔离 | 补 AC-X3、AC-E5；AC-6 THEN 加"其它来源 id 不变" | ✅ 已修订 |
| M5 | AC-1 校验范围不全（缺 level∈1–5、type/tier/prototype 枚举、base_cooldown≤cd_floor） | 并入 AC-1a GIVEN（与 B2 同改） | ✅ 已修订 |
| M6 | AC-6 同帧断言 vs 粉碎 VFX 矛盾 + Godot `queue_free` 帧末滞后 → 场景树断言必失败 | 断言对象改为"实体池活跃注册表"；C.5 澄清玩法实体 vs 瞬态 VFX 分离 | ✅ 已修订 |
| M7 | 触发 cap 语义未钉："per frame" tick、冷却时钟、entity_cooldown 作用域 | C.7 钉死：物理步求值、游戏时钟、目标实体作用域、同步分发、阵营共享预算已知风险 | ✅ 已修订 |
| M8 | 投射物/实体包络无界：cd_floor 只夹单武器射速 | F4 加包络估算公式；registry 登记 `max_projectiles`/`max_entities` 占位（provisional）；Tuning Knobs + OQ#9 同步 | ✅ 已修订 |
| M9 | ⚠️ P7 被动环可读性验证门（CD Review #1 明确要求）仍未写入任何文档 | 缺口新增 item 7（8–10 周验证关口 pass/fail 项） | ✅ 已修订 |

#### 🟡 次要（本轮顺手修）

- m1：L314 里程碑措辞改为"多在 Lv1/3/5（约定非强制）"；C.1 明确召唤也用 `base_cooldown`。
- m2：C.1 加 `base_cooldown` 余量不变式建议（保证 Lv5 仍 > cd_floor）。
- m3：F2 加稀疏字段插值规则（按字段独立取相邻有值里程碑）。
- m4：AC-12/AC-16/AC-E1/AC-E2 措辞修正（参数化阈值、移除不存在的操作）。
- m5：元数据日期 → 2026-11-23（card-system.md + entities.yaml 头）。
- m6：免费武器候选过滤明确为"未持有、未满级"。
- m8：玩家/BOSS 共享触发预算记为已知风险（OQ#9）。

#### ⏸️ 挂起（不在本轮范围，已跟踪）

- **m7**：`docs/registry/architecture.yaml` 的 `performance_budgets: []` 为空 → 架构所有，推架构 ADR，本轮不动。
- **m9**：Godot 实现钉（handler 不得 `await` 清理回调、注册表迭代重入、`instance_id` 复用、回调签名/失败语义、`cut()` 等级快照顺序）→ 推 ADR（OQ#8）。
- **m10**：P4 伤害双轨（OQ#11）、P6 offer 原因枚举/剪卡确认（`/ux-design`）→ 已挂起，无新动作。

### 分歧裁决（creative-director）
- B1 是否真阻塞 → **是**（状态模型矛盾，3 条 AC 不可测）。
- `cooldown_mult` 删还是接 → **删**（统一 `cd_step`，避免双旋钮）。
- 缺 AC 现在补还是推实现 → **现在补**（廉价防漂移）；纯实现钉推 ADR。
- 投射物包络是否本轮范围 → **部分在**（加公式 + 占位常量，最终数值留 OQ#9）。
- 玩家/BOSS 共享触发预算 → **MVP 接受共享，记风险，推垂直切片**。

### Receipt（二轮修订后，Review #3 前的状态哈希，sha1）

| 文件 | sha1 |
|------|------|
| `design/gdd/card-system.md` | `5fd1bba83506080a9e352f6b3c937f0c8ac26af9` |
| `design/registry/entities.yaml` | `07b74585c9329134237ff424f920c3f639dcb6bf` |

### 验证（二轮修订后）
- `bash .claude/scripts/registry.sh validate` → exit 0；25 entities（+`max_projectiles`/`max_entities`），duplicate 0 / path_missing 0 / status 0 / layout 0。
- `bash .claude/scripts/gdd-structure-check.sh design/gdd/card-system.md` → 8/8 节 PRESENT，无 PLACEHOLDER；exit 0。

### 下一步（已完成）
Review #3 快速复审已通过（见下），系统状态转 **Approved**。

---

## Review #3 — 2026-11-23（快速复审：验证二轮修订关闭 + 无回归）

- **Mode：** quick（只验 Review #2 的 B1/B2 + M1–M9 共 11 项是否关闭、修订是否引入新硬矛盾；不再全量跑 6 专家）。
- **输入：** Review #2 收据 sha1 的当前文档状态。
- **裁决：** **PASS → Approved**。11 项全部 CLOSED，未发现修订引入的新硬矛盾。

### 验证
- `shasum` 核对：`card-system.md` = `5fd1bba83506080a9e352f6b3c937f0c8ac26af9`、`entities.yaml` = `07b74585c9329134237ff424f920c3f639dcb6bf`，与 Review #2 收据**完全一致**（二轮修订在位、未被改动）。
- `bash .claude/scripts/registry.sh validate` → exit 0；25 entities，duplicate 0 / path_missing 0 / status 0 / layout 0。
- `bash .claude/scripts/gdd-structure-check.sh design/gdd/card-system.md` → 8/8 节 PRESENT，exit 0。
- 1 个**全新独立 qa-lead 子代理**对抗式通读（不复用 Review #1/#2 旧代理，避免结论偏见），逐项行号核对。

### 逐项核对（11 项，全部 CLOSED）

| ID | 证据（行号） |
|----|------|
| B1 | C.2 L59–63 钉死 Model B；States L114/L125 注明持有卡留池；AC-X2 L490 与 C.2 逐字对齐 |
| B2 | AC-1a（合成，立即可测）+ AC-1b（真实池，provisional）；被动/经济 `base_cooldown` 留空合法（L447–448，Edge L264） |
| M1 | `cooldown_mult` 全文仅 L53 否定句提及，schema 实义字段已删；冷却统一 F3/`cd_step` |
| M2 | milestones 含 `display_text: String?`（L53）；UI L401 改显示来源 + 非里程碑级显示插值变化 |
| M3 | provisional 一致：AC-1a 不标、AC-1b 标、AC-F4 L472 case C 可测、AC-X1 L489 只验字段透传 |
| M4 | 新增 AC-X3（L491，剪未持有卡）、AC-E5（L482，同帧多卸顺序无关）；AC-6 L453 加来源 id 隔离断言 |
| M5 | AC-1a GIVEN（L447）覆盖 level 1–5、type/tier/prototype 枚举、base_cooldown≤cd_floor |
| M6 | AC-6 断言对象→实体池活跃注册表（L453）；C.5 L77 分离玩法实体 vs 瞬态 VFX |
| M7 | C.7 L85–89 五项语义全钉死：物理步 tick / 游戏时钟 / 目标实体作用域 / 同步分发 / 共享预算已知风险 |
| M8 | F4 L230–233 包络公式；entities.yaml 登记 `max_projectiles`/`max_entities`（value TBD） |
| M9 | 缺口新增 item 7（L501）：被动环可读性 8–10 周验证门 |

### 新硬矛盾
无。States 四条迁移（L125–128）与 C.2 / AC-X1 / AC-X3 / Edge 自洽；AC-F4 case C 公式代入与 F4 一致；`was_owned`/`level` 透传与 Interactions 表记录形状一致。

### 非阻塞瑕疵（挂为后续清理，不阻塞 Approved）
1. L235「已登记的常量」汇总清单漏列 `max_projectiles`/`max_entities`（L233、Tuning Knobs、entities.yaml 均已登记，仅该汇总句过时）。
2. `max_projectiles`/`max_entities` 归属过渡态：Tuning Knobs 写归实体与对象池，entities.yaml `source` 记 card-system.md（值 TBD，OQ#9 校准）。
3. 常量名 `trigger_events_per_frame_max` 的 "per_frame" 与物理步重置语义字面略有出入（C.7 L86 已钉死语义，命名可在垂直切片调参时斟酌）。

### 结论与挂起项
卡牌系统 GDD 状态转 **Approved**。挂起项不变：m7 架构 `performance_budgets`（架构 ADR）、m9 Godot 实现钉（OQ#8 ADR）、P4 伤害双轨（OQ#11）、P6 offer 原因枚举/剪卡确认（`/ux-design`）、卡池数据填充（OQ#2）。3 个非阻塞瑕疵记入此处，待实现阶段顺手清理。
