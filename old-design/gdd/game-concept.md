# Game Concept: Cut Survivor

*Created: 2026-11-20*
*Status: Draft*

---

## Elevator Pitch

> 一款俯视角割草肉鸽：升级时你可以"剪掉"一张卡，它永久离开卡池，却会变成每层 BOSS 的一部分。你一点点叠出越来越强的构筑，也亲手塑造了最后要面对的敌人。

---

## Core Identity

| Aspect | Detail |
| ---- | ---- |
| **Genre** | survivors-like（Vampire Survivors-like）· 俯视角割草肉鸽 |
| **Platform** | PC（Steam）；不做手机版和网页版，首版不做手柄 |
| **Target Audience** | 见 Target Player Profile |
| **Player Count** | 单人 |
| **Session Length** | 一局 3 层、每层约 7 分钟，约 20–25 分钟 |
| **Monetization** | 买断制（Steam 商业作品；定价未定） |
| **Estimated Scope** | Large（12 个月上架，第 6 个月范围取舍；solo，借助 AI；中英文） |
| **Comparable Titles** | Vampire Survivors、Brotato；销量和玩家规模：not researched |

---

## Core Fantasy

我亲手一点点叠出一个越来越强的构筑，也亲手塑造了最后要面对的敌人。

爽感是持续叠加的：每一分钟都看得见自己比上一分钟更强，玩家放松、进入心流，同时始终有一点"现在选这个还是那个"的取舍。别的割草游戏里，被放弃的东西就消失了；在这里，放弃的东西会回来找你。

---

## Unique Hook

像 Vampire Survivors，而且你每一次"剪掉"的卡，都会变成每层 BOSS 的招式。

- 一句话可讲清：剪掉的卡离开卡池，转移给每层 BOSS。
- 与核心幻想直接相连：取舍的代价是可见的、能在 BOSS 战前就感觉到的（精英、碎片飞入 BOSS）。
- 影响玩法，不只是画面：规则见 `design/gdd/cut-boss.md`（只转移行为版，不叠数值加成；行为数量和强度由 `cut_decay` 与剪卡次数约束）。

---

## Player Experience Analysis (MDA Framework)

### Target Aesthetics (What the player FEELS)

| Aesthetic | Priority | How We Deliver It |
| ---- | ---- | ---- |
| **Sensation** | 1 | 持续叠加的清屏爽感；几何图形的清晰反馈，命中线段、击杀碎裂，剪卡时一道线切开画面 |
| **Fantasy** | 6 | "塑造自己的敌人"的作者感 |
| **Narrative** | N/A | 无剧情 |
| **Challenge** | 4 | 难度来自选择而非惩罚；BOSS 最多带 3/5/6 张被剪卡，保证"更难但打得过" |
| **Fellowship** | N/A | 单人，不做多人和联网排行榜 |
| **Discovery** | 5 | 卡牌联动与构筑发现 |
| **Expression** | 2 | 构筑自由，剪卡取舍 |
| **Submission** | 3 | 放松的心流；战斗里放松，纠结放在暂停的升级界面 |

### Key Dynamics (Emergent player behaviors)
- 玩家会在升级时权衡"这张卡现在有用，还是留着会让 BOSS 更难"。
- 玩家会为 BOSS 战有意识地"设计"要剪什么。
- 玩家会试探不同卡的组合，找联动。
- 玩家会选择何时召唤 BOSS：早打赏金高，晚打构筑更成熟。

### Core Mechanics (Systems we build)
1. 自动攻击加敌人潮（移动、走位，武器自动打向最近的敌人）
2. 升级三选一
3. 剪卡：剪掉的卡永久离开卡池，BOSS 获得它的行为版
4. 传送门与狂暴计时：玩家自己决定何时召唤每层 BOSS
5. 局内金币与商人：赏金、买卡、回血、刷新

---

## Player Motivation Profile

### Primary Psychological Needs Served

| Need | How This Game Satisfies It | Strength |
| ---- | ---- | ---- |
| **Autonomy** | 选卡与剪卡，何时召唤 BOSS | Core |
| **Competence** | 温水煮青蛙式地越来越强；打得过的 BOSS | Core |
| **Relatedness** | 单人游戏，联网排行榜不做 | Minimal（已知缺口，首版接受） |

### Player Type Appeal (Bartle Taxonomy)
- [x] **Achievers** — 看着构筑变强、击败 BOSS，解锁内容（主要）
- [x] **Explorers** — 试卡牌组合，发现联动（次要）
- [ ] **Socializers** — 不服务
- [ ] **Killers/Competitors** — 不服务（无 PvP、无排行榜）

### Flow State Design
- **Onboarding curve**: 前 1 分钟空场、慢速敌人、约 20 秒升到第 2 级并第一次见到三选一和剪卡按钮；第 2–3 分钟开始有压力。
- **Difficulty scaling**: 渐进、提前预告；第一波高压（刷怪数量翻倍）和狂暴都是可预期的，不会突然跳一档。
- **Feedback clarity**: 每次变强都看得见（画面上多一层形状，见 Visual Identity Anchor）。
- **Recovery from failure**: 一键重开；每次死亡都应能归因到一个选择。

---

## Core Loop

### Moment-to-Moment (30 seconds)
移动躲避，武器自动攻击，击杀掉落宝石并自动吸取。每一刀都有清晰反馈，敌人成片倒下。

### Short-Term (5-15 minutes)
升级暂停，三选一或剪卡；第 2–3 分钟压力上来；商人出现；找到传送门，决定何时召唤 BOSS；打败 BOSS 通关，或生命归零失败。"再来一局"从想看自己剪出的 BOSS 长什么样开始。

### Session-Level (30-120 minutes)
3–8 局。自然停点在每局结算画面；回来的理由是"试另一种构筑"、解锁新卡和攒钱买角色。

### Long-Term Progression
首版做解锁：达成目标解锁新卡，带出的金币购买角色；不加永久数值。

### Retention Hooks
- **Curiosity**: 没试过的卡牌组合；被剪出的不同 BOSS
- **Investment**: 解锁的卡、攒下的金币和角色
- **Social**: 不适用
- **Mastery**: 更好的取舍、更早召唤 BOSS 拿更高赏金

---

## Game Pillars

### Pillar 1: 每分钟都看得见自己更强
变强是连续的、看得见的，不会出现非自愿的倒退（玩家主动剪卡是自己选的代价，不算倒退）。

*Design test*: 在"这次升级只给更多数值"和"这次升级改变我的打法或画面"之间，选能被看见的；不允许出现玩家没选择的构筑倒退（诅咒、被动掉等级这类非自愿的倒退），主动剪卡除外。

### Pillar 2: 剪掉的东西会回来找你
剪掉的卡会变成每层 BOSS 的一部分，后果在 BOSS 战前就能感觉到。

*Design test*: 在"后果藏到最终战才揭晓"和"当场及随后几分钟就能看到后果"之间，选后者；在"白送力量"和"可读代价"之间，选代价。

### Pillar 3: 放松而公平
战斗里放松进入心流，纠结放在暂停的升级界面；压力渐进、提前预告；难度来自选择，不来自惩罚。

*Design test*: 每一次死亡，玩家都能指出是哪个选择导致的；无法归因的死亡（屏幕外伤害、看不清的弹幕、强度突然跳一档）都违反本支柱。

### Pillar 4: 一眼读懂
任何时刻都能一眼看出"这是什么、是敌是友、被剪过什么"。

*Design test*: 在"更炫的特效"和"更清晰的轮廓"之间，选清晰。

### Anti-Pillars (What This Game Is NOT)
- **NOT 硬核惩罚**: 一上来就难、不可归因的死亡、永久丢失进度，会损害"放松而公平"。
- **NOT 数值膨胀的 BOSS**: 被剪的卡只转移行为，不叠加数值，否则"取舍的代价"退化成数字游戏。
- **NOT 必刷的局外养成**: 局外只解锁卡和角色，不加永久数值。
- **NOT 范围膨胀**: 固定 3 层，不做无尽模式，不做联网排行榜和多人。

---

## Visual Identity Anchor

方向 A「剪裁冷暖」为底，加方向 B 的「叠加看得见」。

- **一句话视觉规则**: 形状说身份，色温说阵营，剪痕说代价；你变强的每一步，画面上都要多长出一层看得见的形状。有歧义时，选玩家一眼能读出"这是什么、敌友、被剪过什么"的那个。
- **支撑原则**（详见 `design/art/art-bible.md` 第 1 节）: P1 轮廓先于装饰；P2 色温即阵营；P3 剪痕必须看得见；P4 叠加看得见（待补进美术规范）。
- **色彩哲学**: 冷色代表玩家和友方，暖色代表敌人和危险，淡金只代表钱；地面是整屏最暗的东西；暖色不能当装饰。
- **待回头改美术规范**: 加 P4；放宽友方特效的同屏饱和色相上限（现为 2 族）；为玩家加描边外光或轮廓脉冲作形状保底；确认压力暗角不遮挡边缘敌人；量化射手琥珀与淡金的色相差。

---

## Inspiration and References

| Reference | What We Take From It | What We Do Differently | Why It Matters |
| ---- | ---- | ---- | ---- |
| Vampire Survivors | 自动攻击、升级三选一的节奏 | 每次取舍都会变成每层 BOSS 的一部分 | 验证了"持续叠加的爽"这个体验可行 |
| Brotato | 小尺寸下高辨识度的矢量风 | 纯几何、无卡通脸 | 验证了几何矢量风的可读性 |
| 通神榜、土豆兄弟、雨中冒险 2、冒牌英雄 | 卡牌库和构筑的参考条目（见 `docs/builds_references/`） | 按世界观流派重新整理 | 提供卡池的素材来源 |

**Non-game inspirations**: 中国剪纸（纯剪影、负空间、折叠对称）、Geometry Wars 的细线框与暗地面、Superhot 的阵营色只给一方（详见美术规范第 9 节）。

---

## Target Player Profile

| Attribute | Detail |
| ---- | ---- |
| **Age range** | 未调研（待定） |
| **Gaming experience** | 中核（熟悉割草类，愿意研究构筑） |
| **Time availability** | 20–25 分钟一局 |
| **Platform preference** | PC（Steam） |
| **Current games they play** | Vampire Survivors、Brotato 一类 |
| **What they're looking for** | 放松的割草爽感，加一点有后果的取舍 |
| **What would turn them away** | 一上来就很难、必刷的养成、看不清的画面 |

---

## Technical Considerations

| Consideration | Assessment |
| ---- | ---- |
| **Recommended Engine** | Unity 6.6，C#，URP 2D（用户 2026-11-26 决定从 Godot 改用；求职作品集需要 Unity C#） |
| **Key Technical Challenges** | 大量敌人和子弹下保持 60 fps（对象池、不做敌人间物理碰撞，需压力测试）；由被剪卡的行为版动态组合 BOSS（本质是内容量问题）；碎片飞入与切屏效果（先做便宜版） |
| **Art Style** | 2D 纯几何矢量，大部分图形由代码绘制 |
| **Art Pipeline Complexity** | Low（位图很少） |
| **Audio Needs** | Moderate（音效反馈对"爽感"重要；音乐待定） |
| **Networking** | 无 |
| **Content Volume** | MVP 卡池约 16–25 张，每张都配可运行的 BOSS 行为版；完整 131 张卡池冻结到后续 |
| **Procedural Systems** | 无关卡生成；敌人与卡牌抽取有随机 |

性能目标：60 fps（帧预算 16.67 ms），不设上限；draw call 与内存上限待实测后设。引擎细节中项目引擎参考未覆盖的部分，一律标为未验证。

---

## Risks and Open Questions

### Design Risks
- 剪卡"只是多一个按钮"（Kill condition）：剪卡两轮调整后仍无感，就放弃这个钩子。
- 首版不加永久数值成长。
- 4 个行为版同时出招时画面读不清。

### Technical Risks
- BOSS 组合器：MVP 卡池有多大，BOSS 招式脚本就有多少（技术总监评为最高风险，主要是内容和平衡）。
- 卸载"已拥有的卡"时的状态清理（残留的召唤物、计时器、属性修正）。
- 性能：宝石、伤害数字等小实体数量容易被忽略。
- 数据漂移：`tags[0]` 混有一次性中文标签使 `cut_decay` 同类判断失效；`w_homing`、`w_wave` 的 `boss:` 仍是旧写法；`p_comprehension` 的 `boss:` 违反"不叠数值"。
- 本机 Unity 编辑器版本已确认为 6000.6.11f1（见 `docs/engine-reference/unity/VERSION.md`）。

### Market Risks
- 割草类竞争情况：not researched。
- 目标玩家规模和愿望单需要的积累时间：not researched。

### Scope Risks
- 第一个游戏、solo、约一年，估算无速度数据（制作人评为 OPTIMISTIC；首次做游戏的实际耗时常见是估算的 1.5–2 倍）。
- `full` 流程自身要花的文档时间（缺的 5–6 份 GDD、架构文档、UX 规格，粗估 4–8 周）不在原估算内。
- 商业版必需项（音频、设置、存档、本地化）要排进分档。
- Steam 上架的时间要求（付费后约 30 天等待、"即将推出"页至少 2 周）来自已有知识，未联网核实，排期前需对照 Steamworks 文档。

### Open Questions
- 剪卡在 Unity 里是否真的让 BOSS 产生可感知的变化？——BOSS 组合器垂直切片（1–2 周）并找外部玩家测。
- 600 个以上实体能否在 16.67 ms 内？——性能压力测试（1–3 天）。
- 新增一张卡的 BOSS 版"只加数据、不写新代码"的比例能否达到 70% 以上？
- 卡牌扩充计划与第 6 个月取舍时的最低内容量。

---

## MVP Definition

**Core hypothesis**: 玩家觉得"剪卡会改变每层 BOSS"这个取舍，让每一次升级都比普通 survivors 更纠结，并且一整局放松又爽。

**Required for MVP**:
1. 一整局从头到尾：移动、自动攻击、敌人潮（4 类）、升级三选一
2. 剪卡：被剪的卡永久离开卡池，BOSS 获得行为版
3. 传送门与狂暴计时，BOSS 召唤与吸收，通关与失败画面，一键重开
4. 局内金币与商人（简化版）
5. 卡池约 16–25 张，每张配可运行的 BOSS 行为版，基于 5–8 个可参数化的招式原型

**Explicitly NOT in MVP**:
- 债务系统（推迟）
- 局外解锁（卡和角色）
- 需要专门脚本的复杂 BOSS 招式卡（如 cerberus、bunny）
- 完整 131 张卡池

### Scope Tiers (if budget/time shrinks)

时间为作者的粗估，无速度数据，制作人评审为 OPTIMISTIC，已按其建议重排。

| Tier | Content | Features | Timeline |
| ---- | ---- | ---- | ---- |
| **验证关口** | Unity 里的核心切片：一层，约 6 张卡 | 移动、攻击、升级、剪卡、BOSS 吸收，加敌人数量压力测试，外部玩家测 Kill condition | 第 8–10 周；第 3 个月核心验证 |
| **Tier 1（MVP）** | 完整 3 层，卡牌保底 80 张、冲 120 张以上（不设上限，不注水；第 6 个月至少 60 张） | 见上；加角色选择、局外解锁（只解锁卡和角色）、音频、设置、存档、本地化（中英） | 到第 6 个月完成核心并做范围取舍 |
| **上架准备（交错进行）** | Steam 商店页、构建 | 第 4–5 个月付费并上线商店页；最后 6–8 周固定留给上架与打磨 | 贯穿 |
| **Tier 2（有条件）** | 更多卡、角色、地图、BOSS | 扩充内容 | 视第 6 个月进度 |
| **Full Vision** | 内容冻结在第 9 个月，之后只打磨和发布 | 完整打磨的商业版 | 第 10–12 个月 |

**第 6 个月决策点**：如果 Tier 1 还没完成，直接走"Tier 1 加上架准备"，Tier 2 整体放到发售后。

---

## Next Steps

- [ ] 回头改美术规范：加 P4「叠加看得见」，放宽友方特效色相上限，补玩家形状保底（`/art-bible` 补改）
- [ ] `/map-systems`：拆系统、排依赖、生成 `design/gdd/systems-index.md`
- [ ] `/design-system`：补缺的系统 GDD（敌人与关卡节奏、升级选卡、传送门、商人、HUD 与结算）
- [ ] 清理卡池数据：`tags[0]`、`boss:` 字段，冻结完整卡池，选定 MVP 卡集
- [ ] `/review-all-gdds` 与 `/consistency-check`
- [ ] 性能压力测试与 BOSS 组合器垂直切片（`/prototype`）
- [ ] 补平台与性能预算：`draw_call_limit`、`memory_ceiling_mb`（实测后）
- [ ] `/create-architecture` 起，走技术准备阶段
