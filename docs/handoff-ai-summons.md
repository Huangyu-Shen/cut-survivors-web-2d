# 交接：召唤、反击、经济卡的战斗逻辑（给另一个 AI）

你是接手实现的 AI。用中文向黄鱼汇报，短，先说结论，不写命令和调试过程。不要派子代理，不要调用别的模型。

## 目标
16 张卡有数据、没有战斗行为：召唤 11 张、反击 1 张、经济 4 张。做成真的会生效，并有测试。**形象和动画由 Claude 做，你只做规则和数据**：召唤物在战斗里是一份“单位表”，你提供位置、朝向、种类、剩余时间，不画东西。你的 PR 合并时，召唤物暂时没有形象，这是预期的；Claude 随后接画面。

| 卡 | 数值字段 | 行为 |
|---|---|---|
| w_drone 无人机 | duration、fireRate、range、bulletCount | 自动追击最近敌人并射击 |
| w_turret 炮台 | duration、fireRate、range、bulletSpeed | 原地不动，持续射击 |
| s_bull 冲锋牛 | chargeSpeed、chargeInterval | 每隔一段直线冲锋，撞到的敌人受伤 |
| s_duck 战地鸭 | count=3、attackInterval、moveSpeed | 三只，近身啄 |
| s_firefly 分裂萤 | splitCount、fireRate | 死亡时分裂成小萤 |
| s_mistletoe 灵植 | fireRate、range | 原地，抽打范围内敌人 |
| s_imp 小鬼 | explosionRadius、speed | 冲向敌人自爆 |
| s_hopper 跳跃兔 | hopInterval、hopHeight | 每次跳到敌人头顶踩踏，伤害在落点 |
| s_boar 寒冰猪 | slowPercent、slowDuration、fireRate | 吐冰，命中的敌人减速（复用敌人的 `slowBy`、`slowLeft`） |
| s_hero 英灵 | attackInterval、inheritPercent | 近战，继承主角这个比例的属性 |
| s_cerberus 三首犬 | headCount、fireRate、range | 三个方向同时吐火 |
| w_retaliate 反击 | cooldown、damage、radius | 被击中时（`hurtHero` 真的扣到血）对附近敌人造成范围伤害，带冷却 |
| e_gamble 赌运 | killInterval、minGold、maxGold | 每击杀若干只，随机得金币（用 `run.rng`） |
| e_idle 驻足生财 | goldPerSec、moveThreshold | 原地不动时每秒得金币 |
| e_roam 奔走生财 | goldPerSec、moveThreshold | 持续移动时每秒得金币 |
| p_chest 补给箱 | goldAmount、goldInterval | 每隔一段得金币 |

卡面文字在 `data/cards_summon.json`、`data/cards_guard.json`、`data/cards_functional.json` 的 `text`；设计说明见 `docs/brainstorms/not-old-not-new/school-refinement-2026-12-06.md` 和 `encounters-characters-2026-12-06.md`。

## 做法
1. 召唤物放 `src/game/summons/`，单独一个模块：数据结构 `Summon { kind, x, y, hp, timeLeft, ... }`，列表挂在 `Run` 上（`run.summons`），在每步的“产出”阶段行动，伤害一律通过现有的 `hurtEnemy` / `launch`（`combat/bullets.ts`）结算，不另写扣血。
2. `summon` 模板的行为（`src/game/cards/summon.ts`）：每次冷却到了就按 `count` 召唤；超过同类上限时不再召唤（上限放 `data/constants.json`，不要在代码里写数）。再次部署时间要能被读出来（图鉴要显示）。
3. 经济和反击是 `economy`、`trigger` 模板，规则读卡片数值，需要的全局状态放 `Run`；金币通过现有的 `run.gold` 增加。
4. 召唤物被剪走（卡被剪后变成 BOSS 的招）：被剪的召唤物无经验、无金币、无掉落，也不触发分裂（见遭遇文档 §2.1）。
5. 每张卡一个测试：召唤出来、行动、死亡或超时消失、再部署。`tests/unit/game/card-effects.test.ts` 里有测试写法可抄。
6. `tests/unit/game/cards/effect.test.ts`：把已完成的模板从 `PLACEHOLDER_TEMPLATES` 里去掉，让它们走“不跳过”的生效检查；`SKIPPED_LEVELS_MAX` 同步下调，只减不增。

## 硬规矩
- 严禁硬编码；每帧顺序固定：生成 → 移动 → 产出 → 结算伤害 → 清理并记录；一个功能只留一个实现。
- 界面、动画、特效、形象、颜色不碰；缺画面就停下告诉黄鱼。
- 不放宽、不跳过已有测试；不改 `data/card_roster.json`。
- 召唤物的数量要有上限，千只敌人的战场不能被召唤物拖垮（同屏召唤物总数上限放数据里）。

## 流程
1. 新建分支 `feat/summons-<主题>`，一次一组（先射击类：无人机、炮台、灵植、寒冰猪、三首犬；再近战和冲锋类；最后反击和经济）。
2. 本地先 `npm run build:single`，再 `npm test`，全绿。
3. 提交（`feat(cards): ...`），推送，开 PR；`gh pr checks <号> --watch` 退出码为 0 才 `gh pr merge <号> --squash --delete-branch`，然后回 main 拉最新。
4. 不强推，不绕过检查。

## 汇报格式
一句话结论（做完几张、还剩几张），再说玩家会看到的变化，最后写没做完或没验证的地方；明确列出“还缺形象”的召唤物，交给 Claude。
