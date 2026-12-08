---
title: Extended UI and Run Readability - Plan
type: feat
date: 2026-12-08
topic: extended-ui-and-run-readability
artifact_contract: ce-unified-plan/v1
artifact_readiness: implementation-ready
product_contract_source: existing
origin: docs/brainstorms/2026-12-08-extended-ui-and-run-readability-requirements.md
execution: code
---

# Extended UI and Run Readability - Plan

## Goal Capsule

- **Objective:** 玩家在完整三层对局中能够实时读懂持卡实际数值与召唤冷却、随时查看按卡统计的伤害构成、在结算时一键复制完整中文战报用于交流反馈、通过跨局收集式图鉴查证已遭遇卡牌与 BOSS 机制，并在首次游玩关键节点获得不打断战斗走位的清晰引导。
- **Means:** 在已合入 Area B 的干净主干（`79d8d08`）上沿用现有 11 色纸片视觉体系，分 3 个可独立全绿并逐段审查的递增阶段一次清零 Area C——先补齐 HUD 实时可读性、剪卡明细、暂停摘要与设置开关接线，再打通多入口伤害构成面板与增强结算/复制战报，最后交付跨局持久化收集图鉴与低打断新手指引。
- **Product Authority:** 需求文档（`origin`）仅覆盖 **Area C：完整扩展界面与对局可读性**。*How This Work Fits Together* 中其余区域（D–E）为后续候选区，不属本次活跃范围。
- **Open Blockers:** 无。
- **Execution profile:** 单一开发 AI 按 `ce-work` 串行实现 M1 → M2 → M3。每个里程碑从最新干净 `main` 切分支（`feat/c-m1-readability`、`feat/c-m2-damage-report`、`feat/c-m3-codex-guides`），本地门禁全绿后立即停下汇报，等待独立 `ce-code-review` 与合入。不自行合并、不推送、不提前做后续里程碑。
- **开工前置:** `origin` 需求文档与本计划目前须先进入 `main`（规划时需求文档仍是未跟踪文件）。何时提交由 Huangyu 决定。
- **Stop conditions（出现即停下呈报）:**
  - 需要改动 `data/card_roster.json`。
  - 需要新增 11 色以外的颜色。
  - 需要改变 `stepRun` 五阶段顺序，或放宽任何现有守卫测试。
  - 需要改变任何现有战斗数值或结算结果才能完成某项展示。
  - *Baseline Facts* 与实际代码不符，且影响 KTD 结论。
  - 同一里程碑审查两轮仍未收敛。

---

## Product Contract

### Summary

本需求一次清零发给朋友试玩前的全部界面与对局可读性缺口：补齐 HUD 持卡实时计算数值、召唤物再部署冷却、剪卡流派精华明细、暂停页构筑摘要与设置页空转开关接线，接入暂停/结算/战斗 `Tab` 三入口伤害构成面板与含离线回退的一键复制中文战报，并落地跨局本地持久化的收集式图鉴（87 张卡 + 三位 BOSS 机制）与非阻塞新手指引系统。

### Problem Frame

Area A 与 Area B 已在主干 `79d8d08` 上完成 87 张战斗卡牌闭环与三位机制型 BOSS / 7 套剪牌原型，但对局信息与扩展界面仍停留在早期骨架状态，导致玩家在实际游玩中难以读懂构筑与机制：HUD 持卡悬停只显示静态卡面文本而不展示受属性加成后的实际数值，规则层已计算的召唤再部署冷却未在 HUD 呈现；设置面板中已有的震屏与伤害数字开关在渲染层完全空转；剪卡确认未展示具体流派精华属性与未持有卡移出卡池说明，暂停页缺少持卡与最高伤害摘要。

同时，四项面向朋友试玩的核心反馈与留存界面尚未闭环：伤害构成面板仅停留在画廊演示而未接入主循环；结算页仅有 3 行简略数据且无一键复制战报能力，离线打开单文件时更缺乏剪贴板失败回退方案；图鉴仅读取当局限时状态且无跨局持久化、无分级数值与 BOSS 机制页、网格溢出无分页/滚动；新手指引虽已预留持久化字段与重置按钮，但主流程中零触发、零文案。

### Key Decisions

- **Area C 采用“一次清零 + 三段递增交付”收口全部可读性与半成品缺口** (session-settled: user-approved — chosen over 只做核心四件套或拆分多份需求: 在不引入新视觉体系的前提下一次性消除空转开关、悬停实数与剪卡/暂停半成品尾账，并按 3 个独立阶段控制审查粒度) Governs R1, R2, R3, R4, R15.
- **图鉴保持“未见过隐藏为 `？`”的收集解锁感并跨局本地持久化** (session-settled: user-directed — chosen over 全部 87 张卡默认全开放查阅: 保留局外探索与解锁动力，同时在标题页与暂停页均可查看已解锁卡牌分级数值与已遭遇 BOSS 机制) Governs R10, R11, R12.
- **新手指引全走低打断路线（战斗内顶部横幅 + 弹窗内嵌提示）** (session-settled: user-approved — chosen over 关键节点强弹教学遮罩或仅做极简 3 条提示: 既保证首次游玩全链路节点清晰可见，又绝不打断高频弹幕走位节奏) Governs R13.
- **伤害构成面板开放三入口（暂停/结算/战斗 `Tab`），一键复制战报输出易读中文纯文本与离线回退框** (session-settled: user-approved — chosen over 仅暂停/结算查看或附带机器 JSON 块: 兼顾战斗中随时查构筑主力的便利性与朋友群直接粘贴反馈的可读性) Governs R5, R6, R8, R9.
- **图鉴解锁按“卡牌获得/买下/剪掉解锁、BOSS 遭遇解锁”并与指引重置隔离** (session-settled: user-approved — chosen over 刷出候选即解锁或重置指引时一并清空图鉴: 强化收集满足感、支持败北后立即复盘 BOSS 机制，且避免误删图鉴进度) Governs R11, R12.

<!-- ce-section: work-relationships -->
### How This Work Fits Together

本需求独占 **Area C：完整扩展界面与对局可读性**。下方外围拆分代表当前对各区域的衔接理解，并非已承诺的固定路线图，后续计划可随时调整、拆分、合并或取消候选项。

- **Area A — 完整战斗牌库闭环**（已在主干 `04a3399` 完成，见 `docs/plans/2026-12-07-0220-feat-complete-combat-card-pool-plan.md`）
  - `Enables` Area C 展示全量 87 张卡牌的实时数值、召唤再部署冷却与分卡伤害统计。
- **Area B — 三位 BOSS 本体与 7 套 BOSS 剪牌原型**（已在主干 `79d8d08` 完成，见 `docs/plans/2026-12-07-1538-feat-boss-encounters-and-cut-prototypes-plan.md`）
  - `Enables` Area C 的图鉴 BOSS 机制页签、BOSS 剪卡效果说明与结算战报中的每层 BOSS 战时长/剪卡记录展示。
- **Area D — 11 种召唤专属剪纸视觉与 2000 怪合批渲染 / Mac 流畅度压测**
  - `Can proceed independently of` Area C 的扩展界面与战报模块。
  - `Shares` Area C 接通的震屏与伤害数字渲染开关，后续压测与视觉升级须继续尊重这两个开关。
- **Area E — 双姿态全卡平衡校准与发给朋友的单文件最终打包**
  - `Depends on` Area A–D 全部合入；Area C 的一键复制中文战报直接服务于 Area E 交付给朋友后的试玩反馈收集。

### Requirements

**HUD 实时可读性、剪卡明细与设置开关接线**

- R1. 玩家悬停或聚焦 HUD 上任意持有卡槽（含已归 BOSS 的封存卡）时，须展示该卡当前等级在主角现有属性加成下的实时计算数值，而非仅展示静态卡面描述。
- R2. 召唤卡处于再部署冷却期间，对应 HUD 攻击卡槽须展示可见的冷却进度或剩余倒计时，冷却结束可重新召唤后恢复常态。
- R3. 剪卡预览与确认界面须展示具体流派精华的属性名与增益数值，未持有卡在剪卡确认前须显式说明“不会获得此卡并移出本局卡池”；暂停菜单须展示当前攻/辅持卡、已归 BOSS 剪卡与当前最高伤害卡摘要。
- R4. 设置面板中的“震屏（`screenShake`）”与“伤害数字（`damageNumbers`）”开关须接入真实战场渲染管线，切换后立即生效并持久化保存。

**多入口伤害构成面板与统计补全**

- R5. 玩家可从暂停菜单、结算页以及正常战斗中按 `Tab` 键呼出伤害构成面板；战斗中按 `Tab` 呼出时须自动暂停战斗，再次按 `Tab` 或 `Esc` 关闭并恢复战斗，且在选卡、剪卡、商店、传送门确认或过层等模态界面开启时不穿透触发。
- R6. 伤害构成面板须按有效伤害降序聚合展示本局所有产生过伤害的来源（含起始武器、各类攻击/召唤/反击卡与已归 BOSS 封存卡），突出首位主力、标识封存状态，并提供各来源的有效伤害占比与过量伤害信息。
- R7. 对局统计记录须补齐原局随机种子（`seed`）与各层是否触发狂暴（`frenzied`），并确保全部伤害来源（含已封存卡）在整局生命周期内均能稳定归因至对应卡牌而不因槽位上限丢失统计。

**增强结算页与一键复制战报**

- R8. 结算页（胜利或败北）须展示完整对局战绩——包括姿态、主/副流派、最终等级与升级次数、总击杀、生存时长、每层召唤与 BOSS 战时长、是否狂暴、总有效伤害与总承伤、死亡来源（败北时）、持有卡及等级、已剪卡列表与版本号/种子，并提供“查看伤害”与“一键复制战报”入口。
- R9. 点击“一键复制战报”须生成结构清晰、可直接粘贴到聊天群的中文纯文本摘要并尝试写入系统剪贴板；当离线 `file://` 或浏览器权限限制导致剪贴板写入失败时，须自动弹出包含完整战报且已全选的回退文本框供玩家一键复制。

**跨局持久化收集式图鉴**

- R10. 图鉴须同时支持从标题页与暂停菜单打开，包含按流派分标签浏览的 87 张卡牌以及独立的“BOSS 机制”页签；单流派卡牌数量超出首屏网格时须支持清晰的滚动或分页而不得溢出 `1600×900` 舞台，未解锁条目统一显示 `？` 并隐藏具体详情。
- R11. 图鉴解锁进度须跨局本地持久化保存（无存储或权限受限时平滑回退至内存态）：卡牌在玩家首次获得、商店买下或剪掉时永久解锁，BOSS 在玩家首次进门遭遇时永久解锁；已解锁卡牌须展示攻/辅类型、行为族、各等级数值变化与 BOSS 剪卡效果，已解锁 BOSS 须展示所属层数、核心机制与 50% 临界变化。
- R12. 图鉴解锁存储须与新手指引已读存储严格分离，设置页执行“重置指引”仅清空新手指引已读状态，不得清除已解锁的卡牌与 BOSS 图鉴记录。

**低打断新手指引与分阶段交付约束**

- R13. 首次游玩的关键战斗节点（首次开局移动、首次商人出现、首次靠近传送门、首次进入第 2/3 层、首次触发狂暴）须以非阻塞顶部纸条横幅提示且不暂停走位；首次升级与首次剪卡仅在已有弹窗内嵌一句高亮提示而不额外弹出阻断遮罩，全部指引节点按节点持久化已读状态并响应设置页“重置指引”。
- R14. 全部界面与交互更新须严格沿用现有 11 色纸片剪裁视觉体系与 `1600×900` 舞台规范，严禁新增独立颜色体系、严禁在逻辑层引入硬编码玩法常量、严禁破坏单帧五阶段循环与层边界隔离。
- R15. 交付严格按 3 个独立全绿并经独立 `ce-code-review` 的递增阶段推进：阶段 1 交付 HUD 悬停实数/召唤冷却、剪卡明细、暂停摘要与设置开关接线；阶段 2 交付多入口伤害构成面板、统计补全与增强结算/一键复制战报；阶段 3 交付跨局持久化收集式图鉴与低打断新手指引系统。

```mermaid
flowchart LR
  RunState["对局状态与统计 (cardStates / damageRecord / telemetry / seed)"] --> HUD["HUD 悬停实数 & 召唤冷却"]
  RunState --> Pause["暂停摘要 & 剪卡流派明细"]
  RunState --> DmgPanel["伤害构成面板 (暂停 / 结算 / 战斗 Tab)"]
  RunState --> Report["增强结算页 & 一键复制中文战报 (含离线回退)"]
  Prefs["Prefs 偏好存储 (screenShake / damageNumbers / seenGuides)"] --> RenderFX["战场渲染开关 & 低打断新手指引"]
  CodexStore["独立图鉴持久存储 (seenCards / seenBosses)"] --> Codex["收集式图鉴 (标题页 / 暂停页 · 卡牌 + BOSS)"]
```

### Key Flows

- F1. 战斗中实时读数与 `Tab` 快捷查伤流
  - **Trigger:** 玩家在战斗中将指针移至 HUD 卡槽、召唤物进入冷却，或按下 `Tab` 键查看伤害构成。
  - **Steps:** 悬停卡槽即时读取当前加成并呈现实际计算数值，冷却中召唤槽显示剩余再部署倒计时 → 正常战斗中按 `Tab` 暂停画面并展开按有效伤害降序排列的伤害构成面板（含主力高亮、封存标、占比与过量伤害）→ 再次按 `Tab` 或 `Esc` 关闭面板并无缝恢复战斗；若当前已打开选卡、商店或传送门确认等弹窗，按 `Tab` 不触发叠加。
  - **Outcome:** 玩家无需记忆静态公式或中断节奏，即可在局内精准判断主力输出与召唤空窗。
  - **Covered by:** R1, R2, R5, R6, R7

- F2. 结算复盘与离线一键复制战报流
  - **Trigger:** 玩家通关第 3 层或阵亡进入结算页。
  - **Steps:** 结算页聚合本局完整统计与剪卡/BOSS 时长 → 玩家可点击“查看伤害”打开本局伤害构成面板，或点击“一键复制战报”生成易读中文纯文本摘要 → 优先调用系统剪贴板并提示“已复制”；若在 `file://` 或受限环境下写入失败，自动展开已全选文本的回退框供玩家直接 `Ctrl+C` / `Cmd+C` 复制。
  - **Outcome:** 朋友在任意离线单文件环境下都能零门槛复制完整可读战报发回反馈。
  - **Covered by:** R6, R7, R8, R9

- F3. 跨局收集式图鉴解锁与查阅流
  - **Trigger:** 玩家在对局中首次获得/买下/剪掉某张卡，或首次进门遭遇某层 BOSS，随后在标题页或暂停菜单打开图鉴。
  - **Steps:** 触发解锁瞬间立即写入独立于指引的本地图鉴存储 → 打开图鉴默认展示已解锁条目图标与名称、未解锁条目保持 `？` → 切换流派标签或“BOSS 机制”页签（多卡支持滚动/分页），选中已解锁条目即可查阅各等级数值变化、BOSS 剪卡效果或 50% 临界机制；在设置页点击“重置指引”后再次打开图鉴，已解锁条目完整保留。
  - **Outcome:** 形成跨局持续积累的收集反馈，同时支持随时复盘已遭遇的卡牌与 BOSS 机制。
  - **Covered by:** R10, R11, R12

- F4. 低打断新手指引与指引重置流
  - **Trigger:** 新玩家首次开局进入战斗并依次经历升级、剪卡、商人、传送门、过层与狂暴等节点，或在设置页点击“重置指引”。
  - **Steps:** 战斗内各首次节点在顶部弹出短时非阻塞纸条横幅并立即标记该节点已读 → 首次打开升级/剪卡弹窗时在既有面板内嵌一句高亮提示而不额外弹遮罩 → 同一节点后续对局不再重复打扰；若玩家在设置页点击“重置指引”，所有指引节点恢复未读并可在下一局重新触发。
  - **Outcome:** 新手无门槛理解核心规则与剪卡代价，老玩家全程不被重复弹窗打断。
  - **Covered by:** R3, R4, R12, R13

### Acceptance Examples

- AE1. HUD 悬停实时数值与召唤再部署冷却
  - **Covers:** R1, R2
  - **Given:** 玩家持有 1 张攻击卡、1 张提升伤害或攻速的辅助卡，以及 1 张刚触发冷却的召唤卡。
  - **When:** 将指针悬停到该攻击卡槽并观察召唤卡槽直至其冷却归零。
  - **Then:** 悬停浮层显示的伤害/频率为计入辅助加成后的实际生效数值而非原始静态文案；召唤卡槽在冷却期间可见剩余倒计时/进度，归零后恢复常态。

- AE2. 设置页震屏与伤害数字开关真实生效
  - **Covers:** R4
  - **Given:** 玩家在设置面板关闭“震屏”与“伤害数字”并保存。
  - **When:** 返回战斗触发暴击、受击或 BOSS 阶段爆发，随后刷新页面重新进入对局。
  - **Then:** 关闭期间战场不产生镜头震动且不绘制伤害数字，偏好在刷新后保持关闭；重新开启后立即恢复震屏与伤害数字。

- AE3. 战斗中 `Tab` 呼出伤害面板与模态防穿透
  - **Covers:** R5, R6, R7
  - **Given:** 玩家已造成多种来源伤害（含至少 1 张已归 BOSS 的封存卡）。
  - **When:** 正常战斗时按 `Tab` 打开伤害面板再按 `Tab` 关闭；随后触发升级选卡弹窗并在弹窗打开时按 `Tab`。
  - **Then:** 正常战斗按 `Tab` 暂停战斗并展示按有效伤害降序排列的完整来源（首位高亮、封存卡带标记、含占比与过量伤害），再按关闭恢复战斗；选卡弹窗开启时按 `Tab` 不叠加打开伤害面板。

- AE4. 剪卡流派精华明细、未持有提示与暂停页摘要
  - **Covers:** R3
  - **Given:** 玩家进入升级剪卡流程，分别选择一张未持有卡与一张已持有卡，并在战斗中打开暂停菜单。
  - **When:** 预览剪卡奖励与确认提示，以及查看暂停菜单。
  - **Then:** 剪卡界面明确列出对应流派精华的属性名与具体数值；未持有卡在确认前显式说明“不会获得此卡并移出本局卡池”；暂停菜单清晰列出当前攻/辅持卡、已归 BOSS 剪卡与当前最高伤害卡。

- AE5. 增强结算页与剪贴板失败自动回退
  - **Covers:** R7, R8, R9
  - **Given:** 玩家完成一局含剪卡与狂暴记录的战斗进入结算页，且浏览器剪贴板写入接口模拟抛出权限拒绝异常。
  - **When:** 检查结算页字段并点击“一键复制战报”。
  - **Then:** 结算页完整展示姿态、主副流派、每层/BOSS 时长、狂暴标记、持卡、剪卡、总伤承伤与版本/种子；点击复制后自动弹出包含同一份易读中文纯文本且已全选的回退文本框，无报错崩溃。

- AE6. 收集式图鉴持久化解锁与重置指引隔离
  - **Covers:** R10, R11, R12
  - **Given:** 全新本地存储下玩家仅在第一局中获得 1 张卡并遭遇第 1 层 BOSS，未遇到其余卡牌与 BOSS。
  - **When:** 刷新页面后从标题页打开图鉴检查卡牌与 BOSS 页签，随后在设置页点击“重置指引”再重新打开图鉴。
  - **Then:** 已获得的 1 张卡与第 1 层 BOSS 保持解锁并展示完整分级数值/机制详情，其余未遭遇条目显示 `？` 且隐藏详情；网格超屏流派可顺畅翻页/滚动不溢出舞台；执行“重置指引”后图鉴解锁进度保持不变。

- AE7. 低打断新手指引触发、持久化与重置
  - **Covers:** R13
  - **Given:** 玩家在全新本地存储下开启第一局游戏。
  - **When:** 依次完成开局移动、首次升级、首次剪卡、首次见商人、首次靠近传送门，并在设置页点击“重置指引”后开新局。
  - **Then:** 战斗内节点仅在顶部展示非阻塞纸条横幅且不中断移动；首次升级与剪卡在原弹窗内嵌提示不额外弹遮罩；同一节点不再重复出现，重置指引后恢复触发。

### Success Criteria

- 全部 6 块范围（HUD 实时可读性、设置开关接线、剪卡/暂停摘要、多入口伤害构成面板、增强结算与离线复制战报、跨局收集式图鉴与低打断新手指引）均具备自动化单元或 E2E 回归断言，补齐此前空白的 UI/统计测试覆盖。
- 3 个交付阶段各自独立全绿通过类型检查、单元测试、单文件构建与层边界检查，并逐段通过独立 `ce-code-review`。
- 在 `1600×900` 标准舞台下（含单文件离线打开场景），所有新增与扩展面板严格沿用既有 11 色纸片风、无文本溢出或舞台裁切，剪贴板受限时回退复制链路实测可用。

### Scope Boundaries

- **Deferred for later:** Area D（11 种召唤专属剪纸美术视觉与 2000 怪合批渲染 / Mac 流畅度压测）、Area E（双姿态全卡平衡校准与发给朋友的单文件最终打包），详见 *How This Work Fits Together*。
- **Outside this requirements scope:** 成就系统、跨设备云存档、面向脚本解析的战报 JSON 原始块、新增独立颜色体系，以及改动冻结的 87 张卡牌名册身份（`data/card_roster.json`）。

### Dependencies / Assumptions

- **主干前置依赖:** 基于已完成 Area A 与 Area B 的干净主干 `79d8d08`，复用既有 `showDamage` / `showCodex` / `showSheet` / `banner` 组件、`run.damageRecord` 与 `run.telemetry`、`CardState.redeployLeft`/`redeployTotal`、`Prefs` 存储与回退机制，以及 Area B 落地并对齐的三位 BOSS 机制数据。
- **已核实前置注意点:** 经实时代码核查，`src/game/combat/record.ts` 当前固定 32 槽上限、`LayerTelemetry.frenzied` 从未写入、`Run` 未留存初始 `seed`、`cutsHistory` 目前写在应用层而非规则层、`showCodex` 6 列网格无滚动/分页且 `screenShake`/`damageNumbers` 未传入渲染层——规划阶段须一并收口这些具体缺口。
- **默认假设:** 战报中的版本号沿用 `package.json` 或现有构建注入的版本字段，不引入新发布流程；单文件构建与发布打包仍归 Area E。

### Outstanding Questions

- **Resolve Before Planning:** 无。
- **Deferred to Planning（均已在本计划收口）:**
  - HUD 持卡悬停实时数值的统一计算视图映射 → KTD1、KTD2、KTD3。
  - 伤害归因表突破 32 槽或按 `cardId` 聚合的数据结构 → KTD7、KTD8。
  - 图鉴独立存储键、翻页交互与“BOSS 机制”文案来源 → KTD11、KTD12。
  - 新手指引节点清单、文案与触发防抖规则 → KTD13。
  - 3 个交付阶段的实现单元与测试清单 → KTD14 与 *Implementation Units*。

### Sources / Research

- `docs/brainstorms/2026-12-06-demo-feedback-organized.md`（F11、F12、F16–F20、F31–F35 朋友试玩反馈）
- `docs/brainstorms/not-old-not-new/2026-12-06-six-schools-content-baseline-requirements.md`（R14、R17、R42–R57 剪卡提示、战报、悬停数值、图鉴与冷却基线）
- `docs/plans/2026-12-06-0129-feat-first-friend-playtest-plan.md`（R18、R19、R21、R22、R25、R27 扩展界面与战报复制基线）
- `docs/brainstorms/2026-12-07-boss-encounters-and-cut-prototypes-requirements.md`（Area A–E 全局关系与 Area B 交付基线）
- `src/ui/screens/hud.ts`、`src/ui/screens/panels.ts`、`src/ui/screens/sheets.ts`、`src/ui/screens/cards.ts`、`src/ui/ui.css`、`src/ui/paper.ts`
- `src/app/game-app.ts`、`src/app/hud-view.ts`、`src/platform/storage.ts`、`src/platform/index.ts`
- `src/game/world/contracts.ts`、`src/game/world/run.ts`、`src/game/combat/record.ts`、`src/game/cards/summon.ts`
- `src/render/stage.ts`、`src/render/fx/camera.ts`、`src/render/fx/numbers.ts`、`src/render/fx/events.ts`

---

## Planning Contract

**Product Contract preservation:** Product Contract unchanged (see origin: `docs/brainstorms/2026-12-08-extended-ui-and-run-readability-requirements.md`)。唯一编辑是把 *Outstanding Questions* 的 Deferred 项指向对应 KTD。

### Baseline Facts（规划时读码所得）

**HUD 与应用层**

- BF1. `src/ui/screens/hud.ts` 的 `SlotView` 只有 `name, level, shape, sealed, detail`。`drawSlots` 在 `JSON.stringify([view.attack, view.support])` 变化时重建全部槽位。把实时数值或倒计时放进该键，会每帧重建并毁掉悬停。
- BF2. 攻击行 x=420、辅助行 x=880、y=822、间距 50。列表为持有 + 封存 + 空位（6 − 持有数），攻击卡封存多张后会压到辅助行。
- BF3. `src/app/game-app.ts` 的 `slots(kind)` 传 `detail: s.card.text`（静态卡面）。
- BF4. `settingsView()`/`changeSetting()` 只对 `screenShake`、`damageNumbers` 调 `savePrefs`，未传给渲染层。`resetSeenGuides()` 已接线，但全仓库没有任何指引触发点。
- BF5. `pauseSheet()` 按钮为 `['继续','图鉴','设置','结束这一局']`，行为姿态/层级/存活时间；`pauseGame()` 按 `pick.button` 下标分发。
- BF6. `endRun()` 用 `showSheet`，只有姿态/等级/击杀三行。标题为 `<BOSS 名>倒下了` 或“这一局先到这里”。
- BF7. `seed = seedFrom(SEED)` 在页面加载时只算一次，同一页面会话内每局种子相同。开机时的 `run = createRun(...)` 只是占位对象。
- BF8. `BUILD = import.meta.env.VITE_BUILD_LABEL || 'dev'`（`src/app/game-app.ts`）。
- BF9. `levelUp()` 里剪卡后由 app 层向 `run.telemetry.cutsHistory` push，再 `run.events.push(EVT_CUT, …)`。
- BF10. `src/app/offers.ts` 持有 `SCHOOL`、`PROTOTYPE`、`STAT` 中文表与 `changes()`、`offerViews()`、`cardShape()`。

**界面组件**

- BF11. `src/ui/screens/cards.ts` 只对**已持有**卡弹确认框，未持有卡点击即剪。已持有卡确认框写着“你得到：{view.reward}”，而 `sealOwnedCard` 实际不给任何奖励，属现存文案错误。
- BF12. `src/ui/screens/panels.ts`：私有 `panel()` 只监听 Escape；`showDamage` 只画 `rows.slice(0, 11)`；`showCodex` 为 6 列网格（142×108，起点 (120,240)，步距 158×122），无分页。
- BF13. 各流派卡数：precision 12、barrage 12、melee 11、guard 12、element 12、summon 12、functional 16，合计 87。
- BF14. `src/ui/screens/sheets.ts`：`showSheet` 每行单行高 44；`banner()` 是 2.4 秒后自删除、无排队的一次性元素。`showDamage` 与 `banner` 目前只有 `src/devtools/gallery/main.ts` 使用。
- BF15. `src/platform/keyboard.ts` 不对 Tab 调 `preventDefault`。`src/ui/ui.css` 的 `.ui-stage` 设了 `user-select: none`，`.pp` 为 `pointer-events: none`。

**规则层**

- BF16. `src/game/combat/record.ts` 的 `DamageRecord` 是三条定长数组；`createRun` 用 `makeRecord(32)`；`damageEnemy`（`src/game/combat/routing.ts`）对 `sourceSlot >= length` 静默丢弃统计。
- BF17. `CardState` 创建后不移除（封存卡保留状态并继续工作），故当前 `source` 唯一。
- BF18. `src/game/loot/pickups.ts` 的 `applyBomb` 直接改 `e.hp`，绕过 `damageEnemy`，不进统计。`src/game/enemies/ai.ts` 的自爆怪 `e.hp = 0` 是敌人自毁，不属玩家伤害。
- BF19. `Run` 不保存 `seed`（只在 `RunOptions` 上）。`LayerTelemetry.frenzied` 无写入点。
- BF20. `rageMultipliers`（`src/game/layers/spawner.ts`）在层内时间超过曲线末点后进入狂暴。
- BF21. `sealOwnedCard`、`sealUnownedCard`（`src/game/cut/cut.ts`）不写 `cutsHistory`。`tests/unit/game/cut.test.ts` 的 `makeRun()` 没有卡表。
- BF22. 运行时数值链：`resolveRow`、`resonanceStacks`、`makeShooter`（`src/game/cards/runtime.ts`）→ `cardBonuses` + `applyEssenceBonuses` + `shotDamage`（`src/game/cards/bonuses.ts`）→ `heroAttackClockScale`（`src/game/combat/debuffs.ts`）。`stepRunCards` 与 `refreshRunStats` 各自重复拼装 bonuses。
- BF23. 召唤伤害走 `src/game/summons/engine.ts` 的私有 `summonDamage`（叠层固定 0、无暴击）。召唤卡冷却记在 `redeployTotal`/`redeployLeft`（卡牌时钟秒）。
- BF24. 召唤流派精华在 `applyEssenceBonuses` 里加到 `bonus.damage`（全部伤害），与 `data/constants.json` 的键名 `summon_damage` 字面不一致。`grantEssence` 会把无精华的流派（如 functional）转到角色主流派。
- BF25. 死亡来源由 `queueHeroHit` 记录 `kind` 与可选 `sourceId`。kind 有 `enemy_contact, enemy_shot, enemy_zone, bomber, boss_contact, boss_hazard, boss_dash, boss_cut, boss_trigger, boss_retaliate, boss_summon`。

**数据、守卫与测试**

- BF26. `data/bosses.json` 没有任何说明文案；`readBosses`（`src/content/bosses.ts`）返回显式字段表，新增键必须在此解析。
- BF27. `tools/boundaries.mjs` 只导出 `checkImports`，无命令行入口，经 `tests/unit/architecture/boundaries.test.ts` 执行。`src/game` 对 `src/content` 只能 `import type`。
- BF28. `tests/unit/game/full-pool.test.ts` 检查 `Covers AE1.`–`AE6.` 标记；Area C 测试须用 `Covers C-AEn.` 避免混淆。
- BF29. `tests/unit/game/{damage,bullets,card-effects,run}.test.ts` 直接按下标读 `run.damageRecord.effective[i]` / `hits[i]`。
- BF30. `tests/integration/boot.spec.ts` 在标题页用 `locator('.screen button')`（严格模式，仅允许一个）；`playthrough.spec.ts` 依赖“暂停 → 图鉴 → 追踪剑 → Escape → 设置”“这一局先到这里”“回到标题”“行脚商人”“回血”“离开”。
- BF31. `production/qa/evidence/` 已有旧区域的 `m1-*`、`m2-*`、`m3-*` 截图。

### Key Technical Decisions

**KTD1. 实时读数由规则层纯函数产出，复用结算同一条数值链**（Governs R1, R14；Resolves Deferred 1）

- 新建 `src/game/cards/readout.ts`，导出 `cardReadout(run, state): CardReadout`。
- `CardReadout = { cardId, template, metrics: Metric[], cooldown?: { left: number; ratio: number } }`；`Metric = { key: string; value: number; unit: UnitKey }`。只返回键与数字，不含中文。
- 从 `refreshRunStats` 与 `stepRunCards` 抽出 `currentBonuses(run)`（放 `src/game/world/run.ts` 或 `src/game/cards/bonuses.ts`，取不产生循环依赖者），三处共用。
- `summonDamage` 改为导出；readout 不得复写任何公式。
- 纯读取：不推进 RNG、不改 `CardState`、不推事件。

**KTD2. 各行为族的展示指标**（Governs R1；Resolves Deferred 1）

| 模板 | 指标（实际生效值） |
|---|---|
| projectile | 单发伤害（护甲前，`shotDamage` + `resonanceStacks`）、间隔、数量（`resolveRow`；起手连射 `extraNext` 时 +1）、弹速 ×(1+`projSpeed`)、射程、穿透；暴击率与暴击倍率单列 |
| area | 单次伤害、间隔、半径/射程；持续型（`isPersistentArea`）另给持续 ×(1+`durationBonus`) 与跳伤间隔（扇形 = `duration/count`，否则 `tick`）；护盾、减速、击退按行字段给出；仅由破盾反应触发的行按 KTD2 trigger 规则 |
| melee | 单次伤害、间隔、半径、扇角、击退、叠层伤害与上限、金币相关项 |
| orbit | 伤害、数量、半径/环距、同目标命中间隔、爆发周期与倍率 |
| summon | 单体伤害（`summonDamage`，0 叠层、无暴击）、数量、存续 ×(1+`durationBonus`)、再部署间隔；单位射速/攻击间隔**不**吃冷却缩减；`inheritPercent` 换算成当前继承的生命/护甲/速度 |
| trigger 与反击反应（`reactionOf`） | 触发伤害、内置冷却（按运行时缩放）、半径 |
| economy | 触发条件与金币量（×(1+`goldBonus`)）；间隔用原始秒，不吃冷却缩减 |
| passive（辅助） | 本卡当前等级贡献值 + 该属性当前合计值（含上限后） |

- 间隔 = `cooldown`（orbit 用 `hit_interval`）×(1 − `bonus.cooldown`) ÷ `heroAttackClockScale(run)`。
- 封存的持有卡走同一函数。
- `bonuses.ts` 导出 passive 的 `rowKey → Bonuses 键` 对照表，并由一致性测试锁定与 `cardBonuses` 一致。
- **硬守卫:** 87 张卡 × 5 级，每个行字段要么产出指标，要么在显式的“内部字段”清单里。以后加字段漏展示会直接红灯。

**KTD3. HUD 结构与动态内容分离**（Governs R1, R2）

- `SlotView` 以 `lines: string[]` 取代单一 `detail` 语义（保留卡面文本作首行），新增 `cooldown?: { left: number; ratio: number }`。
- 重建键只含 `name, level, shape, sealed`。数值、倒计时原地更新；悬停中的浮层原地刷新（见 `docs/solutions/` 中 HUD 原地更新经验）。
- 召唤倒计时真实秒数 = `redeployLeft ×(1 − cooldown 缩减) ÷ heroAttackClockScale`；`ratio = redeployLeft / redeployTotal`。冷却结束但暂无目标时按“常态”显示。
- 封存卡移到持有行上方第二行（约 y=736），消除攻辅重叠。不得遮挡 debuff 纸签（y=778）；实现时两者错位并用包围盒断言。
- 浮层宽约 360，高度按行数计算，底边固定、向上生长，左右夹在舞台内。
- 槽位可 Tab 无关地聚焦（`tabindex`，响应 `focus`/`blur`），满足 R1 的“悬停或聚焦”。

**KTD4. 界面文案集中为数据**（Governs R1, R3, R13, R14）

- 新建 `data/ui_text.json` 与读取器 `src/content/ui-text.ts`（缺键即抛错），经 `src/content/index.ts` 导出。
- 内容：指标名与单位、精华属性名、行为族名、死亡来源名、非卡牌伤害来源名、指引节点（M3）与指引时长/间隔（M3）。
- `src/app/offers.ts` 的 `STAT` 改读该表（单一版本）。

**KTD5. 剪卡预览显示真实结算值**（Governs R3）

- `src/game/world/run.ts` 从 `grantEssence` 抽出流派归并，新增 `essencePreview(run, school, amount) → { school, stat, gain, effective }`，`effective` 为计上限后的实际增量。
- `OfferView` 增加逐卡的 `cutLines: string[]` 与 `cuttable: boolean`（回退候选“不能被剪”不弹确认）。
- 未持有卡也弹确认框，必含原文“不会获得此卡并移出本局卡池”，并列金币与精华属性、数值。
- 已持有卡确认框改为说明不给金币/精华、效果保留（修正 BF11）。
- 召唤精华按现有行为显示为“全部伤害”（BF24）。不改玩法；把命名不一致写进 M1 交付汇报给 Huangyu。

**KTD6. 渲染开关在渲染层门控**（Governs R4）

- `Stage` 增加 `configure({ screenShake, damageNumbers })`；开机时与 `changeSetting()` 内都调用。
- 震屏关：`camera.shake()` 与 `camera.hurt()` 不累积 trauma，并清零现有 trauma；受击红边保留。
- 伤害数字关：不新增 hit/crit/elite/hurt 数字并清掉在场数字；“闪避”文字不是伤害数字，保留（AS2）。
- 为 E2E 增加只读 `Stage.stats() → { numbers: number; trauma: number }`，经 `src/hook.ts` 的 `GameHook` 可选 getter 暴露。

**KTD7. 伤害归因：可增长数组 + 来源绑定 + 按 `cardId` 聚合**（Governs R6, R7；Resolves Deferred 2）

- 保留 `effective/overkill/hits` 类型化数组（BF29 的测试不改语义）。`recordHit` 在下标超长时按倍数扩容。
- `DamageRecord` 增加 `keys: string[]`；`bindSource(record, source, cardId)` 在 `createRun`（`buildCardStates` 之后）与 `addOwnedCard` 调用。
- 增加 `bomb: { effective, overkill, hits }` 桶，`applyBomb` 记账（`effective = min(伤害, 剩余 hp)`）。不改 `applyBomb` 的结算结果。
- `routing.ts` 守卫改为“非负整数”，不再有长度上限。
- 新建 `src/game/combat/breakdown.ts`：`damageBreakdown(run) → { total, rows: [{ key, cardId?, effective, overkill, share, sealed }] }`。按 `cardId` 合并；未绑定的下标回查 `cardStates`；只含 `hits > 0`；按有效伤害降序、同值按 key；`share` 为占总有效伤害比例。
- M1 先交付聚合函数（暂停摘要要用），M2 补绑定、扩容与炸弹桶。

**KTD8. 统计字段归位**（Governs R7, R8）

- `Run.seed`：`readonly`，取自 `options.seed`。
- `spawner.ts` 导出 `isFrenzied(layer, t)`，与 `rageMultipliers` 共用同一判定；`stepRun` 仅在 `field` 阶段把当前 `LayerTelemetry.frenzied` 置真（记录阶段内写，不改顺序）。
- `cutsHistory` 的 push 移入 `sealOwnedCard`/`sealUnownedCard`；流派来源依次为 `cardStates`、`run.boss.cards`、角色流派（兼容无卡表夹具）。删除 app 层 push；`EVT_CUT` 仍由 app 发。
- 每次剪卡恰好一条记录。

**KTD9. `Tab` 与伤害面板**（Governs R5, R6）

- `render/stage.ts` 的 `Screen` 增加 `'damage'`。
- 只在 `step()` 的 `play` 分支响应：`keys.pressed('Tab')` → `keys.endStep()` → 打开 → `return`。选卡/剪卡/商店/传送门/过层都不在该分支，天然不穿透。
- 打开时暂停时钟、清零速度、`pointer.release()`，沿用 `generation` 票据防过期回调。
- `panel()` 接受关闭键列表（伤害面板为 `Escape`、`Tab`），忽略 `event.repeat`。
- 仅在战斗中（无弹窗）或伤害面板打开时对 Tab `preventDefault`，不影响其他界面的焦点切换。
- 恢复战斗时调用 `keys.endStep()`，避免残留按键立刻重开。
- 三入口：暂停按钮 `['继续','伤害构成','图鉴','设置','结束这一局']`；结算页“查看伤害”；战斗 `Tab`。暂停入口关闭后回暂停页，结算入口关闭后回结算页。
- 去掉 `slice(0, 11)`，改分页；`DamageRow` 增加 `percent`、`overkill`；首位高亮，封存行标“已归 BOSS”。

**KTD10. 战报：一个模型两种呈现 + 剪贴板回退**（Governs R8, R9）

- 新建 `src/app/report.ts`：纯函数 `buildReport(run, build, labels)` 与 `reportText(report)`。屏幕与剪贴板用同一模型，不含 JSON 块。
- 字段：结果、版本（BF8 的 `BUILD`；为 `dev` 时附 `package.json` 版本由构建注入则用之，否则原样显示）、种子、姿态、主/副流派（`run.character.school`、`run.subSchool`）、等级、升级次数（`telemetry.levelUps`）、击杀、生存时长、逐层、总有效伤害、总承伤（`telemetry.damageTaken`）、死亡来源、持卡与等级、已剪卡。
- 逐层：召唤用时 = `bossSummonedAt − enteredAt`；BOSS 时长 = `(bossClearedAt ?? run.t) − bossSummonedAt`；未召唤/未击败如实写；狂暴是/否。
- 死亡来源只在 `result === 'defeat'` 显示；`result === null` 写“主动结束”。敌人类 `sourceId` 为敌种时附 `EnemyDef.name`，BOSS 类附本层 BOSS 名。
- 结算页新建 `src/ui/screens/settlement.ts`（两栏；`showSheet` 放不下），按钮“再来一局 / 查看伤害 / 一键复制战报 / 回到标题”。保留现有标题文案。长列表分页，不溢出。
- 新建 `src/platform/clipboard.ts`：`copyText(text, getClipboard) → Promise<boolean>`，永不抛错。在点击事件内同步发起写入（保住用户激活）。
- 成功显示“已复制”；失败弹覆盖层，内含 `readonly` 的 `textarea`，全文、已聚焦全选（`user-select: text; pointer-events: auto`），Esc 或按钮关闭。

**KTD11. 图鉴独立存储与唯一解锁对账点**（Governs R11, R12；Resolves Deferred 3）

- 新建 `src/platform/codex-store.ts`：键 `cut-survivors.codex.v1`，值 `{ seenCards: string[], seenBosses: string[] }`。
- 与 `cut-survivors.prefs.v1` 完全隔离；`resetSeenGuides` 不触碰它。
- 读写全部 `try/catch`；返回内存与存储的并集，写失败不丢本会话进度；损坏 JSON 视为空。
- app 层单一函数 `syncCodex(run)`：卡 = `cardStates` 的 id ∪ `cards.sealed`；BOSS = 进入 `boss` 阶段时的 `bossDef(run).id`。
- 调用点：真实开局后（不含占位 run）、升级拿卡/剪卡后、商店购买后、进门后、每步末尾。仅在出现新 id 时写盘。

**KTD12. 图鉴界面与 BOSS 文案来源**（Governs R10, R11；Resolves Deferred 3）

- 标题页增加“图鉴”按钮，“开始游戏”保持第一个。
- 8 个页签：7 流派 + “BOSS 机制”。
- 采用**分页**（不用滚动）：每页 6×2 = 12 格，页码与上下页按钮；functional 的 16 张因此真实翻页。分页纯函数放新建 `src/ui/screens/paging.ts`（M2 创建，伤害面板与图鉴共用）。
- 未解锁：只显示 `？`，DOM 中不写名称与详情。
- 已解锁卡：攻/辅、行为族、5 级逐级数值（复用 KTD4 标签）、BOSS 剪卡效果（复用 `bossLine`）。
- BOSS 文案写进 `data/bosses.json` 每个 BOSS 的 `codex: { summary, moves: { <moveId>: text }, critical }`。`readBosses` 解析并校验：`moves ∪ critical.entry ∪ critical.moves` 的每个招式 id 都有说明。
- 所属层取 `LAYERS` 与 `def.layer`；临界比例从数据读，不在文案里另写死一份数值。
- 文案要点（须对照当前招式数据与代码核对后落笔）：
  - 断律巡狩者：十字锋线、三缺口扩张剑环；临界追加旋转 45° 的第二道十字，缺口转动。
  - 裂隙中枢：入射与折射依次结算（临界腿数增加）、停顿后撞角并缓慢折返、移动棱镜弹幕。
  - 终律核心：经纬裁决网、双螺旋判刃、引律塌缩（牵引后中心爆发）；临界一次性重排安全区并追加终段齐射。

**KTD13. 指引节点、队列与文案**（Governs R13；Resolves Deferred 4）

| 优先级 | 节点 id | 呈现 | 触发 | 初稿文案 |
|---|---|---|---|---|
| 1 | `move` | 横幅 | 首个对局进入 `play` | 用 WASD 或方向键走位，卡牌会自己出手。 |
| — | `upgrade` | 选卡窗内嵌 | 首次打开升级窗 | 挑一张带走，同名卡再拿会升级。 |
| — | `cut` | 剪卡内嵌 | 首次可剪时进入剪卡或确认 | 剪掉的卡会交给 BOSS，想清楚再下剪。 |
| 2 | `frenzy` | 横幅 | 本层 `frenzied` 变真 | 怪潮狂暴了，尽快找门。 |
| 3 | `layer3` | 横幅 | 首次进入第 3 层 | 最后一层了，留好走位的余地。 |
| 3 | `layer2` | 横幅 | 首次进入第 2 层 | 进到第二层，怪更硬了。 |
| 4 | `portal` | 横幅 | 首次靠近传送门（距离取门数据的倍数，倍数写在 `ui_text.json`） | 门里是这层的守关者，准备好再进。 |
| 5 | `merchant` | 横幅 | 商人首次预告或在场 | 商人来了，跟着箭头去看看。 |

- 移动按键说明须与 `showTitle()` 现有操作行一致；文案终稿由实现者对照实际按键校对，且不得包含 BF30 里 E2E 用作定位的字符串。
- 纯控制器 `src/app/guides.ts`：按优先级排队、按 id 去重、一次只显示一条、显示时长与间隔读数据；仅在 `play` 场景计时（弹窗期间冻结）；回标题/开新局时清空队列。
- 横幅**实际显示时**才记入 `Prefs.seenGuides`；排队未显示的不算已读。重置后控制器重新读取。
- 新建常驻、`pointer-events: none` 的纸条组件 `src/ui/screens/guide-strip.ts`，原地更新（不用会自删除的 `banner`）。位置约 y=276，避开 BOSS 牌（y 92–174）、剪卡条（y 182–234）、临界标（y 240–266）。

**KTD14. 三里程碑切分**（Governs R15；Resolves Deferred 5）

- M1 = U1–U6（R1–R4；AE1、AE2、AE4）。
- M2 = U7–U10（R5–R9；AE3、AE5）。
- M3 = U11–U14（R10–R13；AE6、AE7）。

### Assumptions

- AS1. 同一页面会话内各局种子相同（BF7）是现状，本计划只记录并展示，不改。刷新页面或换 `?seed=` 行为同今。此点在 M2 汇报中告知 Huangyu。
- AS2. “闪避”提示不受伤害数字开关控制。
- AS3. 震屏开关只管战场镜头；界面纸片的 DOM 抖动动效不受影响。
- AS4. “当前最高伤害卡”只在卡牌来源里取，不含炸弹拾取物；尚无伤害时显示“暂无”。
- AS5. 图鉴不回溯历史局；进度从 Area C 上线后开始累计。

### High-Level Technical Design

```mermaid
flowchart TD
  subgraph game
    RO["cards/readout.ts cardReadout"]
    BD["combat/breakdown.ts damageBreakdown"]
    TL["telemetry: seed / frenzied / cutsHistory"]
  end
  subgraph content
    TXT["ui-text.ts ← data/ui_text.json"]
    BOSS["bosses.ts ← data/bosses.json codex"]
  end
  subgraph platform
    PREF["storage.ts prefs.v1"]
    CDX["codex-store.ts codex.v1"]
    CLIP["clipboard.ts"]
  end
  subgraph app
    APP["game-app.ts"]
    REP["report.ts"]
    GUI["guides.ts"]
  end
  RO --> APP
  BD --> APP
  BD --> REP
  TL --> REP
  TXT --> APP
  BOSS --> APP
  PREF --> GUI
  CDX --> APP
  APP --> REP --> CLIP
  APP --> UI["ui/screens"]
  APP --> RENDER["render Stage.configure"]
```

层方向不变：`game` 不引 `content` 的值；`ui` 不引 `app`/`platform`，一切经 app 注入。

---

## Implementation Units

### Unit Index

| ID | 里程碑 | 标题 | 主要文件 | 依赖 |
|---|---|---|---|---|
| U1 | M1 | 界面文案数据化 | `data/ui_text.json`、`src/content/ui-text.ts` | — |
| U2 | M1 | 实时读数与伤害聚合 | `src/game/cards/readout.ts`、`src/game/combat/breakdown.ts` | — |
| U3 | M1 | HUD 悬停实数、召唤冷却、封存行 | `src/ui/screens/hud.ts` | U1, U2 |
| U4 | M1 | 剪卡预览与确认 | `src/ui/screens/cards.ts`、`src/app/offers.ts` | U1 |
| U5 | M1 | 暂停页构筑摘要 | `src/ui/screens/sheets.ts`、`src/app/game-app.ts` | U2 |
| U6 | M1 | 震屏与伤害数字接线 | `src/render/stage.ts`、`src/render/fx/*` | — |
| U7 | M2 | 归因与统计补全 | `src/game/combat/record.ts` 等 | M1 |
| U8 | M2 | 伤害面板与 `Tab` | `src/ui/screens/panels.ts` | U7 |
| U9 | M2 | 战报模型与结算页 | `src/app/report.ts`、`src/ui/screens/settlement.ts` | U7, U8 |
| U10 | M2 | 复制与回退框 | `src/platform/clipboard.ts` | U9 |
| U11 | M3 | 图鉴存储与解锁 | `src/platform/codex-store.ts` | M2 |
| U12 | M3 | 图鉴界面与 BOSS 页签 | `panels.ts`、`data/bosses.json` | U11 |
| U13 | M3 | 新手指引 | `src/app/guides.ts` | U1 |
| U14 | M3 | 收口回归与证据 | `tests/integration/` | U11–U13 |

### 通用约定

- Owner：第三方开发 AI（`ce-work`）；审查：Claude Code（只读 `ce-code-review`）。
- 测试先行；每个缺陷类回归须先看到失败。不得 `skip`/`only`。
- 新测试标题带 `Covers C-AEn.`。
- 跨模块只经 `src/<mod>/index.ts` 引入；公开 API 写文档注释。
- 不按卡牌 id 分支；`src/game` 不写玩法字面量；颜色只取 `core` 调色板。
- 接口变更同步更新 `src/devtools/gallery/main.ts`。
- 每个 UI 单元在 `production/qa/evidence/` 留 `c-m{n}-*.png`。

### M1

#### U1. 界面文案数据化

- **Goal:** 指标名、单位、精华属性名、行为族名集中为数据。**Covers:** R1, R3, R14。**Dependencies:** 无。
- **Files:** create `data/ui_text.json`、`src/content/ui-text.ts`、`tests/unit/content/ui-text.test.ts`；modify `src/content/index.ts`、`src/app/offers.ts`。
- **Contract:** `UI_TEXT`（类型化）与 `readUiText(raw)`；缺键抛错。
- **Tests:** 缺键/类型错抛错；KTD2 用到的每个指标键与单位键都有标签；`offerViews` 输出的数值标签与改前一致。
- **Verification:** `npm run typecheck && npm run test:unit`。

#### U2. 实时读数与伤害聚合

- **Goal:** 纯函数给出每张持有卡的实际数值与伤害排行。**Covers:** R1, R2, R3。**Dependencies:** 无。
- **Files:** create `src/game/cards/readout.ts`、`src/game/combat/breakdown.ts`、`tests/unit/game/readout.test.ts`、`tests/unit/game/breakdown.test.ts`；modify `src/game/cards/bonuses.ts`、`src/game/cards/runtime.ts`、`src/game/world/run.ts`、`src/game/summons/engine.ts`、`src/game/cards/index.ts`、`src/game/index.ts`。
- **Contract:** `cardReadout`、`currentBonuses`、`damageBreakdown`（KTD1、KTD2、KTD7）。
- **Tests:**
  - 带伤害与冷却辅助卡时，跑真实 `stepRun`，敌人实际掉血与开火间隔等于 readout 值换算护甲后的结果（projectile、area、melee、orbit、summon 各一）。
  - 召唤精华、`heroAttackClockScale` 减速 debuff 下数值随之变化。
  - economy 间隔不吃冷却缩减。
  - 87×5 字段覆盖守卫；passive 对照表一致性。
  - 调用 readout 前后 RNG 序列与 `CardState` 不变。
  - 现有战斗测试零修改通过（抽取 `currentBonuses` 不改行为）。

#### U3. HUD 悬停实数、召唤冷却、封存行

- **Goal:** 悬停/聚焦看实数，召唤槽看冷却。**Covers:** R1, R2；F1；AE1。**Dependencies:** U1, U2。
- **Files:** modify `src/ui/screens/hud.ts`、`src/app/hud-view.ts`、`src/app/game-app.ts`、`src/ui/ui.css`、`src/devtools/gallery/main.ts`、`tests/unit/ui/hud-boss.test.ts`（仅适配接口）；create `tests/unit/ui/hud-slots.test.ts`。
- **Design:** KTD3。格式化函数放 `src/app/hud-view.ts`（`slotLines(readout, labels)`）。
- **Tests:** 数值变化时槽位 DOM 节点引用不变且文字更新；悬停中浮层原地刷新；冷却出现、递减、归零后移除；6 持有 + 6 封存时两行与辅助区包围盒不相交；封存卡有读数。
- **E2E:** C-AE1（见矩阵）。

#### U4. 剪卡预览与确认

- **Goal:** 剪前看清得失。**Covers:** R3；AE4。**Dependencies:** U1。
- **Files:** modify `src/game/world/run.ts`（`essencePreview`）、`src/game/index.ts`、`src/app/offers.ts`、`src/app/game-app.ts`、`src/ui/screens/cards.ts`、`src/devtools/gallery/main.ts`；create `tests/unit/game/essence-preview.test.ts`、`tests/unit/app/offers-cut.test.ts`。
- **Design:** KTD5。取消确认须回到剪卡状态且剪刀数不变。数字键与鼠标走同一确认路径。
- **Tests:** 对每个流派，`essencePreview` 与执行 `sealUnownedCard` 前后实际属性差一致（含 functional 归并与冷却上限）；已持有卡文案不出现金币/精华奖励；回退候选无确认。

#### U5. 暂停页构筑摘要

- **Goal:** 暂停即看构筑。**Covers:** R3；AE4。**Dependencies:** U2。
- **Files:** modify `src/ui/screens/sheets.ts`（行值支持 `\n`，面板高度按行数）、`src/app/game-app.ts`；create `tests/unit/app/pause-summary.test.ts`（摘要纯函数放 `src/app/hud-view.ts`）。
- **Design:** 新增“攻击卡 / 辅助卡 / 已归 BOSS / 最高伤害”。每行条目数由纯分行函数控制；满持卡 + 多张封存仍须在按钮（y=780）之上，超出时缩略为“等 N 张”。
- **Tests:** 空、满、多封存三种输入；最高伤害取聚合首位卡牌。

#### U6. 震屏与伤害数字接线

- **Goal:** 开关真实生效。**Covers:** R4；AE2。**Dependencies:** 无。
- **Files:** modify `src/render/stage.ts`、`src/render/fx/camera.ts`、`src/render/fx/numbers.ts`、`src/render/fx/stage.ts`、`src/render/index.ts`、`src/hook.ts`、`src/app/game-app.ts`、`tests/unit/render/layers.test.ts`。
- **Design:** KTD6。门控只在 camera/numbers 内部，`events.ts` 调用点不散落判断。
- **Tests:** 关闭后 `dispatchEvents` 喂入暴击/受击/爆炸事件，数字数为 0、trauma 为 0、红边仍触发；重开立即恢复；偏好经 `createPrefsStore` 往返。
- **E2E:** C-AE2。

### M2

#### U7. 归因与统计补全

- **Goal:** 不丢任何来源，补 `seed`/`frenzied`/`cutsHistory`。**Covers:** R6, R7。**Dependencies:** M1。
- **Files:** modify `src/game/combat/record.ts`、`combat/routing.ts`、`combat/breakdown.ts`、`loot/pickups.ts`、`world/run.ts`、`cards/runtime.ts`、`layers/spawner.ts`、`cut/cut.ts`、`game/index.ts`、`src/app/game-app.ts`（删除 push）；create `tests/unit/game/attribution.test.ts`、`tests/unit/game/run-telemetry.test.ts`。
- **Design:** KTD7、KTD8。
- **Tests（走真实 `stepRun`）:**
  - 超过 32 个来源时第 33 个以后仍有统计。
  - 起始武器与封存卡各自成行、剪后继续累计。
  - 炸弹伤害进桶，敌人 hp 结果与改前一致。
  - 总有效伤害等于各行之和。
  - `run.seed` 等于传入值。
  - 越过曲线末点 `frenzied` 为真，之前为假，BOSS 阶段不新置，换层后新层独立。
  - 两种剪法各恰好一条 `cutsHistory`；`cut.test.ts` 现有用例通过。

#### U8. 伤害面板与 `Tab`

- **Goal:** 三入口查伤。**Covers:** R5, R6；F1；AE3。**Dependencies:** U7。
- **Files:** create `src/ui/screens/paging.ts`、`tests/unit/ui/paging.test.ts`、`tests/unit/ui/damage-panel.test.ts`；modify `src/ui/screens/panels.ts`、`src/ui/index.ts`、`src/render/stage.ts`、`src/app/game-app.ts`、`src/devtools/gallery/main.ts`。
- **Design:** KTD9。零伤害时显示空态。
- **Tests:** 分页边界（0、整页、整页+1）；超 11 行可翻到末行；首位高亮、封存标记、百分比与过量显示；`Tab` repeat 忽略。
- **E2E:** C-AE3，且更新暂停按钮相关用例。

#### U9. 战报模型与结算页

- **Goal:** 结算页完整战绩。**Covers:** R7, R8；F2；AE5。**Dependencies:** U7, U8。
- **Files:** create `src/app/report.ts`、`src/ui/screens/settlement.ts`、`tests/unit/app/report.test.ts`、`tests/unit/ui/settlement.test.ts`；modify `data/ui_text.json`、`src/content/ui-text.ts`、`src/ui/index.ts`、`src/app/game-app.ts`、`src/devtools/gallery/main.ts`。
- **Design:** KTD10。“再来一局”“回到标题”行为不变；“查看伤害”关闭后回到结算页。
- **Tests:** 胜利、败北、主动结束三态；未召唤与召唤未击败两种层；全部 11 种死亡 kind 有中文名（守卫测试从清单遍历）；`reportText` 含 R8 每一项且不含 `{`；最大构筑（12 持卡 + 多剪卡）不溢出。

#### U10. 复制与回退框

- **Goal:** 任何环境都能拿到战报。**Covers:** R9；F2；AE5。**Dependencies:** U9。
- **Files:** create `src/platform/clipboard.ts`、`tests/unit/platform/clipboard.test.ts`；modify `src/platform/index.ts`、`src/ui/screens/settlement.ts`、`src/ui/ui.css`、`src/app/game-app.ts`。
- **Tests:** 成功、reject、无 `clipboard`、getter 抛错、`writeText` 同步抛错——均返回布尔且不抛。
- **E2E:** C-AE5（`addInitScript` 让 `writeText` 以 `NotAllowedError` 拒绝）；另一条授权成功路径断言“已复制”。

### M3

#### U11. 图鉴存储与解锁

- **Goal:** 跨局持久化解锁。**Covers:** R11, R12；F3；AE6。**Dependencies:** M2。
- **Files:** create `src/platform/codex-store.ts`、`tests/unit/platform/codex-store.test.ts`、`tests/unit/app/codex-sync.test.ts`、`src/app/codex.ts`（`seenFromRun(run)` 纯函数与条目视图）；modify `src/platform/index.ts`、`src/app/game-app.ts`。
- **Contract:** `createCodexStore(storage: () => Storage | undefined) → { load(), unlock({cards, bosses}) }`。
- **Tests:** 键隔离；重置指引后不变；无存储/读抛错/写抛错/损坏 JSON；仅新 id 触发写；拿、买、剪（含未持有剪）、进门四种解锁；仅出现在候选里的卡不解锁；占位 run 不解锁。

#### U12. 图鉴界面与 BOSS 页签

- **Goal:** 标题与暂停都能查阅。**Covers:** R10, R11；AE6。**Dependencies:** U11。
- **Files:** modify `data/bosses.json`（仅加 `codex`）、`src/content/bosses.ts`、`src/ui/screens/panels.ts`、`src/app/codex.ts`、`src/app/game-app.ts`、`src/devtools/gallery/main.ts`、`tests/unit/content/boss-data.test.ts`、`tests/integration/boot.spec.ts`（标题页定位改为按名称）；create `tests/unit/ui/codex.test.ts`。
- **Design:** KTD12。切页签回第 1 页；关闭后回来源页。
- **Tests:** 招式缺说明时 `readBosses` 抛错；除 `codex` 外 BOSS 数值解析结果不变；functional 有第 2 页；锁定条目 DOM 无名称；解锁卡 5 级数值齐全；最长详情不超出详情栏。

#### U13. 新手指引

- **Goal:** 首次节点低打断提示。**Covers:** R13, R12；F4；AE7。**Dependencies:** U1。
- **Files:** create `src/app/guides.ts`、`src/ui/screens/guide-strip.ts`、`tests/unit/app/guides.test.ts`；modify `data/ui_text.json`、`src/content/ui-text.ts`、`src/ui/index.ts`、`src/ui/screens/cards.ts`（内嵌提示）、`src/app/game-app.ts`。
- **Contract:** `createGuides({ nodes, seen: () => string[], markSeen }) → { trigger(id), tick(dt), current(), clear() }`。
- **Tests:** 同帧触发多条按优先级依次显示、无覆盖无丢失；去重；仅显示时标记；暂停期间不计时；重置后再触发；横幅 `pointer-events: none` 且显示时英雄位置持续变化。

#### U14. 收口回归与证据

- **Goal:** AE1–AE7 端到端全绿、截图齐备。**Covers:** R14, R15。**Dependencies:** U11–U13。
- **Files:** create `tests/integration/readability.spec.ts`（M1 起建立，M2/M3 追加）；modify `tests/integration/playthrough.spec.ts`。
- **Verification:** 见 *Verification Contract*。本单元的断言分摊进各里程碑，M3 只做总回归。

---

## Verification Contract

### 每个里程碑的门禁（M1、M2、M3 各跑一遍，全部为阻断）

| 顺序 | 命令 | 通过标准 |
|---|---|---|
| 1 | `npm run typecheck` | 两份 tsconfig 零错误 |
| 2 | `npm run test:unit` | 全绿、无 skip |
| 3 | `npx vitest run tests/unit/architecture/boundaries.test.ts` | `tools/boundaries.mjs` 层边界零违规 |
| 4 | `npx vitest run tests/unit/tools` | 无硬编码常量、无跳过、文档结构全绿 |
| 5 | `npm run build:single` | 产出 `dist-single/index.html` |
| 6 | `npm run test:e2e` | Playwright 全绿 |

`tools/boundaries.mjs` 没有命令行入口，直接 `node` 运行不做任何检查，须用第 3 行。

### 端到端断言矩阵

入口统一为 `dist-single/index.html?manual=1&seed=7&scene=…`，用 `window.game` 的 `press/hold/step` 驱动。断言真实状态、HP 或 DOM，不只断言中间结构。需要特定构筑时用现有 hook 与按键流程达成；若必须加测试用入口，只在 `src/hook.ts` 加 `manual=1` 下生效的最小接口。

| AE | 里程碑 | 步骤 | 必须断言 |
|---|---|---|---|
| C-AE1 | M1 | 持攻击卡、增伤/攻速辅助、召唤卡；悬停；步进到冷却结束 | 浮层数值 ≠ 卡面基础值且等于实际结算（敌人掉血对得上）；倒计时递减并消失；悬停节点未被重建 |
| C-AE2 | M1 | 关两个开关 → 触发受击/暴击 → 刷新 → 再开 | `stats()` 数字 0、trauma 0；刷新后仍关；开启后两者非零 |
| C-AE3 | M2 | 造成多源伤害并封存 1 张；`Tab` 开关；升级窗内按 `Tab` | 打开时 `run.t` 不前进；行按有效伤害降序、首位高亮、封存标、占比与过量；关闭后时间继续；弹窗内无伤害面板 |
| C-AE4 | M1 | 剪未持有卡、剪已持有卡、暂停 | 确认框含“不会获得此卡并移出本局卡池”、属性名与数值，属性实际增量一致；取消不消耗剪刀；暂停页四项摘要 |
| C-AE5 | M2 | 含剪卡与狂暴的一局 → 结算；剪贴板拒绝；点复制 | 每个 R8 字段可见；`textarea` 值含全部字段，`selectionStart=0` 且 `selectionEnd=length`；无 `pageerror`；`file://` 下成立 |
| C-AE6 | M3 | 清空存储 → 得 1 卡、进第 1 层门 → 刷新 → 标题开图鉴 → 重置指引 → 再开 | 仅已得卡与第 1 层 BOSS 解锁且详情完整；其余 `？`；functional 翻页；元素包围盒在舞台内；重置后不变 |
| C-AE7 | M3 | 清空存储开局，走完移动、升级、剪卡、商人、传送门；重置后开新局 | 横幅出现时 `scene === 'play'` 且位置在变；升级/剪卡提示在原窗内、无新遮罩；不重复；重置后复现 |

过层与狂暴指引、胜利结算若无法在合理步数内走到，须由单元测试走真实 `stepRun` 覆盖，并在汇报中注明哪些节点未经浏览器端到端验证。

### 守卫必须保持

`tests/unit/architecture/boundaries.test.ts`、`tests/unit/tools/no-hardcoded-constants.test.ts`、`no-skipped-tests.test.ts`（`DEBT` 保持空）、`docs-structure.test.ts`、`tests/unit/game/full-pool.test.ts`。

### 必留截图（`production/qa/evidence/`，1600×900）

- M1：`c-m1-hud-tooltip.png`、`c-m1-summon-cooldown.png`、`c-m1-sealed-row.png`、`c-m1-cut-confirm-unowned.png`、`c-m1-cut-confirm-owned.png`、`c-m1-pause-summary.png`、`c-m1-settings.png`。
- M2：`c-m2-damage-panel.png`、`c-m2-settlement.png`、`c-m2-copy-fallback.png`。
- M3：`c-m3-title.png`、`c-m3-codex-cards.png`、`c-m3-codex-page2.png`、`c-m3-codex-boss.png`、`c-m3-guide-strip.png`、`c-m3-guide-inline.png`。

无头 Chrome 可能裁切 Pixi 文字，见 `docs/solutions/developer-experience/headless-installed-chrome-clips-pixi-text-2026-12-06.md`。

### 回归检查

- `git diff main -- data/card_roster.json` 为空。
- `git diff main -- data/constants.json` 为空。
- `rg -n "card\.id ===|cardId === '" src` 无新增命中。
- M2 后：`rg -n "rows\.slice\(0, 11\)" src` 无命中；`rg -n "cutsHistory\.push" src/app` 无命中；`rg -n "damageRecord\.effective\.length" src/game/combat/routing.ts` 无命中。
- 新增代码中无调色板以外的颜色字面量。

---

## Definition of Done

### 全局

- R1–R15 均有对应实现与断言，AE1–AE7 矩阵全绿。
- 每个里程碑门禁全绿、截图留存、独立 `ce-code-review` 0 个 P0/P1 后才合入并开始下一段。
- 每个审查缺陷固化为真实结算回归测试。
- 无死代码、无调试输出、gallery 可构建运行。
- 汇报写明：实跑命令与结果、未验证项、AS1 与召唤精华命名不一致两点。

### 按单元

| 单元 | 完成判据 |
|---|---|
| U1 | 标签单一来源，缺键即失败 |
| U2 | readout 与真实结算一致；87×5 覆盖守卫绿 |
| U3 | C-AE1 绿；悬停不重建；无重叠 |
| U4 | C-AE4 剪卡部分绿；已持有文案错误修正 |
| U5 | 暂停摘要四项齐全且不溢出 |
| U6 | C-AE2 绿 |
| U7 | 超 32 来源、炸弹、封存归因及三项统计测试绿 |
| U8 | C-AE3 绿；全部来源可翻到 |
| U9 | R8 字段齐全，屏幕与文本同源 |
| U10 | C-AE5 绿，成功与失败两路径 |
| U11 | 解锁、隔离、内存回退测试绿 |
| U12 | C-AE6 绿 |
| U13 | C-AE7 绿；同帧多节点不覆盖 |
| U14 | 全矩阵总回归绿，证据齐 |

---

## Risks & Dependencies

| ID | 风险 | 应对 |
|---|---|---|
| RK1 | 读数与结算公式漂移，界面显示错数 | 复用同一函数；真实 `stepRun` 对账；字段覆盖守卫 |
| RK2 | 抽取 `currentBonuses` 改变战斗行为 | 现有战斗测试零修改通过为硬条件 |
| RK3 | 每帧读数带来性能开销或悬停闪烁 | 只算持有卡（上限小）；结构键与动态内容分离；文字未变不写 DOM |
| RK4 | `Tab` 影响浏览器焦点或残留按键重开 | KTD9 限定 `preventDefault` 范围并清键；E2E 覆盖开关与弹窗 |
| RK5 | 按钮增减打破现有 E2E 定位 | U8、U12 同一改动内更新用例（BF5、BF30） |
| RK6 | `file://` 下剪贴板或 `localStorage` 受限 | 永不抛错；回退框与内存态均有测试 |
| RK7 | BOSS 图鉴文案与实际招式不符 | 落笔前对照数据与招式代码；招式 id 全覆盖校验；审查点名核对 |
| RK8 | 同会话种子相同，朋友误以为种子无意义 | 本期如实记录（AS1），由 Huangyu 决定是否另立项 |
| RK9 | 结算页与暂停页内容多导致溢出 | 缩略与分页；最大构筑输入的包围盒断言与截图 |

**Dependencies:** `main` 为 `79d8d08` 或其后继且含 `origin` 与本计划；无新增 npm 依赖。
