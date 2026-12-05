# 敌人与刷怪节奏 GDD — 评审日志

系统：`design/gdd/enemies-rhythm.md`（4 类敌人、持续刷怪、密度曲线、狂暴、精英、传送门、BOSS 基础数值）
评审技能：`.claude/skills/design-review/SKILL.md`
配置：`project.yaml` → `modes.rigor: full` → `review_mode: full`，`workflow: full`

---

## Review #1 — 2026-11-23

- **Mode：** full（8 节结构检查 + cross-system 边界审计 + formula boundary values + AC testability）
- **结构检查：** `gdd-structure-check.sh` → 8/8 节 PRESENT，无 PLACEHOLDER。
- **Cross-system 边界审计**（最核心）：cut-boss 里 4 个"归敌人 GDD"的悬空项**全部钉死**——狂暴速率 0.0005/s、精英时间点 [180,360,540,720]s、BOSS hp 800、传送门固定远端。gold-system boss_adds_rate 归属明确（敌人 GDD 提供 base，gold-system 定义倍率）。upgrade-card-select enemy_exp=8。attributes-combat 暴击规则一致。**13 处 cross-ref 零冲突**。
- **裁决：** **NEEDS REVISION**（范围 S — 单文件，1 blocking + 2 recommended）。
- **修订：** B1 BOSS 战刷怪归属明确（敌人 GDD 提供 base=38，gold-system 乘公式）；R2 Edge Cases 补全；R3 AC #4 改具体时间点。
- **Re-review：** 3 项全部 CLOSED，cross-system 零冲突。

### 阻塞项 — 已 CLOSED

| # | 发现 | 修订 | 状态 |
|---|------|------|------|
| B1 | BOSS 战刷怪归属模糊：gold-system 有 boss_adds_rate 公式，敌人 GDD 有停止增长，但没说谁乘谁 | §3.6 明确"本 GDD 定义 base=38，gold-system 定义实际密度" | ✅ CLOSED |

### 推荐项 — 已 CLOSED

| # | 发现 | 修订 | 状态 |
|---|------|------|------|
| R2 | Edge Cases 缺暂停击杀/精英掉金币/T_hard 拖到的 base 密度 | 补充 3 条 | ✅ CLOSED |
| R3 | AC #4 "每 100s +5%" 可测性不足 | 改具体 t=700s / t=900s 倍率值 | ✅ CLOSED |

---

## 2026-11-24 试玩后修订（待复审）

验证版 `prototypes/cut-vertical-slice/` 连续 6 局试玩（纠结度 3→4 / 5，BOSS 变化感 5 / 5）后，按用户裁决回写：

| # | 修订 | 依据 | 状态 |
|---|------|------|------|
| P1 | §3.6 BOSS 生命从固定 800 改为 `max(1200, 300 × 召唤时等级)`，召唤时锁定；AC #8、旋钮、`boss-composer.md`、`cut-boss.md` 快照同步 | 固定血量下强配置 16 秒打完、只放出 2 招；按等级后模拟 45–60 秒 | 待复审 |
| P2 | 新增 §3.7 掉落道具（回血 / 吸铁石 / 清屏炸弹），含概率、不消失、拾取范围、AC #10–14 | 用户要求；第 5、6 局掉率与估算一致 | 待复审 |
| P3 | `upgrade-card-select.md` §3.3 允许攒经验，球过多合并不删除 | 第 6 局攒经验后一秒连升 8 级 | 待复审 |

未经过 `/design-review`；只做了登记表校验和结构检查。


---

## Review — 2026-11-24 — Verdict: NEEDS REVISION
Review mode: full · Workflow: full
Scope signal: L（刷怪、精英、BOSS 血量、掉落道具、跨 5 份文档；producer 需核对）
Specialists: game-designer, systems-designer, economy-designer, qa-lead, creative-director（资深评审）
Blocking items: 5 | Recommended: 约 12
Summary: 方向没错，试玩数据（纠结度 4/5、BOSS 变化感 5/5）支持；但 11-24 加入的两条规则（BOSS 血量按召唤时等级锁定、掉落道具）与原文有四处直接矛盾或漏洞，三条验收标准无法判定或已过时。需要项目负责人决定"一局实际多长"，其余已修订。
Prior verdict resolved: 是（上一次为 2026-11-23 的 Approved，本次改动后重新评审）
Findings:
- [BLOCKING] §3.7 / §7 / AC 13：炸弹对精英 150 伤害，而精英血量是 90（§3.4、AC 5）；§7 误写"精英基础 hp 300"；"精英必掉"与"炸死不掉"矛盾 —— 已修：按精英最大生命 50%、不受护甲，炸死的精英不掉道具、经验金币照给
- [BLOCKING] §3.2 / §4：补刷规则三处矛盾（每秒 1 只 / 每秒 max(1, floor(差值)) 次 / 死亡后原地补刷），炸弹后行为无法确定 —— 已修：只留缺口补刷，每秒最多 3 只，一律走 300 px 圆环，炸弹后 3 秒不补刷
- [BLOCKING] §3.6：BOSS 血量按召唤时等级锁定，囤经验球进传送门可占便宜（12 级带约 1300 经验的球召唤得 3600，同实力 20 级召唤得 6000） —— 已修：按折算等级（总经验 + 场上未捡的球）算，不强制吸收，保住"留着吸铁石在 BOSS 战里突围"的打法
- [BLOCKING] §3.7：`drop_rate`、幸运对道具掉率是否生效未写（贪婪卡会提高道具掉率） —— 已修：明写不受影响
- [BLOCKING] §8：AC 6 过时、AC 10 按概率无法判定、AC 13 一句话塞十几条规则 —— 已修：全部重写成 17 条，掉落判定做成注入随机数的纯函数 + 分层确定序列精确计数
- [RECOMMENDED] §3.6 战斗时长依据：改写为真人试玩数据（16–20 级约 40–50 秒，12 级以下和 24 级以上无数据，玩家输出随等级的增长未建模），AC 8f 要求手测 8/16/24 级
- [RECOMMENDED] 满血回血留在地上；BOSS 召唤出的小怪不给经验金币道具；精英经验金币基数；精英同样吃狂暴倍率；BOSS 战升级规则；页头修订说明错位 —— 均已修
- [RECOMMENDED] §6 依赖补全；`upgrade-card-select.md` 经验累计数字与公式对不上（15 次升级应为约 951 而非约 2000）—— 已在该文档修正
- [OPEN，需项目负责人] 一局实际多长：试玩 6 局每局 1.5–5 分钟，狂暴、强制召唤、第 2–4 只精英、后半段权重表从未触发，§2 两条玩家幻想大多没兑现。选项 A 拉长到约 6–8 分钟 / B 承认短局并压缩时间表 / C 暂不动、标未验证。已写入文末"未定"
- [OPEN] 远程敌人射程（文档约 80 px，验证版约 420 px）；炸弹奖励是否打折；道具保底；商人回血分工与金币口径（`gold-system.md` 未定）
Receipt: 未盖。文档在评审之后被修订，若此时盖章，下一次 `/design-review` 会误判"与上次评审字节相同"而跳过复审。下次评审必须完整重跑。
Status after revision: In Review（systems-index 同步）


---

## Review — 2026-11-25 — Verdict: NEEDS REVISION（复审）
Review mode: full · Workflow: full
Scope signal: L
Specialists: game-designer, systems-designer, economy-designer, qa-lead, creative-director（资深评审）
Blocking items: 6 | Recommended: 约 14
Summary: 上一轮 5 个阻塞项里 4 个确认关闭（炸弹与精英、BOSS 折算等级、drop_rate、AC 重写），补刷规则因上一轮删除时误删/残留没有关干净。又按项目负责人的决定（一局 6–8 分钟）改了节奏数字后，暴露三处会打穿既定方向的问题：典型局长撑不到 6–8 分钟、存款反而奖励拖局、90 血的精英当不了 BOSS 预告。
Prior verdict resolved: 部分（4/5）
Findings:
- [BLOCKING] §3.2：残留旧行（"死亡补刷……同位置"和残缺的"类型权重随机选"）—— 已修。原因是上一次用字符串锚点删除时命中了别的行的子串
- [BLOCKING] upgrade-card-select §3.1 第 23 行仍写 base_exp = 20 —— 已修；登记表补 base_exp、spawn_burst_max、item_nuke_respawn_delay、item_nuke_elite_pct、elite_hp_mult
- [BLOCKING] §3.4：精英 90 血 1–2 秒就死，"预告 BOSS"兑现不了 —— 已修：精英血量 = 普通 × 10 = 300（验证版一直如此），AC 5b / 14d 同步，试玩要记录第 2 分钟精英存活秒数
- [BLOCKING] gold-system §3.4/§4：提前系数每晚 1 分钟只少 20 金币，而剩余金币按 25% 进存款（约 48 存款/分），拖局净赚，"越早越高"被反转 —— 已修：提前系数在 [portal_open, T_dead] 内归一化（最高恒为 2.0，斜率 40/分），bank_rate 25%→10%，并写入不等式要求以后每次改参数都重算
- [BLOCKING] 典型局长：旧数据里玩家在门开后 0–60 秒内召唤，局长 ≈ 开门时间 + 预告 3 秒 + BOSS 战 40–60 秒 + 犹豫 0–60 秒；开门 300 秒时约 5.9–7.0 分钟，达不到 6–8 的下半区 —— **待项目负责人决定开门时间 300 / 330 / 360 秒**，文档按 300 暂定
- [BLOCKING] §8：类型说明与正文标注不一致、UI 截图证据不全、8d/8e/10/12/13/15 无法判定或空转、缺边界值 —— 已修：重写为 19 条，UI 截图合并成一张 9 张的清单，试玩类降为 ADVISORY
- [RECOMMENDED] 已修：spawn_count 向下取整与 active 口径；炸弹窗口 [t0, t0+3.0) 与精英暂停取较长者；level_eff 不低于当前等级、球面值含成长、共用阈值表；hp_mult 出生时快照、炸弹 50% 的基数为精英出生时最大生命；§2 / §3.3 去掉没有证据的断言（"不变强就被淹没"改为待试玩验证，典型局碰不到狂暴）；经验收入口径改为"约 520–575"；§3.1 击杀金币标注为面值；道具期望按 E=2 重算
- [OPEN] 门开前 5 分钟的压力没有证据；远程射程；炸弹奖励是否打折；道具保底；商人时间表 / 回血限购 / 金币口径 / BOSS 战刷怪公式（`gold-system.md` 未定）
Receipt: 未盖，原因同上一条（文档在评审后被修订）。
Pending: 开门时间定下后，由 game-designer 和 economy-designer 各做一次只看改动的快速复核（创意总监的通过条件 7），不必再开完整评审。
Status after revision: In Review


## Quick re-check — 2026-11-25 — Verdict: APPROVED（条件通过）
Review mode: 只看改动的快速复核（game-designer、economy-designer；创意总监通过条件 7） · Workflow: full
传送门开门时间由项目负责人定为 330 秒后，两位专家只核对第二轮修订：
- game-designer：补刷规则、精英 300 血与炸弹 50%、玩家幻想措辞、330 秒相关文字都已落实、互相一致；指出 1 个 [BLOCKING]（UI 截图清单写 9 张实为 8 张）和 5 个 [RECOMMENDED]（AC 4/14d 描述的"900 秒出生的精英"不会发生、类型说明与正文标注不一致、§3.6 阈值 3528 与 AC 的 3528.5 不一致、局长下限应为 6.2、brief 里精英数过时）—— 全部已修
- economy-designer：所有赏金算例（472 / 562 / 400 / 200）和不等式算术核对正确，没有旧的 25% 数字残留；4 条 [RECOMMENDED]（债务例外、收入区间推导、drop_rate = 2.0 的裕量、几处小的一致性）—— 已写入不等式的适用范围和 gold-system 未定
- 修复之后没有再请专家复核第二遍（都是文字修订）。依据创意总监的通过条件，状态改为 Approved；这是条件通过，不是第三轮完整评审。
- 仍然开放（都不阻塞）：门开前 5 分钟的压力、远程射程、炸弹奖励是否打折、道具保底、有债务玩家的拖局激励、商人时间表与金币口径，均已写入文档"未定"。需要新版试玩数据（AC 18）来回答。
Receipt: 未盖（文档在复核之后又改了文字）。
