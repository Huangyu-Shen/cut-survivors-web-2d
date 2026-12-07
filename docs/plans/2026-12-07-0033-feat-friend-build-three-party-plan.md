---
title: Friend Playtest Build Three-Party Completion - Plan
type: feat
date: 2026-12-07
topic: friend-build-three-party
artifact_contract: ce-unified-plan/v1
artifact_readiness: implementation-ready
product_contract_source: existing
origin: docs/plans/2026-12-06-0129-feat-first-friend-playtest-plan.md
execution: code
---

# Friend Playtest Build Three-Party Completion - Plan

## Goal Capsule

- **Objective:** 朋友拿到一个可离线直接打开的单文件网页成品，能完整打通御剑者两姿态的三层三 BOSS 局，感受到持续压力与清晰的战场反馈，六大流派卡牌与剪卡机制全部真实生效，并能一键复制战报发回反馈。
- **Means:** 基于主线 `8098cb0` 的实时代码核查结果，按依赖顺序重构收尾路径，先冻结跨模块数据契约与工程护栏，再按三方分工（Antigravity / Claude Code / 其他 AI）并行推进并逐项通过自动化验收与独立审查（KTD1–KTD8）。
- **Product authority:** 黄鱼。上游产品要求（R1–R29、F1–F2、AE1–AE5）源自 `docs/plans/2026-12-06-0129-feat-first-friend-playtest-plan.md`，本规划不改产品边界。
- **Execution profile:** 五个波次（U1–U14），每单元独立分支、本地全量构建与测试通过、CI 全绿后 squash 合并回主线；其中 Antigravity 直接执行规则/契约/平衡/验收并分发 Claude Code，其他 AI 仅由黄鱼依据更新后的交接稿分发。
- **Stop conditions:** 任何需改动上游产品边界的发现必须先问黄鱼；仅当 Mac 压测（U11）未达 60 帧并触发 Windows 复测（U13）仍不达标时，带实测数据先问黄鱼；外部 AI 交付若连续 2 轮审查未过则汇报黄鱼并由 Antigravity 接管。
- **Finishing:** Antigravity 负责全量验收、打包生成 `release/CutSurvivor-v*.html` 与文档收口；何时发给朋友由黄鱼决定。

**Product Contract preservation:** 完整沿用 `docs/plans/2026-12-06-0129-feat-first-friend-playtest-plan.md` 的 R1–R29、F1–F2、AE1–AE5 与 Scope Boundaries，未做产品范围缩减；新增 R30–R31 仅把黄鱼本次确认的“补齐已入池卡牌隐藏漏接效果”与“Mac 优先合格性压测（达标即免 Windows 复测，未达标再转 Windows 复测）”显式固化为可追踪条款。

---

## Product Contract

### Summary

在当前已合入 PR #33–#38 的主线底座上，按严格依赖顺序补齐发给朋友前的全部真实缺口与既有阻塞缺陷。先由 Antigravity 冻结玩法与视听的数据契约并清理硬编码和循环顺序错位，随后三方并行推进核心规则、召唤/反击/经济外包块与纸片画面/界面/音效，最后完成双姿态平衡校准、本机 Mac 2000 怪 60 帧合格性压测（达标即直接进打包验收，仅未达标时才转 Windows 复测）与单文件打包验收。

### Problem Frame

上一份收尾规划（`docs/plans/2026-12-06-2200-feat-finish-friend-build-plan.md`）成稿于 `bccfda4`，之后又合入了 6 个 PR 并完成了换机，文档与代码已明显脱节。本次对主线 `8098cb0` 的全量只读核查发现，除原清单未完成的精英怪、16 张召唤/反击/经济卡、掉落物与精华、BOSS 对齐、画面音效与打包外，还存在一批阻塞级隐藏缺陷：攻击持卡上限因起始武器重复计数实际只能拿 5 张、升级时剪卡未递增已处理等级导致重复弹窗、飞剑本体与伤害数字未画在真实战场上、传送门无确认直接开打、单帧结算顺序违背“生成→移动→产出→结算→清理记录”、战斗伤害记录与事件流未接入主循环、已入池攻击/区域/近战卡有十余个特殊字段和姿态特性未生效、经验球未落地，以及压力页仍跑在旧样品世界而非正式局。同时当前协作切换为三方分工（Antigravity、Claude Code 与一款外部 AI），不能依赖任何单一 AI 的主观准确度，必须用冻结契约、自动硬拦截测试与独立审查做工程化托底。

### Key Decisions

- **基于当前主线真实缺口重写全新规划，保留旧规划留档。** (session-settled: user-directed — chosen over 原地修补昨天 Claude Code 的旧规划: 中间存在空档期和换机，旧文档已失真，直接修补会引入质量风险) Governs R30, R31.
- **构思阶段仅由 Antigravity 与自有子代理完成，不让 Claude Code 参与构思。** (session-settled: user-directed — chosen over 双脑盲审让 Claude Code 参与构思: 用户明确要求构思与规划阶段不引入 Claude Code)
- **六个流派全部做完再发给朋友，且界面、动画、特效、新画面专属由 Claude Code 按纸片风实现、不新增颜色体系。** (see origin: `docs/plans/2026-12-06-0129-feat-first-friend-playtest-plan.md`, `docs/continue-on-new-machine.md`) Governs R5, R23.
- **已入池卡牌的隐藏漏接特殊效果与御剑者姿态特性全部补齐。** (session-settled: user-directed — chosen over 先只补旧清单缺口、特殊效果留待首测后: 要求做完整、做好，兑现每张卡按描述生效) Governs R2, R5, R20, R30.
- **击杀经验做成真实地面经验球，与回血/吸铁/炸弹统一落地。** (session-settled: user-directed — chosen over 维持经验瞬时入账、仅功能道具落地: 支撑吸铁石、吸取范围卡与进门折算等级) Governs R7, R28.
- **2000 怪流畅度采用“Mac 优先合格性压测，未达标再转 Windows 双显卡复测”两段判定。** (session-settled: user-directed — chosen over 无论 Mac 结果如何都强制回 Windows 重测: 本机 Mac 性能低于 Windows，若 Mac 已达 2000 怪 60 帧合格线则无需再测 Windows，仅 Mac 不达标时才回 Windows 做最终判定) Governs R24, R31.
- **外包边界工程化收口：外部 AI 仅承接最独立、零界面依赖的召唤/反击/经济 16 张卡纯规则块，经冻结契约与全量自动化门禁验收。** (session-settled: user-approved — chosen over 拆分多块外包给不同外部 AI: 仅有一款外部 AI 且不能盲信准确度，单块隔离风险最低且不卡主路径) Governs R5, R20.

### Actors

- A1. **黄鱼（产品拍板与外部 AI 分发人）** — 拥有唯一产品决策权与“其他 AI”的分发权；不便操作浏览器，所有浏览器交互与截图检查由代理代劳；仅在 Mac 压测（U11）未达 60 帧时在 U13 阶段提供 Windows 机器做合格性复测。
- A2. **Antigravity（主控与规则/验收方）** — 负责规划、契约冻结、单帧循环与核心玩法规则、硬编码清账、平衡调优、更新外包交接稿、分发 Claude Code、逐行审查外部 AI 与 Claude Code 交付、以及最终验收打包。
- A3. **Claude Code（视听与界面专属执行方，由 Antigravity 分发）** — 负责全部战场渲染、纸片美术形象与动画、特效、HUD/弹窗 UI、音效与设置存档、以及 2000 怪批量渲染迁移；严格按锁定契约开发，不擅改玩法规则与数值。
- A4. **其他 AI（单线外包执行方，仅由黄鱼分发）** — 仅在 U1 冻结契约与交接稿更新后，按批次实现召唤 11 张、反击 1 张、经济 4 张卡的纯战斗逻辑与单元测试；严禁改动画面、界面、音效与卡表名册。

### Requirements

以下继承 `docs/plans/2026-12-06-0129-feat-first-friend-playtest-plan.md` 全部产品要求（R1–R29）并补入本次新增的两条收口要求（R30–R31），仅列出剩余需兑现或需修正的核心条款，其余已达成条款保持不回退：

**战斗、敌人与 BOSS**

- R1. 一局三层、找门发育打 BOSS，正常通关 20–25 分钟（`docs/plans/2026-12-06-0129-feat-first-friend-playtest-plan.md`）。
- R2. 御剑者追锋与连射两种姿态的起始武器和姿态特性在真实对局中全部生效。
- R3. 三层三个机制型 BOSS 按 `docs/brainstorms/not-old-not-new/encounters-characters-2026-12-06.md` §4 对齐，含 50% 永久临界变化、BOSS 1 十字锋线与扩张三缺口剑环、BOSS 2 折射折返冲锋、BOSS 3 持久裁决网与可挣脱牵引。
- R4. 八种普通敌人（含分层护甲、时间锁、同屏数量上限、兽潮与推挤）与两种精英（游猎型 3:00、镇卫型 5:00，含最近 2 张剪卡 0.3 倍缩招）全部在正式局运作。
- R10. 每张被剪卡都具备可预警、可应对的 BOSS 版（全 7 类原型与独立冷却）和精英缩小版行为。
- R11. 同屏怪量从开局几十只平缓涨至后期上千只，狂暴达数量上限后继续平滑提升生命与伤害（R12），BOSS 战小怪减半并设上限（R29）。
- R13. 所有敌方攻击均有不低于 `MIN_WARNING`（0.6 秒）的预警且与命中几何同源，无无预警秒杀。

**卡池、掉落、成长与剪卡**

- R5. 六大流派完整 87 张卡全部入池并生效（补齐 `w_erase` 抹除卡、11 张召唤卡、1 张反击卡、4 张经济卡、`p_duration` 与 `p_luck`，`PENDING_MAX = 0` 且零 `it.skip`）。
- R6. 攻击卡与辅助卡各最多持有 6 张（修复起始武器重复计数），满格后仅提供已持有卡升级（R7），两类均满且无可升级卡时在回血、金币与主流派精华中给三选一（R28）。
- R8. 升级选卡按数据权重与保底发放，支持 `p_luck` 将候选扩展至 4–6 张。
- R9. 升级时剪卡完成后本次升级不再选卡（修复重复弹升级），确认前明确展示失去、BOSS 获得与玩家奖励，已持有卡二次确认且剪掉后腾格继续生效。
- R20. 全部 87 张入池卡与两种起始武器通过无画面生效检查，且所有特殊效果字段均有真实断言。
- R30. 已入池的攻击、区域、近战、弹体卡牌中所有既有数值字段（持续区域 `duration`/`tick`、阻挡 `blockCount`、破盾 `shieldBreakThreshold`、命中产金 `goldPerHit`、扇形 `count`/`arc`、叠层 `stackMax`/`stackDamage`、连击 `hitsPerCooldown`、击退 `knockback`、借债 `goldPercentDamage`/`goldCost`、自用破甲 `armorPen`、光束宽度 `width`）与地面经验球/回血/吸铁/炸弹/精华加成全部真实施行。

**视听、界面、信息反馈与交付**

- R14. 商人价格按整局购买与刷新次数递增，售价与治疗价从数据读取并对齐基线（R15）。
- R16. 战场绘制层级严格保证传送门、商人、精英、BOSS、预警与伤害数字不被怪潮或己方特效盖住。
- R17. 飞行飞剑、环绕旋转剑刃、召唤物、精英、地面掉落物、敌方弹幕与预警、护卫光环、格挡/闪避/受击/爆炸/塌缩均有对应纸片画面与音效反馈。
- R18. 玩家可在 HUD 查看持卡当前计算数值与召唤物再部署倒计时，并在图鉴中浏览全部卡、各级数值与 BOSS 机制。
- R19. 暂停与结算可打开按卡统计有效伤害与过量伤害的面板；场内按暴击/精英合并显示伤害数字。
- R21. 首次游玩、分层提示、特殊机制与传送门挑战确认完整落地，已读状态本机持久化并可在设置中重置。
- R22. 结算页展示完整对局记录并支持一键复制战报（`file://` 下剪贴板失败时自动回退可选文本框）。
- R23. 全画面沿用纸片剪裁风格且不新增颜色体系；音效移植旧版 10 类限流音效并接入设置面板音量/静音持久化（R25、R27）。
- R24. 正式战斗支持同屏 2000 只怪流畅运行，优先在本机 Mac 达成 60 帧合格线；若本机 Mac 未达 60 帧，则在 Windows 本机集成显卡与独立显卡上达成 60 帧。
- R26. 输出单个可双击离线运行的网页文件 `release/CutSurvivor-v*.html`，不含调试与压力测试页。
- R31. 2000 怪压测采用 Mac 优先判定：新 Mac 上完成正式战斗批量渲染迁移后直接跑 60 帧合格性压测（达标即免 U13 Windows 复测）；仅当 Mac 未达 60 帧时才触发 U13 在黄鱼的 Windows 双显卡机上执行合格性复测。

### Key Flows

- F1. 完整一局三层通关或败北
  - **Trigger:** 玩家选定御剑者姿态（追锋或连射）开始新局。
  - **Steps:** 随机确定副流派 → 野外走位清怪、拾取地面经验球/金币/功能道具 → 升级选卡（3–6 张）或剪卡 → 逛商人买卡/回血 → 触碰传送门并在确认弹窗选择“立即挑战” → 吸收地面经验折算 `level_eff` 并进入 BOSS 战（50% 永久变招 + 剪卡招）→ 通关过层或三层后进结算页。
  - **Outcome:** 结算页展示完整统计、伤害面板与一键复制战报。
  - **Covered by:** R1, R2, R3, R5, R6, R9, R14, R21, R22, R28
- F2. 升级时剪卡
  - **Trigger:** 玩家升级界面点击剪卡且本层尚余次数。
  - **Steps:** 选择候选或已持有卡 → 预览失去内容、BOSS 新增原型招与奖励（已持有卡二次确认）→ 封存该卡并入账金币/精华 → 本次升级直接结束不再弹出选卡。
  - **Outcome:** 若为已持有卡则腾出卡格且继续生效；BOSS 与后续精英继承对应剪卡招。
  - **Covered by:** R6, R9, R10, R28

### Acceptance Examples

- AE1. **Covers R6, R7.** 玩家持有 6 张攻击卡（含起始武器）、4 张辅助卡时升级，三选一中不再出现新攻击卡，但可出现已持有攻击卡升级或新辅助卡。
- AE2. **Covers R6, R9.** 攻击格已满时剪掉 1 张已持有攻击卡，本次升级直接结束不重弹；该卡继续生效但不升级，且后续升级可拿到第 6 张新攻击卡。
- AE3. **Covers R12.** 玩家滞留第一层不打 BOSS，怪量触顶后狂暴仍随时间持续提高怪物生命与伤害。
- AE4. **Covers R3, R9.** 整局零剪卡，三个 BOSS 仅使用自身完整机制与 50% 永久临界变化，平衡机器人至少存在稳定通关种子。
- AE5. **Covers R2, R20.** 追锋与连射两种姿态在站着不动、敌人贴身时都能打死怪，且站着不动必死于第一层。

### Success Criteria

- 全部 87 张入池卡（含 `w_erase`、11 召唤、1 反击、4 经济、`p_duration`、`p_luck` 及所有既有隐藏字段）通过无跳过生效检查，`PENDING_MAX === 0` 且仓库零 `it.skip`。
- `npm run balance` 在追锋与连射双姿态下均满足区间：站桩死于第一层、BOSS 战 60–90 秒、通关 20–25 分钟、召唤折算等级中位数 8–12 / 13–17 / 18–22、存在零剪卡通关种子。
- 自动试玩覆盖从标题到第三层 BOSS 胜利/失败，画面实证截图入库 `production/qa/evidence/`，声音事件映射覆盖率 100%。
- 本机 Mac 实测 2000 怪 60 帧合格（或 Mac 未达标时由 Windows 双显卡复测通过），单文件发布包从磁盘双击打开无报错可打完整局。

### Scope Boundaries

**以后的版本（Deferred for later）**

- 剑阵师、机关师及其四种姿态、局外金币解锁。
- 难度分级、主动禁卡、套装效果、特殊事件、背景音乐。

**不做（Outside this product's identity）**

- 手机端、手柄、联机、云存档、局中存档、地图障碍物。

**本计划外延后项（Deferred to Follow-Up Work）**

- 清理远端已合并的历史 `feat/*` 分支（不影响交付）。
- 向 Unity 2D 迁移的数据导出脚本（保持现有 `data/*.json` 纯净即可，不在此轮开发）。

### Sources / Research

- `docs/plans/2026-12-06-0129-feat-first-friend-playtest-plan.md` — 上游 Product Contract（R1–R29、F1–F2、AE1–AE5、KTD1–KTD14）与起始数值。
- `docs/plans/2026-12-06-2200-feat-finish-friend-build-plan.md` — 上一轮收尾基线，仅作历史参考。
- `docs/continue-on-new-machine.md` — 换机交接与既有工作规矩。
- `docs/handoffs/handoff-ai-summons.md` — 召唤/反击/经济卡原始外包交接稿（需在 U1 补齐缺失契约后再分发）。
- `docs/architecture/architecture.md` & `tools/boundaries.mjs` — 模块分层依赖与自动边界门禁。
- `docs/brainstorms/not-old-not-new/` — `2026-12-06-six-schools-content-baseline-requirements.md`、`encounters-characters-2026-12-06.md`、`numeric-baseline-2026-12-06.md`、`school-refinement-2026-12-06.md`。
- `docs/solutions/developer-experience/headless-installed-chrome-clips-pixi-text-2026-12-06.md` — 无头已安装 Chrome 会裁切 PixiJS 文本，验收文字截图必须用有头 Chrome 或 Playwright headless shell。
- `demo/src/audio/sfx.mjs` & `demo/src/ui/report.mjs` — 音效与战报复制的既有参考实现。

---

## Planning Contract

### Key Technical Decisions

- KTD1. **先冻结跨方数据契约，再展开三方并行。** (session-settled: user-approved — chosen over 直接各写各的再合并解决冲突: 三方共用 `Run`、事件流、卡池守卫与 `constants.json`，先在 U1 锁死全部类型与字段才能让 Antigravity、Claude Code 与外部 AI 安全并行且不互踩文件) `src/game/index.ts` 一次性导出 `SummonInstance`、`PickupInstance`、`ActiveZone`、`RunTelemetry`、`DamageRecord`、`EnemyInstance.elite`、`CardState.redeployLeft`、`ActiveWarning.pull`、`portalPrompt` 与规范化数字事件 ID 表。
- KTD2. **单帧主循环严格强制五阶段顺序，并落盘防回归单测。** `stepRun` 固定按“(1) Spawn（传送门/商人/刷怪/精英/召唤）→ (2) Move（主角/怪/精英/召唤/己方与敌方弹体/掉落物）→ (3) Produce（卡牌/召唤/敌人/精英/BOSS 产招与预警）→ (4) Consume（统一敌人受击管线记录 `DamageRecord`；主角全部受击经 `queueHit`/`resolveHits` 单步最高一次伤害 + `tryHurtHero` + `w_retaliate` 钩子）→ (5) Cleanup + Record（清理死亡/分裂/生成掉落物/BOSS 胜负过层/复活败北/事件写入）”执行，杜绝同帧跨阶段交叉。
- KTD3. **统一伤害入口与事件流，退役重复实现。** 合并 `src/game/combat/damage.ts`、`src/game/combat/record.ts` 与 `src/game/combat/routing.ts` / `bullets.ts` 为单一结算入口，每击自动写入 `run.damageRecord`（有效/过量/命中数）并向 `run.events` 推入对应事件；删除未接线的 `src/game/cut/bossMoveSet.ts` 与废弃函数 `applyShots`，消灭双轨维护。
- KTD4. **严禁硬编码上升为自动化静态检查。** 把审计发现的 16 处写死玩法数值（含 `hero.ts` 的 `INVULN_TIME`/`HERO_RADIUS`、`spawner.ts` 的 `ABUNDANCE`、`offers.ts` 的权重与保底、`merchant.ts` 的价格、`cut.ts` 与 `boss1.ts` 系数等）全部迁入 `data/constants.json`、`data/enemies.json` 与 `data/bosses.json` 并由 `app` 注入 `RunOptions`；新增静态守卫测试防止新代码引入硬编码数值。
- KTD5. **外部 AI 外包采用“单块隔离 + 契约护栏 + 3 批小 PR + 强制审合”。** (session-settled: user-approved — chosen over 一次性大包外包或无契约直接派发: 仅有一款外部 AI 且需工程化控风险) U1 合并并补全 `docs/handoffs/handoff-ai-summons.md` 后，才由黄鱼分发 U6；U6 分 3 批（远程召唤 → 近战/冲锋/特殊召唤 → 反击与经济）提交，每批必须经 Antigravity 逐行读 diff、确认零画面/UI 改动、零硬编码且全套测试绿灯后才合并。
- KTD6. **真实地面掉落物池与正式局 2000 怪批量渲染复用既有池化/合图模式。** 掉落物池沿用 `src/core/` 的固定容量池与空间网格，超限自动合并最旧经验球不丢经验；正式战场在 U11 从 4000 个普通 `Sprite` 迁移至 `src/render/horde/` 的单张 2048×2048 图集 + PixiJS 8 `ParticleContainer`，同时将 `stress.html` 切换为运行正式 `Run` 并退役 `src/game/world/horde.ts` 与 `data/combat_horde.json`（落实原主计划 KTD1）。
- KTD7. **Mac 优先合格性压测与 Windows 条件复测解耦。** (session-settled: user-directed — chosen over 无论 Mac 结果如何都必须回 Windows 跑双显卡压测: `tools/stress.mjs` 当前调用 Windows PowerShell 检测电源导致 macOS 恒为无效，且 Mac 性能弱于 Windows) 为 `tools/stress.mjs` 增加 macOS 合格性压测支持（跳过 Windows 电源检查，判定 2000 怪 60 帧通过即视为满足 R24/R31 并跳过 U13）；同时保留默认 Windows 双显卡 AC 电源强校验模式供仅在 Mac 未达标时触发的 U13 复测使用。
- KTD8. **卡牌特殊字段与音效映射全部采用数据表驱动的全覆盖测试。** 升级 `tests/unit/game/cards/effect.test.ts`，不再仅断言“有输出”，而是按卡牌字段表校验每个特殊效果字段（持续区域、叠层、破甲、击退、产金、阻挡、姿态特性等）均产生可观测状态差；音效模块用显式 `EVENT_TO_SFX` 映射表 + 单元测试断言“任意已定义战斗/界面事件缺音效映射或限流失效即测试失败”。

### High-Level Technical Design

#### 1. 三方依赖与并行波次拓扑

```mermaid
flowchart TB
  subgraph W1["Wave 1 - 底座与契约冻结 (Antigravity)"]
    U1["U1 契约冻结 / 5阶段修复 / 阻塞缺陷 / 硬编码清账 / 更新外包交接稿"]
  end

  subgraph W2A["Wave 2A - 核心规则线 (Antigravity)"]
    U2["U2 地面掉落物与精华"]
    U3["U3 精英怪与普通怪补齐"]
    U4["U4 隐藏卡效 / 姿态特性 / 抹除卡 / 幸运延续逻辑"]
    U5["U5 三层BOSS机制与7类剪卡原型"]
    U2 --> U3
    U2 --> U4
    U3 --> U5
  end

  subgraph W2B["Wave 2B - 外部AI规则线 (黄鱼分发 / Antigravity审合)"]
    U6["U6 召唤11 + 反击1 + 经济4 纯战斗逻辑 (3批PR)"]
  end

  subgraph W2C["Wave 2C - 视听与界面线 (Claude Code, Antigravity分发)"]
    U7["U7 战斗画面补全 / 层级修正 / 特效接线"]
    U8["U8 10类音效移植 / 事件映射 / 设置持久化"]
    U9["U9 4-6选卡 / 伤害面板 / 图鉴 / 传送门确认 / 指引 / 战报"]
    U8 --> U9
  end

  subgraph W3["Wave 3 - 集成与批量渲染"]
    U10["U10 召唤物纸片形象与再部署展示 (Claude Code)"]
    U11["U11 2000怪批量渲染迁移与Mac合格性压测 (Claude Code + Antigravity)"]
  end

  subgraph W4["Wave 4 - 数值平衡 (Antigravity)"]
    U12["U12 双姿态平衡机器人与data全量调优"]
  end

  subgraph W5["Wave 5 - 终审与发布"]
    U13["U13 条件触发: Windows双显卡60帧复测 (仅U11未达标时)"]
    U14["U14 全量E2E验收 / 离线单文件打包 / 文档收口 (Antigravity)"]
    U13 --> U14
  end

  U1 --> U2
  U1 --> U6
  U1 --> U7
  U1 --> U8
  U6 --> U10
  U7 --> U10
  U9 --> U10
  U3 --> U11
  U7 --> U11
  U10 --> U11
  U4 --> U12
  U5 --> U12
  U6 --> U12
  U11 -->|未达60帧| U13
  U11 -->|已达60帧免U13| U14
  U12 --> U14
```

#### 2. 单帧固定五阶段主循环与视听事件管道

```mermaid
flowchart TB
  S1["1. Spawn: 传送门 / 商人 / 刷怪与精英 / 召唤部署"] --> S2["2. Move: 主角 / 怪与精英 / 召唤 / 己方与敌方弹体 / 掉落物吸取"]
  S2 --> S3["3. Produce: 持卡与封存卡 / 召唤物攻击 / 怪与精英与BOSS预警产招"]
  S3 --> S4["4. Consume: 统一敌人受击写入DamageRecord / 主角单步最高伤害+闪避+反击"]
  S4 --> S5["5. Cleanup + Record: 清理死亡与分裂 / 掉落生成 / BOSS过层 / 复活败北 / 推入run.events"]
  S5 --> EV["run.events 环形缓冲 + 只读Run快照"]
  EV --> R["src/render 纸片画面 / 层级 / 伤害数字 / 粒子特效"]
  EV --> A["src/audio 10类限流音效"]
  EV --> UI["src/ui HUD / 伤害面板 / 指引 / 结算战报"]
  R --> CLR["src/app 帧末清空 run.events"]
  A --> CLR
```

#### 3. 外部 AI 工程化交付与门禁状态机

```mermaid
stateDiagram-v2
  [*] --> ContractFrozen: U1合并并更新docs/handoffs/handoff-ai-summons.md
  ContractFrozen --> DispatchedByUser: 黄鱼分发交接稿给外部AI
  DispatchedByUser --> BatchPR: 外部AI按批次提PR(纯规则与单测)
  BatchPR --> AutoGates: CI跑typecheck + boundaries + 单元/浏览器测试
  AutoGates --> DiffAudit: Antigravity逐行审查diff与硬编码检查
  DiffAudit --> Rework: 发现阻断问题(限2轮)
  Rework --> BatchPR
  DiffAudit --> Merged: 通过门禁并squash合并回main
  Rework --> FallbackTakeover: 超过2轮或停滞 -> 汇报黄鱼后Antigravity接管
  FallbackTakeover --> Merged
  Merged --> [*]: 解锁U10召唤形象与U12平衡
```

### Three-Party Ownership and Handoff Protocol

| 执行方 | 谁来分发 | 负责单元 | 严禁越界范围 | 验收与审查机制 |
|---|---|---|---|---|
| **Antigravity（我）** | 主控自执行 | U1、U2、U3、U4、U5、U11（Mac 压测核查与判定）、U12、U13（条件触发时读报告判责）、U14 | 不擅自改纸片美术风格与配色 | 每单元本地全套测试 + 独立只读审查 |
| **Claude Code** | **由 Antigravity 直接分发** | U7、U8、U9、U10、U11（批量渲染迁移）、U13/U14（仅性能或画面修补） | 不改 `data/*.json` 平衡数值、不改单帧结算顺序、不新增颜色体系 | 按 U1 契约开工；视觉先在 `gallery.html`/`fx.html` 出样；交回后由 Antigravity 读 diff + 跑测试 + 独立审查 |
| **其他 AI（单款）** | **仅由黄鱼分发** | U6（召唤 11 + 反击 1 + 经济 4 纯战斗逻辑，3 批 PR） | 严禁修改 `src/render/`、`src/ui/`、`src/audio/`、`data/card_roster.json`、严禁写死数值、严禁放宽或跳过测试 | 必须基于 U1 合并后的 `main` 建分支；每批由 Antigravity 读 diff + 跑全套测试 + 核对 `SKIPPED_LEVELS_MAX` 下降 |
| **黄鱼** | 本人操作 | 分发 U6 给外部 AI；仅在 U11 Mac 未达 60 帧时在 Windows 机运行 U13 `npm run stress`；拍板超界问题与发包时机 | 无需操作浏览器页面验收 | 审阅汇总结论与最终试玩包 |

**高冲突文件所有权规则：**
- `src/game/world/run.ts` 与 `src/game/index.ts`：U1 一次性冻结扩展字段；Wave 2 中各子系统状态封装在各自子模块（`src/game/pickups/`、`src/game/summons/`、`src/game/enemies/`、`src/game/boss/`），`run.ts` 仅保留轻薄阶段调用，合并按波次串行 rebase。
- `src/app/game-app.ts`：同一时间只允许一个执行方编辑（U1 修剪卡计数与传送门接线后，Wave 2C 由 Claude Code 独占 U8→U9 串行接线，不与 Antigravity 并发改同一文件）。
- `tests/unit/game/cards/effect.test.ts` 与 `tests/unit/tools/no-skipped-tests.test.ts`：`PENDING_MAX` 与 `SKIPPED_LEVELS_MAX` 严守“只减不增”，U4 与 U6 合并到 `main` 时依次下调对应计数直至全部归零。

### System-Wide Impact

- **架构边界守卫（`tools/boundaries.mjs`）：** `game` 仍只允许 `import type` 引用 `content`，所有新增数据表（掉落率、精英表、召唤上限、BOSS 参数、常量表）必须通过 `src/app/` 注入 `RunOptions`；`render`/`audio`/`ui` 仅从 `src/game/index.ts` 等模块桶导入，禁止深层路径引用。
- **跨平台存储与剪贴板（`src/platform/`）：** 成品为 `file://` 直接打开的单文件 HTML，部分浏览器会限制 `localStorage` 与 `navigator.clipboard`，因此 `storage.ts` 必须全程安全降级到内存态，`clipboard.ts` 失败时必须返回回退信号让结算页自动展开已选中的文本区。
- **性能与内存姿态：** 正式战斗切入 `ParticleContainer` 与实体池后，热路径（`stepEnemies`、弹幕网格碰撞、掉落物拾取、伤害记录）禁止每帧大量数组 `splice` 或临时对象分配，以守住 2000 怪 60 帧预算。
- **已知测试陷阱（`docs/solutions/developer-experience/headless-installed-chrome-clips-pixi-text-2026-12-06.md`）：** 无头已安装 Chrome 会错误裁切 PixiJS 文本；任何界面文字截图证据必须用 Playwright headless shell 或有头 Chrome 拍摄，不因无头 Chrome 假象误改文字布局。

### Risks and Dependencies

| 风险 | 影响 | 缓解策略 |
|---|---|---|
| 外部 AI 产出的 U6 出现硬编码、越界改界面、或漏接 `summonCredits`/`p_duration` | 破坏架构规范或卡住召唤流派 | U1 先补全 `docs/handoffs/handoff-ai-summons.md` 消除一切歧义；分 3 批小 PR 逐批 diff 审查；连续 2 轮不收敛则由 Antigravity 按同一契约接管 |
| U1 改动 `stepRun` 顺序与伤害入口引发既有 651 个单测大量波动 | 拖慢底座合并 | U1 保持 `stepRun` 外部签名兼容，先跑全套 651 单测与 21 E2E 确认零回归再开放 Wave 2 |
| 正式战斗迁移到 `ParticleContainer`（U11）时在 Mac 仍未达 60 帧 | 触发 U13 Windows 复测或阻塞发包（R24） | U11 同步消除 `EnemyRuntime` 的 O(N) 线性扫描与 `splice` 并用空间网格加速护卫光环/接触判伤；Mac 达 60 帧即直接过关，未达标时先转 U13 在高性能 Windows 机验证，若仍不达标带实测数据请黄鱼拍板 |
| 平衡调优（U12）过早介入导致返工 | 白调数据 | 严格锁死依赖：U12 必须在 U2、U3、U4、U5、U6 全部合并后再运行，调数只改 `data/*.json` |
| Claude Code 与 Antigravity 并发改 `src/app/game-app.ts` 造成合并冲突 | 合并返工与接线回归 | Wave 2C 由 Claude Code 独占 `src/app/game-app.ts` 串行推进 U8→U9；Antigravity 在 U1 后直到 U14 不并发改 `game-app.ts` |

### Deferred Implementation Notes

- `data/characters.json` 中 `sword-precision` 当前 `maxHp: 200`（设计文档为 100）以及 `data/bosses.json` 中 `portal.distance: 900`（设计文档为 3000–6000）的最终定值，留在 U12 平衡机器人跑出双姿态实测数据后统一在 `data/*.json` 中拍定。
- 11 种召唤物的具体纸片轮廓几何细节（多边形顶点与动画节奏）在 U10 先于 `gallery.html` / `fx.html` 出样验证，不在本规划内预写图形代码。
- 护卫光环在 2000 怪规模下的空间网格查询步长（如每帧 vs 每 3 帧刷新）留待 U11 Mac 压测实测耗时后定型。

---

## Implementation Units

### Unit Index

| U-ID | 一句话标题 | 主要归属（分发权） | 核心文件 | 依赖 |
|---|---|---|---|---|
| U1 | 底座契约冻结、单帧顺序与既有缺陷修复 | Antigravity（自执行） | `src/game/world/run.ts`, `src/game/combat/`, `src/game/cards/pool.ts`, `src/app/game-app.ts`, `data/constants.json`, `docs/handoffs/handoff-ai-summons.md` | 无 |
| U2 | 真实地面掉落物池与精华系统 | Antigravity（自执行） | `src/game/loot/pickups.ts`, `src/game/cards/apply.ts`, `src/game/cards/offers.ts`, `src/game/player/stats.ts` | U1 |
| U3 | 游猎/镇卫精英怪与普通怪/刷怪缺口补齐 | Antigravity（自执行） | `src/game/enemies/`, `src/game/layers/spawner.ts`, `data/enemies.json`, `data/layers.json` | U1, U2 |
| U4 | 已入池卡牌隐藏效果、姿态特性与抹除卡 | Antigravity（自执行） | `src/game/cards/`, `data/cards_*.json`, `data/card_pending.json`, `tests/unit/game/cards/effect.test.ts` | U1, U2 |
| U5 | 三层 BOSS 机制对齐与 7 类剪卡原型 | Antigravity（自执行） | `src/game/boss/`, `src/game/cut/`, `data/bosses.json` | U1, U2, U3 |
| U6 | 召唤 11 + 反击 1 + 经济 4 纯战斗逻辑 | **其他 AI（黄鱼分发，Antigravity 审合）** | `src/game/summons/`, `src/game/cards/{summon,trigger,economy}.ts`, `data/cards_{summon,guard,functional}.json` | U1 |
| U7 | 战斗画面补全、层级修正与特效接线 | **Claude Code（Antigravity 分发）** | `src/render/stage.ts`, `src/render/warnings.ts`, `src/render/fx/` | U1 |
| U8 | 10 类音效移植、事件映射与设置持久化 | **Claude Code（Antigravity 分发）** | `src/audio/`, `src/platform/storage.ts`, `src/ui/screens/panels.ts`, `src/app/game-app.ts` | U1 |
| U9 | 4–6 选卡、伤害面板、图鉴、传送门确认、指引与战报 | **Claude Code（Antigravity 分发）** | `src/ui/screens/`, `src/game/world/report.ts`, `src/platform/clipboard.ts`, `src/app/game-app.ts` | U1, U8 |
| U10 | 召唤物纸片形象、动画与再部署展示接线 | **Claude Code（Antigravity 分发）** | `src/render/fx/things.ts`, `src/render/stage.ts`, `src/ui/screens/hud.ts`, `src/devtools/gallery/` | U6, U7, U9 |
| U11 | 正式战斗 2000 怪批量渲染迁移与 Mac 60 帧合格性压测 | **Claude Code（渲染）+ Antigravity（压测）** | `src/render/stage.ts`, `src/render/horde/`, `src/game/enemies/runtime.ts`, `src/devtools/stress/`, `tools/stress.mjs` | U3, U7, U10 |
| U12 | 双姿态平衡机器人升级与全量数据调优 | Antigravity（自执行） | `tests/balance/bot.ts`, `tests/balance/sweep.test.ts`, `data/*.json` | U2, U3, U4, U5, U6 |
| U13 | 条件触发：Windows 双显卡 2000 怪 60 帧合格性复测 | **黄鱼（跑压测）+ Antigravity（判责）+ Claude Code（按需优化）** | `production/qa/evidence/horde-stress/`, `src/render/`（按需） | U11（仅 Mac 未达标时） |
| U14 | 全量 E2E 验收、离线单文件打包与文档收口 | Antigravity（主控）+ Claude Code（按需修画面） | `tests/integration/`, `tools/package.mjs`, `README.md`, `docs/continue-on-new-machine.md` | U8, U9, U10, U11, U12（若 U13 触发则加 U13） |

---

### U1. 底座契约冻结、单帧顺序修正与既有阻塞缺陷修复

- **Owner:** Antigravity（主控自执行）
- **Goal:** 锁死三方并行所需的全部数据类型与事件契约，将主循环校正为严格 5 阶段顺序，修掉已核查出的 6 个既有阻塞缺陷，清理硬编码常数债并更新外部 AI 交接稿。
- **Requirements:** R5, R6, R9, R13, R19, R20, R21, R22, R28
- **Dependencies:** 无
- **Files:**
  - `src/game/world/run.ts` (modify)
  - `src/game/index.ts` (modify)
  - `src/game/combat/bullets.ts`, `src/game/combat/routing.ts`, `src/game/combat/hero.ts`, `src/game/combat/damage.ts`, `src/game/combat/record.ts` (modify)
  - `src/game/cards/pool.ts`, `src/game/cards/offers.ts`, `src/game/cards/bonuses.ts`, `src/game/cards/projectile.ts`, `src/game/cards/posture.ts` (modify)
  - `src/game/boss/fight.ts`, `src/game/boss/boss1.ts`, `src/game/cut/cut.ts`, `src/game/cut/bossMoveSet.ts` (modify / delete unused duplicate)
  - `src/game/enemies/ai.ts`, `src/game/enemies/runtime.ts`, `src/game/layers/spawner.ts`, `src/game/loot/merchant.ts`, `src/game/player/stats.ts` (modify)
  - `src/app/game-app.ts`, `src/content/constants.ts`, `src/content/index.ts` (modify)
  - `data/constants.json`, `data/enemies.json`, `data/bosses.json` (modify)
  - `docs/handoffs/handoff-ai-summons.md` (modify)
  - `tests/unit/game/run.test.ts`, `tests/unit/game/cut.test.ts`, `tests/unit/game/damage.test.ts`, `tests/unit/tools/no-hardcoded-constants.test.ts` (modify / create)
- **Approach:**
  1. 修复 6 处既有阻塞缺陷：`slotFull()` 停止对已在 `owned` 中的起始武器重复加 1；`game-app.ts` 在 `pick.kind === 'cut'` 分支递增 `handledLevel`（落实现有 F2）；`stepPortal` 改为置位 `portalPrompt` 并由 `enterPortal(run)` 命令触发开战（带“继续发育”防重入锁）；`boss/fight.ts` 的主角扣血统一改走 `tryHurtHero`；`createRun` 随机选定 1 个非主流派作为 `run.subSchool`；`offers.ts` 保底精华改为读取 `config.mainSchool`。
  2. 按 KTD2 重排 `stepRun` 为严格五阶段（Spawn → Move → Produce → Consume → Cleanup+Record），所有敌弹、自爆、接触、BOSS 预警伤害在 Consume 阶段经 `queueHit`/`resolveHits` 合并为单步最高伤害再走 `tryHurtHero` 与反击回调钩子。
  3. 按 KTD3 合并敌人受击管线，使每次命中自动写入 `run.damageRecord` 并向 `run.events` 推入标准事件 ID；删除未使用的 `bossMoveSet.ts` 与死代码 `applyShots`。
  4. 按 KTD1 在 `Run` 与 `src/game/index.ts` 上冻结 `summons`、`pickups`、`zones`、`essence`、`subSchool`、`damageRecord`、`telemetry`、`events`、`EnemyInstance.elite`、`CardState.redeployLeft`、`ActiveWarning.pull` 等接口；为 `killEvents` 补齐 `isBoss` 标记供渲染层统一处理三层 BOSS 击碎。
  5. 按 KTD4 将 16 处写死玩法常量迁入 `data/constants.json` / `enemies.json` / `bosses.json` 并统一 `invuln_seconds` 口径（以设计文档 `0.6s` 或基线明确值单一来源）；新增硬编码守卫单测。
  6. 补全 `docs/handoffs/handoff-ai-summons.md` 的全部缺失契约（召唤物生命/半径/仇恨来源、`run.summonCredits` 消费、`durationBonus`/`summonDamage` 接线、`s_hero` 继承属性清单、`e_idle`/`e_roam` 速度单位与小数累积、`s_firefly` 分裂条件、`w_retaliate` 统一钩子与 3 批 PR 拆分）。
- **Patterns to follow:** `tools/boundaries.mjs` 模块边界规则；`src/core/events.ts` 环形缓冲模式；`src/content/constants.ts` 启动校验模式。
- **Test scenarios:**
  - Covers AE1: 持有 6 张攻击卡（含起始武器）与 4 张辅助卡时调用 `slotFull` 与 `buildOffers`，攻击格判满、辅助格未满，候选不出现新攻击卡。
  - Covers AE2 / F2: 升级时选择剪卡后 `handledLevel` 推进且不再次弹出同级选卡。
  - 单帧顺序守护：同帧新刷出的敌人可被当帧卡牌索敌命中并清理记击杀，不会出现跨阶段丢失击杀。
  - 单步最高伤害：同帧同时受到敌弹、接触与 BOSS 预警伤害时仅结算最高一次，且 BOSS 伤害可触发闪避与反击钩子。
  - 伤害记录与事件流：发射并命中杀死敌人后，`run.damageRecord` 准确累计 `effective`/`overkill`/`hits` 且 `run.events` 包含对应命中/击杀事件。
  - 传送门确认门控：主角走入传送门范围只置位 `portalPrompt` 不直接开战，调用 `enterPortal` 后才进入 BOSS 战；选择暂不进入离开半径前不重复弹窗。
  - 硬编码守卫：向 `src/game/` 引入禁止清单中的字面量常量时静态检查测试失败。
- **Verification:** 类型检查、全部 651 单元测试与 21 浏览器测试保持全绿；`docs/handoffs/handoff-ai-summons.md` 契约无未定义字段，可立即交由黄鱼派发 U6 且解锁 U2、U7、U8。

---

### U2. 真实地面掉落物（经验球/金币/回血/吸铁/炸弹）与精华系统

- **Owner:** Antigravity（主控自执行）
- **Goal:** 将击杀奖励改造为真实地面掉落物池（经验球、金币、回血、吸铁、炸弹），接通吸取范围与开 BOSS 自动收割折算等级，并让主流派精华真正进入角色属性编译。
- **Requirements:** R7, R14, R28, R30
- **Dependencies:** U1
- **Files:**
  - `src/game/loot/pickups.ts` (create)
  - `src/game/loot/index.ts`, `src/game/combat/hero.ts`, `src/game/world/run.ts` (modify)
  - `src/game/cards/apply.ts`, `src/game/cards/offers.ts`, `src/game/cut/cut.ts`, `src/game/player/stats.ts` (modify)
  - `data/constants.json`, `src/content/constants.ts` (modify)
  - `tests/unit/game/pickups.test.ts`, `tests/unit/game/offers.test.ts`, `tests/unit/game/stats.test.ts` (create / modify)
- **Approach:**
  1. 在 `src/game/loot/pickups.ts` 实现基于固定容量池的地面掉落系统（经验球、金币、回血、吸铁、清屏炸弹），掉落概率与拾取半径全从 `data/constants.json` 注入。
  2. 击杀敌人时在清理阶段生成对应经验球、金币（重装必掉）及按概率掉落功能道具；超过池容量上限时将最旧经验球合并到邻近球保证总经验零损失。
  3. 移动阶段按主角拾取半径（受 `p_magnet` 放大）吸附移动并拾取：回血按比例/定额回复并封顶 `maxHp`，吸铁触发全图经验球与金币飞向主角，炸弹清杀普通小怪、对精英造成 50% 最大生命伤害、忽略 BOSS；每次拾取写入 `EVT_PICKUP` / `EVT_EXPLOSION`。
  4. 提供 `collectGroundXpForBoss(run)` 与 `effectiveLevel(run)` 供传送门进战和 BOSS/精英等级修正使用。
  5. 将 `run.essence`（来自剪卡未持有卡与满格保底选项）接入 `compileStats()` 产出真实属性加成，且 `buildFallbackOffers` 严格发放 `run.mainSchool` 主流派精华。
- **Patterns to follow:** `src/game/loot/xp.ts` 的无损合并思路（但重构为面向 `Run` 的纯模块）；`src/game/player/stats.ts` 的修饰器汇总管道。
- **Test scenarios:**
  - 经验球落地与拾取：击杀后地面生成经验球，主角未靠近不加经验，靠近拾取半径后经验入账并推入 `EVT_PICKUP`。
  - 池上限无损合并：生成超过上限数量的经验球后总经验值与原始生成总和完全相等。
  - 吸铁与 `p_magnet`：持有 `p_magnet` 扩大拾取半径；拾取吸铁后全图经验球被拉回主角。
  - 清屏炸弹边界：引爆炸弹时普通怪立即死亡、精英扣 50% 最大生命且不被秒杀、BOSS 不受伤害。
  - 进门折算等级：地面存有足量经验球时开战，自动收割并提高 `level_eff`。
  - 精华与满格选项：两类卡格全满且无可升级卡时，保底选项给出主流派精华，选择后 `run.essence` 递增且 `compileStats()` 对应属性真实上升。
- **Verification:** 新增与既有单元测试全绿；单帧顺序与边界检查全绿。

---

### U3. 精英怪（游猎型/镇卫型）与普通敌人/刷怪缺口补齐

- **Owner:** Antigravity（主控自执行）
- **Goal:** 在正式局中完整落地游猎型（3:00）与镇卫型（5:00）两种精英及其 0.3 倍缩招剪卡继承，同时补齐 8 种普通怪在多层护甲、时间锁、数量上限、兽潮、狂暴小精英、群体分离与索敌分类上的全部缺口。
- **Requirements:** R4, R10, R11, R12, R13, R29
- **Dependencies:** U1, U2
- **Files:**
  - `src/game/enemies/elites.ts` (create)
  - `src/game/enemies/ai.ts`, `src/game/enemies/runtime.ts`, `src/game/enemies/index.ts` (modify)
  - `src/game/layers/spawner.ts`, `src/game/world/run.ts` (modify)
  - `data/enemies.json`, `data/layers.json`, `src/content/enemies.ts`, `src/content/layers.ts` (modify)
  - `tests/unit/game/elites.test.ts`, `tests/unit/game/enemy-behaviours.test.ts`, `tests/unit/game/spawner.test.ts` (create / modify)
- **Approach:**
  1. 在 `data/enemies.json` 与 `data/layers.json` 中补齐游猎型、镇卫型精英三层数值表、参考等级、普通怪分层护甲（重装 3/5/7、冲锋 2/3、护卫 4）、各层时间锁、每类同屏数量上限与敌弹上限、2:00/4:00 兽潮与狂暴 90 秒小精英节奏。
  2. 在 `src/game/enemies/elites.ts` 实现精英状态机：游猎型周期性“猎袭”（0.7s 预警冲锋 + 0.8s 后摇）、镇卫型周期性“镇域”（3s 持续 / 8s 冷却 / 20% 不可叠加减伤环），精英生命应用 KTD11 参考等级修正；进场后继承玩家最近 2 张被剪卡并按 0.3 倍缩放排程施放（15 秒内保底触发、同屏最多 1 个高危招、安全区不互相封死）。
  3. 精英具备防秒杀/防百分比斩杀免疫，击杀必掉高额经验、金币与道具包；进入 BOSS 战时取消未刷新的精英排程。
  4. 修复普通怪与刷怪缺口：修正 `pickEnemy` 仅在对应层生效时间锁；强制执行分怪种同屏上限与 150 敌弹上限；分裂体碎影继承当层倍率并补 0.35s 裂壳延迟；加入轻量空间网格分离推挤防叠死；修复 `CardWorld.nearest()` 返回真实敌人类型（`ranged` / `elite` / `boss` / `normal`）以支撑追锋索敌优先级。
- **Patterns to follow:** `src/game/enemies/ai.ts` 状态机；`src/game/boss/cutmoves.ts` 统一预警几何；`src/core/grid.ts` 空间网格邻域查询。
- **Test scenarios:**
  - 精英按时刷新：第一层 3:00 刷出游猎型、5:00 刷出镇卫型；若 2:50 提前进 BOSS 战则 3:00 不刷精英。
  - 精英招式与预警：游猎型猎袭预警期不伤人、冲锋段可躲开；镇卫型镇域期间附近小怪获 20% 减伤且不与普通护卫叠加。
  - 精英 0.3 倍剪卡继承：玩家已剪 3 张卡时，精英仅携带最近 2 张且尺寸/伤害按 0.3 倍缩放，15 秒内至少施放一次。
  - 精英免疫与掉落：精英免疫百分比秒杀，死亡掉落精英专属奖励。
  - 普通怪补齐：一层 4:00 前不刷重装，二层 1:30 才出冲锋，远程/自爆/护卫/敌弹均不超过数据上限；`CardWorld.nearest()` 正确区分 `ranged`、`elite`、`boss`。
- **Verification:** `tests/unit/game/elites.test.ts` 与全部敌人/刷怪单测绿灯；零硬编码与架构边界检查通过。

---

### U4. 已入池卡牌隐藏漏接效果、御剑者姿态特性与抹除卡 (`w_erase`)

- **Owner:** Antigravity（主控自执行）
- **Goal:** 补齐全部已入池攻击/区域/近战/弹体卡未接线的特殊字段与御剑者双姿态特性，实现最后一张待办卡 `w_erase`（抹除）并接入 `p_duration` 与 `p_luck` 逻辑层，把生效检查升级为字段级真断言。
- **Requirements:** R2, R5, R8, R20, R30
- **Dependencies:** U1, U2
- **Files:**
  - `src/game/cards/area.ts`, `src/game/cards/melee.ts`, `src/game/cards/projectile.ts`, `src/game/cards/posture.ts`, `src/game/cards/runtime.ts`, `src/game/cards/bonuses.ts`, `src/game/cards/offers.ts` (modify)
  - `src/game/combat/zones.ts` (create — 持久区域与阻挡墙)
  - `src/game/combat/bullets.ts`, `src/game/world/run.ts` (modify)
  - `data/cards_element.json`, `data/card_pending.json`, `data/constants.json` (modify)
  - `tests/unit/game/cards/effect.test.ts`, `tests/unit/game/card-effects.test.ts`, `tests/unit/game/offers.test.ts` (modify)
- **Approach:**
  1. 在 `src/game/combat/zones.ts` 实现持久区域实体（挂于 `run.zones`），统一驱动 `w_orbit`、`w_aura`、`w_gas`、`w_firepool`、`w_storm`、`w_linger` 的 `duration`（受 `p_duration` 加成）与 `tick` 周期判伤，同时支持 `s_wall` 的 `blockCount` 拦截敌方弹幕、`p_shieldbreak` 的 `shieldBreakThreshold` 破盾增伤、`e_banknote` 的 `goldPerHit` 命中产金，以及 `w_fan` 的 `count`/`arc` 扇形判定。
  2. 补齐 `melee.ts` 与 `projectile.ts` 隐藏字段：`w_verdict` 叠层 `stackMax`/`stackDamage`、`w_sweep` 扇形 `arc`、`w_frenzy` 多段 `hitsPerCooldown`、`w_fist` 击退 `knockback`、`e_debtblade` 扣金增伤 `goldCost`/`goldPercentDamage`、`w_piercethrow` 仅自身生效的 20% `armorPen`、`w_lightbeam` 宽度 `width`。
  3. 将 `posture.ts` 中的 `zhuiFengPref`（优先锁定远程/精英/BOSS 与未受击标记）与 `lianSheTrait`（连射计数触发）正式接入 `stepRunCards`，补实 `run.ts` 中原本留空的 `hasTakenDamage` / `markHit`。
  4. 按 `docs/brainstorms/not-old-not-new/school-refinement-2026-12-06.md` 在 `data/cards_element.json` 补齐 `w_erase` 5 级数据与 BOSS 招原型，在战斗消费阶段实现清除范围内敌方弹幕的效果；清空 `data/card_pending.json` 并将 `PENDING_MAX` 降至 0。
  5. 在 `bonuses.ts` 汇总 `p_duration`（`durationBonus`）与 `p_luck`（`offerBonus`），在 `offers.ts` 按 `3 + offerBonus`（封顶 6）动态生成候选与保底选项。
  6. 升级 `tests/unit/game/cards/effect.test.ts`，取消 `p_duration` 与 `p_luck` 的跳过（下调 `SKIPPED_LEVELS_MAX` 10 项），并对上述每一类特殊字段补充可观测状态差断言。
- **Patterns to follow:** `src/game/cards/orbit.ts` 的状态化卡牌模式；`tests/unit/game/card-effects.test.ts` 的前后对比断言风格。
- **Test scenarios:**
  - Covers AE5: 追锋与连射双姿态站桩贴身均能击杀敌人，且追锋优先瞄准远程/精英/BOSS、连射达连击阈值触发特性加成。
  - 持久区域与 `p_duration`：释放 `w_firepool`/`w_storm` 后在多帧内按 `tick` 持续造成伤害，装备 `p_duration` 后存活时间按比例延长。
  - 阻挡、扇形、击退、叠层、借债、破甲：`s_wall` 拦截并消耗 `blockCount` 发敌弹；`w_fist` 击退目标；`w_verdict` 连续命中同一目标伤害递增至 `stackMax`；`e_debtblade` 扣金并按比例加伤；`w_piercethrow` 无视 20% 护甲但不污染其他武器；`e_banknote` 命中增加 `run.gold`。
  - `w_erase` 抹除：释放后范围内 `run.enemyShots` 被清除，无敌弹时不报错；`PENDING_MAX === 0`。
  - `p_luck` 选卡扩展：装备 `p_luck` 1–5 级时 `buildOffers` 稳定返回 4–6 张不重复候选（含满格兜底场景）。
- **Verification:** `PENDING_MAX === 0`，所有非 U6 卡牌全量生效检查绿灯，既有测试零回归。

---

### U5. 三层 BOSS 机制对齐与剪卡招式原型补全

- **Owner:** Antigravity（主控自执行）
- **Goal:** 按设计文档 §4 对齐三个 BOSS 的专属招式与 50% 永久临界变化，修好 KTD11 无封顶等级修正、KTD6 独立剪卡排程与全 7 类剪卡原型，补齐终律核心“可挣脱牵引”。
- **Requirements:** R3, R10, R13, R29
- **Dependencies:** U1, U2, U3
- **Files:**
  - `src/game/boss/boss1.ts`, `src/game/boss/fight.ts`, `src/game/boss/moves.ts`, `src/game/boss/cutmoves.ts`, `src/game/boss/index.ts` (modify)
  - `data/bosses.json`, `src/content/bosses.ts` (modify)
  - `tests/unit/game/boss1.test.ts`, `tests/unit/game/boss-fight.test.ts`, `tests/unit/game/boss-cutmoves.test.ts` (modify)
- **Approach:**
  1. 跨 BOSS 基础修复：`levelCorrection` 改为参考等级以上每级 `+7%` 不封顶（KTD11）且输入 `effectiveLevel(run)`；血量首次跌破 50% 时推入 `EVT_BOSS_PHASE`（1 秒横幅提示）并永久切换 BOSS 至临界招式循环；剪卡上限改为支持全部 6 张，按 KTD6 用独立冷却排程（同屏最多 1 个专属高危招 + 1 个剪卡高危招，遵守层间 `bossCastGap` 1.5/1.2/1.0s）。
  2. 补齐 7 类剪卡招式原型（`cutmoves.ts`）：`projectile` 发射真实敌弹、`dash` 驱动 BOSS 实际位移动作、`aoe` 圆形/扇形爆发、`zone` 生成持久危害区、`debuff` 施加限时减速/易伤、`trigger` 反制触发、`summon` 召唤无经验/无金币/无掉落/不分裂的 BOSS 随从。
  3. 对齐 BOSS 1 断律巡狩者（§4.2）：移速 40；十字锋线为两条垂直贯穿预警线（0.75s 预警 / 3s 冷却）；剑环改为三缺口向外扩张圆环（0.85s 预警 / 4s 冷却）；50% 后永久启用双裁（首轮十字后追加 45° 旋转二段十字，剑环缺口逐轮旋转）。
  4. 对齐 BOSS 2 裂隙中枢（§4.3）：`prism-cross` 按入射→折射两段顺序结算（50% 后永久升级为三段）；`rebound-charge` 实际驱动 BOSS 沿线冲锋、终点停顿 0.6s 再缓速折返；`prism-barrage` 发射 4–6 枚带闪避空隙的移动棱镜弹体。
  5. 对齐 BOSS 3 终律核心（§4.4）：`grid-judgement` 落为持续 3.2s 的裁决危害区；`double-helix` 发射双向旋转螺旋弹幕；`collapse`（引律塌缩阵）在中心引爆前施加 1.0s 向心牵引（`ActiveWarning.pull`，拉力速度严格低于主角移速确保可挣脱，且预警标明外边界）；50% 启用终审（展示安全区→同色连线固定重排→带逃生通道的定式弹幕）。
- **Patterns to follow:** `src/game/boss/moves.ts` 几何预警定义；`src/game/combat/zones.ts` 持久区接口。
- **Test scenarios:**
  - Covers AE4: 零剪卡时三个 BOSS 均可完整跑完两阶段招式循环并被正常击杀过层/通关。
  - 等级修正：高于参考等级 12 级时倍率严格按 `+7%/级` 计算（超过旧 1.56 上限）。
  - 50% 永久临界：血量首次降到 50% 以下触发一次 `EVT_BOSS_PHASE`，此后多轮循环持续使用强化招式而非仅放一次。
  - 剪卡排程与 7 原型：封存 6 张不同原型卡后，BOSS 独立排程释放、遵守最小间隔与最多 1+1 高危招上限，召唤原型生成的随从死亡不掉经验与金币。
  - BOSS 3 牵引可挣脱：处于 `collapse` 牵引期间主角背向移动仍能净向外脱离，且预警早于中心爆炸 ≥ 0.6s。
- **Verification:** BOSS 全系列单测与预警几何单测绿灯，所有 BOSS 招式预警时长 ≥ `MIN_WARNING`。

---

### U6. 召唤 11 张、反击 1 张、经济 4 张卡的纯战斗逻辑

- **Owner:** **其他 AI（仅由黄鱼在 U1 合并后按 `docs/handoffs/handoff-ai-summons.md` 分发；Antigravity 逐批审查 diff、跑全量测试并合并）**
- **Goal:** 按 U1 冻结的契约实现全部 16 张占位卡的纯战斗规则与逐卡单元测试，清零 `PLACEHOLDER_TEMPLATES` 与 `SKIPPED_LEVELS_MAX`。
- **Requirements:** R5, R10, R18, R20
- **Dependencies:** U1（必须等待 U1 合并并更新 `docs/handoffs/handoff-ai-summons.md` 后再派发）
- **Files:**
  - `src/game/summons/` (create — 召唤物注册表、更新循环与各行为模块)
  - `src/game/cards/summon.ts`, `src/game/cards/trigger.ts`, `src/game/cards/economy.ts` (modify)
  - `src/game/world/run.ts` (modify — 仅挂接 `stepSummons` 与反击/经济阶段调用)
  - `data/constants.json`, `data/cards_summon.json`, `data/cards_guard.json`, `data/cards_functional.json` (modify — 仅补充召唤单位数值字段，不动 `card_roster.json`)
  - `tests/unit/game/summons.test.ts`, `tests/unit/game/cards/effect.test.ts`, `tests/unit/tools/no-skipped-tests.test.ts` (create / modify)
- **Approach:**
  1. 严格分 3 批 PR 交付与验收：
     - **批次 1（远程/定点召唤 5 张）：** `w_drone`（无人机）、`w_turret`（炮台）、`s_mistletoe`（灵植）、`s_boar`（寒冰猪，复用敌人减速字段）、`s_cerberus`（三首犬三向吐火）。
     - **批次 2（近战/冲锋/特殊召唤 6 张）：** `s_bull`（冲锋牛）、`s_duck`（战地鸭 ×3）、`s_firefly`（分裂萤死亡分裂）、`s_imp`（小鬼自爆 + 消费 `run.summonCredits`）、`s_hopper`（跳跃兔落点踩踏）、`s_hero`（英灵按 `inheritPercent` 继承主角属性）。
     - **批次 3（反击 1 张 + 经济 4 张）：** `w_retaliate`（经 U1 统一主角扣血钩子触发带冷却范围反伤）、`e_gamble`（击杀计数 + `run.rng` 随机得金）、`e_idle` / `e_roam`（按速度阈值与小数累积得金）、`p_chest`（周期得金）。
  2. 所有召唤物严格挂在 `run.summons`（受每类上限与同屏总上限约束，上限读自 `data/constants.json`），所有伤害通过 U1 统一敌人受击/弹体入口结算，自动读取 `bonuses.summonDamage` 与 `bonuses.durationBonus`，并在 `CardState.redeployLeft` 维护可读再部署倒计时。
  3. 剪卡后的召唤物严格不掉经验、不掉金币、不掉道具且不触发分裂。
  4. 每批同步下调 `SKIPPED_LEVELS_MAX`，批次 3 完成后清零 `PLACEHOLDER_TEMPLATES`、`SKIPPED_LEVELS_MAX` 与 `no-skipped-tests.test.ts` 欠账表（与 U4 汇合后归零）。
- **Execution note:** 每批 PR 合并前必须由 Antigravity 逐行核对 diff：严禁触碰 `src/render/`、`src/ui/`、`src/audio/`、`data/card_roster.json`，严禁硬编码常数；如连续 2 轮审查打回未收敛，汇报黄鱼并由 Antigravity 按同一契约接管。
- **Patterns to follow:** `docs/handoffs/handoff-ai-summons.md`（U1 更新版）；`tests/unit/game/card-effects.test.ts`。
- **Test scenarios:**
  - 逐卡生命周期：11 张召唤卡各自断言召唤生成、实际造成伤害或减速、血量归零或超时销毁、以及冷却后再次部署并更新 `redeployLeft`。
  - 联动与上限：`p_leftover` 累计 `run.summonCredits` 可生成 `s_imp`；`p_duration` 延长召唤存活时间；`p_curse` 提高召唤伤害；同屏召唤总数与同类数永不超数据上限。
  - 被剪召唤物约束：BOSS 剪卡召出的召唤物死亡时不产经验/金币/掉落，且 `s_firefly` 不再分裂。
  - 反击与经济：`w_retaliate` 仅在真实扣血时触发并遵守冷却（被护盾吸收或闪避不误触）；`e_gamble`、`e_idle`、`e_roam`、`p_chest` 各自在满足条件时准确增加整数 `run.gold` 且不满足时不加。
  - 欠账清零：结合 U4 后 `SKIPPED_LEVELS_MAX === 0`，仓库零 `it.skip`。
- **Verification:** 每批 PR 通过 `npm run build:single`、`npm test`、架构边界与硬编码审查后合并；合并完成后解锁 U10 与 U12。

---

### U7. 战斗画面补全、层级修正与特效接线

- **Owner:** **Claude Code（由 Antigravity 分发，交回后由 Antigravity 读 diff + 跑测试 + 独立审查）**
- **Goal:** 将 `src/render/stage.ts` 中所有缺失或未接线的真实战场视觉（飞剑、环绕剑刃、持久区域、掉落物、精英、护卫光环、BOSS 2/3 击碎与牵引预警、受击/格挡特效、伤害数字）全部接通，并修正渲染层级。
- **Requirements:** R13, R16, R17, R19, R23
- **Dependencies:** U1
- **Files:**
  - `src/render/stage.ts`, `src/render/warnings.ts`, `src/render/index.ts` (modify)
  - `src/render/fx/stage.ts`, `src/render/fx/figures.ts`, `src/render/fx/things.ts`, `src/render/fx/attacks.ts`, `src/render/fx/bursts.ts`, `src/render/fx/numbers.ts` (modify / create)
  - `src/devtools/fx/main.ts`, `src/devtools/gallery/main.ts` (modify — 新增画面先出样)
  - `tests/unit/render/layers.test.ts` (create)
- **Approach:**
  1. 严格沿用现有方案 B 纸片剪裁风格，不新增颜色体系；任何新增视觉部件（精英镇域环、BOSS 3 牵引涡旋边界、持续区域、飞剑、护卫光环）先在 `gallery.html` / `fx.html` 出样。
  2. 修正 `src/render/fx/stage.ts` 与 `src/render/stage.ts` 图层顺序（R16）：地面 → 己方淡区/持续区域 → 普通怪潮 → 己方飞剑/攻击特效 → 敌方预警与敌弹 → 传送门/商人/精英/BOSS/主角/掉落物 → 爆发粒子 → 顶层伤害数字；新增 `tests/unit/render/layers.test.ts` 锁死层级顺序。
  3. 接通 `run.bullets` 真实飞行飞剑、已有 `makeBlades` 环绕剑刃与 `w_orbitburst` 呼吸缩放、已有 `makeElite` 与镇域光环及精英血条、已有 `makePickup` 与经验球视觉、护卫光环与 5 种 `chase` 敌人轮廓区分度增强。
  4. 消费 `run.events` 驱动 `slash`/`bolt`/`blast`/`block`/`impact`/`collapse` 特效、全 3 个 BOSS 的击碎演出（修复 `kill.kind === defs[0]?.id` 缺陷）、以及暴击/精英合并伤害数字层。
  5. 为 `ActiveWarning.pull` 绘制清晰向心牵引流向与外边界，确保玩家直观判断逃离方向。
- **Patterns to follow:** `src/render/fx/` 现有纸片几何与配色常量；`src/render/horde/effects.ts` 的暴击/精英伤害数字合并策略。
- **Test scenarios:**
  - 图层顺序单元测试（`layers.test.ts`）：断言传送门、商人、精英、BOSS、预警与伤害数字容器的 z-index 严格高于普通怪潮与己方持续区域。
  - 视觉事件响应测试：喂入命中/暴击/格挡/闪避/BOSS 2 与 BOSS 3 死亡事件时，对应视觉处理器全部被调用且无未处理报错。
  - 截图证据检查：使用 Playwright headless shell 捕获含飞行飞剑、环绕剑刃、精英、掉落物、BOSS 预警/牵引与伤害数字的实景图存入 `production/qa/evidence/`。
- **Verification:** 单元测试与浏览器测试全绿；`gallery.html` / `fx.html` 与实景截图无视觉遮挡与报错。

---

### U8. 音效系统移植、事件映射全覆盖与设置持久化

- **Owner:** **Claude Code（由 Antigravity 分发，交回后由 Antigravity 读 diff + 跑测试 + 独立审查）**
- **Goal:** 将旧试玩版 10 类限流程序化音效完整移植到 `src/audio/` 并与 `run.events` 建立全覆盖映射，同时落地本机偏好持久化与完整设置面板。
- **Requirements:** R17, R21, R25, R27
- **Dependencies:** U1
- **Files:**
  - `src/audio/sfx.ts`, `src/audio/sound.ts`, `src/audio/index.ts` (create / modify)
  - `src/platform/storage.ts`, `src/platform/index.ts` (create / modify)
  - `src/ui/screens/panels.ts`, `src/app/game-app.ts` (modify)
  - `tests/unit/audio/sfx.test.ts`, `tests/unit/platform/storage.test.ts` (create)
- **Approach:**
  1. 参考 `demo/src/audio/sfx.mjs` 在 `src/audio/sfx.ts` 实现 10 类音效（`shoot`、`hit`、`pickup`、`levelup`、`cut`、`merchant`、`boss_warn`、`hurt`、`win`、`lose`）及每类独立冷却限流（45–120ms），暴露 `setVolume`、`getVolume`、`setMuted`、`isMuted`、`play`。
  2. 维护显式 `EVENT_TO_SFX` 映射表，在 `src/app/game-app.ts` 帧末消费 `run.events` 播放音效后再清空事件缓冲。
  3. 在 `src/platform/storage.ts` 实现 `loadPrefs`/`savePrefs`（音量、静音、按住左键移动、震屏、伤害数字、已读指引集合），所有 `localStorage` 调用包裹安全 `try/catch` 兼容 `file://` 受限环境。
  4. 补全设置面板（音量 0–10 档、静音、按住左键移动、震屏、伤害数字、重置指引），实时生效并持久保存。
- **Patterns to follow:** `demo/src/audio/sfx.mjs` 波形与限流参数；`src/ui/screens/panels.ts` 既有 `switch` / `level` 控件。
- **Test scenarios:**
  - 事件映射全覆盖：遍历 `src/game/index.ts` 导出的全部战斗/阻挡/伤害/状态事件常量，断言每项均有合法 SFX 分类映射，缺任一项即失败。
  - 同帧限流：同一帧内触发 50 次 `hit` 事件时仅实际发声 1 次，冷却窗口过后再次允许发声。
  - 音量与静音：静音开启时不发声；音量 0–10 正确缩放增益并写回偏好。
  - 存储容错：正常环境下设置与已读指引读写一致；`localStorage` 抛 `SecurityError` 或 `QuotaExceededError` 时安全降级内存态不崩。
- **Verification:** `tests/unit/audio/sfx.test.ts`、`tests/unit/platform/storage.test.ts` 与全套测试绿灯。

---

### U9. 界面功能补全：4–6 张选卡、伤害面板、完整图鉴、传送门确认、指引与一键战报

- **Owner:** **Claude Code（由 Antigravity 分发，交回后由 Antigravity 读 diff + 跑测试 + 独立审查）**
- **Goal:** 补全玩家可见的全部界面交互短板，包含动态 4–6 候选选卡排版、剪卡后果清晰展示、伤害统计面板、完整图鉴与持卡悬浮提示、传送门确认弹窗、新手/分层指引与结算页一键复制战报。
- **Requirements:** R8, R9, R15, R18, R19, R21, R22, R23
- **Dependencies:** U1, U8
- **Files:**
  - `src/ui/screens/cards.ts`, `src/ui/screens/hud.ts`, `src/ui/screens/panels.ts`, `src/ui/screens/onboarding.ts`, `src/ui/screens/settlement.ts`, `src/ui/ui.css`, `src/ui/index.ts` (modify / create)
  - `src/game/world/report.ts`, `src/game/index.ts` (create / modify)
  - `src/platform/clipboard.ts`, `src/platform/index.ts` (create / modify)
  - `src/app/game-app.ts` (modify)
  - `tests/unit/game/report.test.ts`, `tests/unit/platform/clipboard.test.ts` (create)
- **Approach:**
  1. 升级 `cards.ts`：取消 3 格写死坐标，按候选数 `3..6` 动态计算卡宽、间距、居中剪卡动画偏移与 `Digit1`–`Digit6` 快捷键；剪卡模式清晰展示“失去 / BOSS 获得 / 玩家奖励”，已持有卡强制二次确认。
  2. 接入 `showDamage(stage, rows)`：在暂停菜单新增“伤害统计”入口并在结算页可查，数据直接来自 `run.damageRecord`（含有效伤害、过量伤害与占比）。
  3. 升级图鉴与 HUD 持卡提示：图鉴展示全部 87 张卡与各级数值（标注本局是否在池内）并新增 BOSS 机制页签；修复 `hud.ts` 悬浮框单行溢出（允许折行），展示当前等级 + 被动加成后的实时数值、召唤物再部署倒计时占位（U10 接活数据）及 `e_debtblade` 欠债/金币状态。
  4. 接入传送门确认弹窗：当 `run.boss.portalPrompt` 激活时弹出“立即挑战 / 继续发育”，确认后调用 `enterPortal(run)`，取消则回野外继续发育。
  5. 按 `encounters-characters-2026-12-06.md` §6 实现首次游玩、三层入场、首剪/首商/首精英非阻塞纸片指引（`onboarding.ts`），经 `storage.ts` 记录已读并支持设置重置。
  6. 参考 `demo/src/ui/report.mjs` 实现纯函数 `formatBattleReport(run, buildLabel)`（覆盖 R43 全部字段：版本、种子、姿态、副流派、每层用时与狂暴标记、按序剪卡记录、最终构筑与等级、伤害统计、死因）与 `src/platform/clipboard.ts`；结算页提供“复制战报”按钮，剪贴板失败时自动展开已全选文本区供手动复制。
- **Patterns to follow:** `src/ui/screens/sheets.ts` 纸片弹窗与键盘焦点管理；`demo/src/ui/report.mjs` 战报结构与复制回退机制。
- **Test scenarios:**
  - 动态选卡排版：3、4、5、6 张候选均在 1600×900 舞台内不重叠、不越界，`Digit4`–`Digit6` 仅在对应卡位存在时生效。
  - 战报格式化（`report.test.ts`）：完整包含版本号、种子、姿态、副流派、每层用时/狂暴、剪卡序列、最终构筑、伤害汇总与死因描述。
  - 剪贴板回退（`clipboard.test.ts`）：`navigator.clipboard.writeText` 成功返回 copied；抛出异常或无 clipboard API 时返回 fallback 状态不报错。
  - 界面接线回归：暂停→伤害面板、图鉴全部卡与 BOSS 页签、传送门确认取消与进入、指引首显与重载不复现（重置后复现）。
- **Verification:** 新增单元测试与现有 21 项浏览器测试全绿；`gallery.html` 与实战截图存入 `production/qa/evidence/`。

---

### U10. 召唤物纸片形象、动画与图鉴再部署展示接线

- **Owner:** **Claude Code（由 Antigravity 在 U6 合并后分发，交回后由 Antigravity 读 diff + 跑测试 + 独立审查）**
- **Goal:** 为 U6 实现的全部 11 种召唤物补齐可一眼区分的纸片造型与行动动画，并把实时召唤物与再部署倒计时接入战场渲染、HUD 与图鉴。
- **Requirements:** R5, R17, R18, R23
- **Dependencies:** U6, U7, U9
- **Files:**
  - `src/render/fx/things.ts`, `src/render/stage.ts` (modify)
  - `src/ui/screens/hud.ts`, `src/ui/screens/panels.ts`, `src/app/game-app.ts` (modify)
  - `src/devtools/gallery/main.ts`, `src/devtools/fx/main.ts` (modify)
  - `tests/integration/playthrough.spec.ts` (modify — 补召唤物实景验证)
- **Approach:**
  1. 先在 `gallery.html` 与 `fx.html` 为 11 种召唤物（`w_drone`、`w_turret`、`s_bull`、`s_duck`、`s_firefly`、`s_mistletoe`、`s_imp`、`s_hopper`、`s_boar`、`s_hero`、`s_cerberus`）出样纸片造型与动作表现（朝向、冲锋、跳跃高度、血条/剩余时间环、死亡碎纸），不新增颜色体系。
  2. 在 `src/render/stage.ts` 绑定 `run.summons` 与渲染池，按 R16 层级置于普通怪潮之上、伤害数字之下。
  3. 在 HUD 持卡悬浮提示与图鉴中显示真实 `redeployLeft` 倒计时与数据表再部署时长（R18）。
- **Patterns to follow:** `src/render/fx/things.ts` 已有 `makeSummon` 原型与纸片层次画法。
- **Test scenarios:**
  - 11 种召唤物全映射测试：每个召唤卡 `kind` 均有对应纸片绘制定义，不存在未定义或回退黑块。
  - 自动试玩验证：装备召唤卡推进战斗，战场渲染出对应召唤实体且 HUD/图鉴正确显示再部署时间；留存截图入库 `production/qa/evidence/`。
- **Verification:** 全套测试绿灯且 11 种召唤物在 `gallery.html` 与自动试玩中均可清晰辨认。

---

### U11. 正式战斗 2000 怪批量渲染迁移与 Mac 60 帧合格性压测

- **Owner:** **Claude Code（批量渲染与 `stress.html` 迁移，Antigravity 分发）+ Antigravity（Mac 压测判定与热路径审计）**
- **Goal:** 将正式战斗的大规模怪潮与掉落物切换至单图集 `ParticleContainer` 批量渲染并消除 `EnemyRuntime` 热路径瓶颈，令压力测试页运行真实 `Run` 并退役旧样品世界，最后在本机 Mac 完成 2000 怪 60 帧合格性压测（达标即跳过 U13）。
- **Requirements:** R11, R23, R24, R31
- **Dependencies:** U3, U7, U10
- **Files:**
  - `src/render/horde/atlas.ts`, `src/render/horde/particles.ts`, `src/render/stage.ts` (modify)
  - `src/game/enemies/runtime.ts`, `src/game/enemies/ai.ts` (modify — 池化与空间网格热路径优化)
  - `src/devtools/stress/page.ts`, `tools/stress.mjs` (modify)
  - `src/game/world/horde.ts`, `src/game/enemies/enemies.ts`, `src/game/combat/combat.ts`, `src/game/loot/xp.ts`, `src/content/horde.ts`, `data/combat_horde.json` (delete after migration)
  - `tests/unit/game/horde.test.ts`, `tests/unit/content/horde.test.ts`, `tests/unit/tools/stress.test.ts`, `tests/integration/stress.spec.ts` (modify / migrate to `Run`)
- **Approach:**
  1. 复用 `src/render/horde/` 的单张 2048×2048 预旋转图集与 PixiJS 8 `ParticleContainer` 方案，在 `src/render/stage.ts` 中将普通怪潮、阴影、经验球与弹体批量绘制，精英/BOSS/主角/传送门/商人/召唤物保持高质量独立纸片节点。
  2. 优化 `EnemyRuntime` 与 `ai.ts`：用定长对象池或 swap-remove 替换死亡 `splice`，用 `src/core/grid.ts` 空间网格替换 `nearestEnemy`、接触判伤与护卫光环的 O(N)/O(W×N) 线性扫描。
  3. 将 `src/devtools/stress/page.ts` 改为直接创建真实 `Run`（含 2000 普通怪 + 3 精英 + 弹幕 + 预警 + 掉落物），并迁移 `horde.test.ts` 后彻底删除旧样品世界（落实原主计划 KTD1）。
  4. 为 `tools/stress.mjs` 增加 macOS 合格性压测模式（跳过 Windows PowerShell 电源查询并按 60 帧与卡顿阈值直接判定 `valid` 与否），同时保留默认 Windows 双显卡 AC 电源校验模式供条件触发的 U13 使用；在本机 Mac 跑出压测报告与截图存入 `production/qa/evidence/horde-stress/`。
- **Execution note:** 先保留旧 `horde.test.ts` 的 2000 怪不变量断言并迁移至真实 `Run`，通过后再删除旧样品文件。
- **Patterns to follow:** `src/render/horde/particles.ts` 零每帧分配模式；`src/core/grid.ts` 空间查询模式。
- **Test scenarios:**
  - 真实 `Run` 2000 怪压力不变量：同屏维持 2000 普通怪 + 3 精英连续步进不崩溃、不丢主角、经验池无损合并、同种子可复现。
  - `stress.mjs` 双平台模式单测：macOS 模式跳过 Windows 电源检查并按 60 帧阈值输出有效判定；Windows 默认模式在无电源/单显卡校验失败时仍判不合格。
  - 浏览器压测测试（`stress.spec.ts`）：真实 `Run` 压力页无报错运行，且朋友单文件包不包含压力页。
- **Verification:** 全套单元与浏览器测试绿灯；Mac 压测报告与截图落盘 `production/qa/evidence/horde-stress/`；若本机 Mac 达成 2000 怪 60 帧合格线，直接判定 R24/R31 通过并跳过 U13，仅未达标时才触发 U13。

---

### U12. 双姿态平衡机器人升级与全量数据调优

- **Owner:** Antigravity（主控自执行）
- **Goal:** 将平衡机器人升级为覆盖追锋/连射双姿态、商人购物、零剪卡与常规剪卡的完整标尺，仅通过调整 `data/*.json` 将全部核心指标校准至产品目标区间。
- **Requirements:** R1, R2, R3, R9, R11, R12, R14, R29
- **Dependencies:** U2, U3, U4, U5, U6
- **Files:**
  - `tests/balance/bot.ts`, `tests/balance/sweep.test.ts` (modify)
  - `data/enemies.json`, `data/layers.json`, `data/bosses.json`, `data/characters.json`, `data/constants.json`, `data/cards_*.json` (modify — 仅调数据数值)
  - `production/qa/evidence/balance/report.json` (update)
- **Approach:**
  1. 升级 `tests/balance/bot.ts`：接入商人配置（购买升级与必要回血）、支持捡取地面经验球/回血/吸铁/炸弹、支持躲避冲锋线/自爆圈/精英招与抵抗 BOSS 3 牵引、支持零剪卡（AE4）与策略剪卡两种模式，输出完整 U15 指标（双姿态每种子结果、每层开 BOSS 折算等级 `level_eff`、精英用时、BOSS 战用时、整局通关时长、金币收支、按卡有效伤害与死因）。
  2. 在 `tests/balance/sweep.test.ts` 固化可验证区间断言：双姿态站桩必死第一层（AE5）、BOSS 战 60–90 秒、正常通关 20–25 分钟、召唤折算等级中位数 8–12 / 13–17 / 18–22、精英 20–40 秒、至少存在零剪卡通关种子（AE4）。
  3. 按 `docs/brainstorms/not-old-not-new/numeric-baseline-2026-12-06.md` §10 顺序仅调整 `data/*.json`（同时核定 `sword-precision` `maxHp` 与 `portal.distance`），严禁在 `src/game/` 改硬编码曲线。
- **Patterns to follow:** `tests/balance/bot.ts` 固定 60Hz 离线模拟；`numeric-baseline-2026-12-06.md` §10 调数顺序。
- **Test scenarios:**
  - Covers AE4: 固定种子池中至少存在稳定零剪卡通关全部三层的种子。
  - Covers AE5: 追锋与连射站桩种子 1–3 全部在第一层阵亡，且贴身敌人能被击杀。
  - 双姿态全区间校验：追锋与连射主路径种子落入通关时长、BOSS 用时与各层 `level_eff` 目标区间。
  - 平衡改动零代码污染：本单元除 `tests/balance/` 与 `production/qa/evidence/balance/` 外，仅修改 `data/*.json`。
- **Verification:** `npm run balance` 全绿并输出更新后的 `production/qa/evidence/balance/report.json`；主线 `npm test` 同步全绿。

---

### U13. 条件触发：Windows 双显卡 2000 怪 60 帧合格性复测

- **Owner:** **黄鱼（仅当 U11 在 Mac 上未达 60 帧时在 Windows 本机运行 `npm run stress`）+ Antigravity（读报告判定）+ Claude Code（仅若不达标时按瓶颈优化）**
- **Goal:** **本单元仅在 U11 Mac 压测未达 60 帧时触发（若 Mac 已达标则直接跳过本单元进 U14）。** 在性能更高的 Windows 双显卡环境（Intel 集成显卡 + NVIDIA 独立显卡）完成 2000 怪 60 帧最终合格性复测，并将双显卡报告与截图入库。
- **Requirements:** R24, R31
- **Dependencies:** U11（仅当 Mac 未达 60 帧时触发）
- **Files:**
  - `production/qa/evidence/horde-stress/` (add Windows dual-GPU reports & screenshots when triggered)
  - `src/render/` or `src/game/enemies/` (modify ONLY if Windows also misses 60 FPS)
- **Approach:**
  1. 仅当 U11 Mac 压测未达 60 帧时，在 Windows 双显卡本机插电后运行默认模式 `npm run stress`（约 3 分钟不碰电脑），生成集成显卡与独立显卡两份正式合格报告。
  2. Antigravity 读取两份 JSON 与截图核验：若双卡均满足 60 帧与无明显卡顿阈值，则将报告入库并进入 U14；若任一显卡仍不达标，立即停止并带实测瓶颈数据向黄鱼汇报，拍板后再由 Claude Code 执行定向优化并复测。
- **Execution note:** 本单元为条件兜底环节，U11 Mac 达标即跳过；触发时以实机运行时测量为核心证明，不新增人工假数据。
- **Patterns to follow:** `docs/plans/2026-12-06-0020-feat-horde-stress-sample-plan.md` 双显卡采样规程。
- **Test scenarios:**
  - Test expectation: none -- 条件触发的运行时双显卡合格性复测；验证条件为 Intel 集成显卡与 NVIDIA 独立显卡两份报告均为 `valid: true` 且达 60 帧门槛。
- **Verification:** 若 Mac 已过关则标记跳过；若触发，双显卡合格报告与截图入库 `production/qa/evidence/horde-stress/`，无未决性能红线。

---

### U14. 完整端到端验收、离线单文件打包与文档收口

- **Owner:** Antigravity（主控验收与文档同步）+ Claude Code（仅在验收发现画面瑕疵时定向修复）
- **Goal:** 补齐覆盖 AE1–AE5 与全部新系统的浏览器 E2E 验收测试，打出可双击离线游玩的单文件成品并亲自打通完整一局留证，同步文档并清理残留试验代码。
- **Requirements:** R1–R31, F1, F2, AE1–AE5
- **Dependencies:** U8, U9, U10, U11, U12（若 U11 未达标则需 U13）
- **Files:**
  - `tests/integration/playthrough.spec.ts`, `tests/integration/boot.spec.ts`, `tests/integration/acceptance.spec.ts` (modify / create)
  - `README.md`, `docs/continue-on-new-machine.md` (modify)
  - `release/` (generated artifact by `npm run package`)
  - `production/qa/evidence/` (final screenshots & playthrough evidence)
- **Approach:**
  1. 在 `tests/integration/acceptance.spec.ts` 补齐全量真实交互 E2E：AE1（6+6 上限）、AE2（真实点剪卡→确认→动画→不重弹→腾格拿新卡）、AE3（狂暴超上限继续加血加攻）、AE5（双姿态站桩击杀）、4–6 选卡（`p_luck`）、精英刷新与缩招、召唤物实景与再部署提示、地面掉落物与精华、伤害面板与击杀一致、指引首显/重载持久化/设置重置、传送门确认、结算页 R43 战报与一键复制/回退文本框、设置持久化。
  2. 运行 `npm run package` 生成单文件 `release/CutSurvivor-v*.html`，从磁盘以纯离线方式打开成品文件完成三层通局自动试玩并核验零网络请求、零控制台错误、标题含版本号时间戳且不含压力页。
  3. 文字截图遵守 `docs/solutions/developer-experience/headless-installed-chrome-clips-pixi-text-2026-12-06.md`，使用 Playwright headless shell 或有头 Chrome 核对文字完整不裁切。
  4. 同步 `README.md` 与 `docs/continue-on-new-machine.md`，删除全过程中任何废弃试验代码与多余临时文件。
- **Patterns to follow:** `tests/integration/playthrough.spec.ts` 确定性种子与 `window.game` 驱动写法；`tools/package.mjs` 发布打包链路。
- **Test scenarios:**
  - Covers AE1: E2E 满 6 张攻击卡时升级面板不出现新攻击卡、仍可出现辅助卡。
  - Covers AE2 / F2: E2E 满攻击格时通过界面剪掉一张已持有攻击卡，不重复弹升级、腾出卡格、被剪卡继续输出且 BOSS 佩戴对应剪卡图标。
  - Covers AE3: E2E/集成验证一层狂暴达怪量上限后随时间继续提高怪物生命与攻击。
  - Covers AE4 / F1: 离线单文件成品打开即玩，完整打通三层并进入结算页、一键复制战报（含 `file://` 回退文本框验证）。
  - Covers AE5: 双姿态各自在 E2E 开局站桩贴怪可产生击杀且不报错。
  - 离线纯单机校验：成品单文件运行全程零外网请求、零控制台报错、不含压力测试入口。
- **Verification:** `npm run package` 一次性全绿并生成 `release/CutSurvivor-v*.html`；离线通局实证截图入库；仓库零 `it.skip`、零硬编码违规、`PENDING_MAX === 0`、工作区干净。

---

## Verification Contract

| 门禁 | 仓库命令 | 适用单元 | 通过标准 |
|---|---|---|---|
| 类型与核心隔离检查 | `npm run typecheck` | U1–U14 全部 | 退出码 0，浏览器与 `tsconfig.core.json` 均零报错 |
| 单元测试、架构边界与守卫 | `npm run test:unit` | U1–U14 全部 | 0 失败；`tools/boundaries.mjs` 通过；U4 后 `PENDING_MAX === 0`；U4+U6 后 `SKIPPED_LEVELS_MAX === 0` 且零 `it.skip` |
| 单文件与压测包构建 | `npm run build:single` & `npm run build:stress` | U1–U14 全部 | 均退出码 0，正确产出单文件包 |
| 浏览器端到端测试 | `npm run test:browser` | U1–U14 全部 | 全部 Playwright 用例通过，零控制台与页面报错 |
| 完整本地门禁 | `npm test` | 每个 PR 合并前 | 单元 + 构建 + 浏览器测试一次全绿 |
| 双姿态平衡模拟 | `npm run balance` | U12、U14 | 全部目标区间断言通过并更新 `production/qa/evidence/balance/report.json` |
| Mac 2000 怪 60 帧合格性压测 | `npm run stress`（macOS 模式） | U11 | 2000 怪 60 帧合格且报告入库（通过即免 U13） |
| 条件触发：Windows 双显卡复测 | `npm run stress`（Windows 本机） | U13（仅 U11 未达标时） | Intel 集显与 NVIDIA 独显报告均 `valid: true` 且达 60 帧 |
| 朋友单文件发布打包 | `npm run package` | U14 | 全套测试自动通过并产出 `release/CutSurvivor-v*.html` |
| PR 持续集成门禁 | `gh pr checks <N> --watch` | 每个代码 PR | GitHub Actions 全部检查退出码 0 后才 squash 合并 |

---

## Definition of Done

### 每单元完成标准（Per-Unit DoD）

- 对应单元在独立分支实现并接进真实运行的游戏（不以孤立单测自证），通过 `npm run build:single`、`npm test` 与 CI `check` 全绿后 squash 合并回 `main`。
- 所有新增玩法数值全部落在 `data/*.json` 并经 `content` 校验注入，零硬编码常数，通过 `tools/boundaries.mjs` 架构边界检查。
- 涉及画面/界面/音效的单元留有可核查截图或自动覆盖测试，遵守纸片风格不新增颜色体系，不因无头 Chrome 文本裁切假象误判。
- 跨方交付（Claude Code 与其他 AI）必须经过 Antigravity 逐行读 diff 与独立只读审查，所有阻断级问题清零。

### 全局发包完成标准（Global DoD）

- U1–U14 全部合入 `main`，满足 R1–R31、F1–F2 与 AE1–AE5。
- 87 张入池卡（含六大流派、抹除卡与所有隐藏特殊字段）与双姿态全部真实施行，`PENDING_MAX === 0`、`SKIPPED_LEVELS_MAX === 0`、仓库零 `it.skip`。
- `npm run balance` 双姿态与零剪卡全部落入目标区间，证据归档至 `production/qa/evidence/balance/`。
- 本机 Mac 2000 怪 60 帧压测合格（或未达标时由条件触发的 Windows 双显卡复测通过），报告归档至 `production/qa/evidence/horde-stress/`。
- 废弃的旧样品世界（`horde.ts` 等）与开发过程中所有未采纳的试验代码全部清理干净，工作区无多余文件。
- `npm run package` 产出单个离线可玩网页文件，磁盘双击打开完整打通三层无报错且战报复制可用，文档同步更新完毕。
