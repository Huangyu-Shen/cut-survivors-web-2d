# 交接：把 20 张还不生效的辅助卡接进战斗（给另一个 AI）

你是接手实现的 AI。用中文向黄鱼汇报，短，先说结论，不写命令和调试过程。不要派子代理，不要调用别的模型。

## 目标
辅助卡（`template: "passive"`）里，下面 20 张的数值现在没有任何地方读，拿了也没效果。让每张卡的每个数值都真的改变战斗，并有测试证明。已经接好的有：力量（damageBonus）、迅捷（cooldownReduction）、复数（countBonus）、领域（radiusBonus）、弹速（projSpeedBonus）、暴击（critChance、critFactorBonus），在 `src/game/cards/bonuses.ts` 和 `runtime.ts`，照它们的写法。

| 卡 | 数值字段 | 该改变什么 |
|---|---|---|
| p_vitality 体魄 | maxHpBonus（比例） | 最大生命按比例提高，当前生命同比例补上 |
| p_regen 再生 | regenPerSec（最大生命的比例/秒） | 每秒回血 |
| p_armor 护甲 | armorBonus | 固定加护甲 |
| p_shield 护盾 | maxShield | 开局给护盾；用完不自动回 |
| p_evasion 灵巧 | dodgeBonus | 闪避率，命中时按概率完全躲开（走 `hurtHero` 之前判定，用 `run.rng`） |
| p_speed 迅步 | speedBonus（比例） | 主角移速 |
| p_revive 复活 | reviveCount、reviveHpPercent | 死亡时按次数复活，生命回到该比例，之后每次递减见卡面 `text` |
| p_lifesteal 吸血 | lifestealPercent | 己方伤害的这个比例转成生命 |
| p_invuln 无敌帧 | invulnPeriod、invulnDuration | 每隔一段时间进入一段无敌 |
| p_focus 专精 | armorPenBonus | 攻击无视敌人这个比例的护甲，见 `hurtEnemy` |
| p_resonance 共鸣 | resonanceBonus、maxStacks | 同流派重复卡加伤害，最多叠层 |
| p_curse 增压 | summonDamageBonus | 召唤物伤害加成（召唤物做好后才有对象，先把数值接到伤害计算处并写测试） |
| p_duration 延续 | durationBonus | 持续效果时长加成（目前只有召唤物和少数范围卡有时长，接到读 `duration` 的地方） |
| p_magnet 吸引 | rangeBonus | 拾取范围加成 |
| p_slowaura 减速光环 | slowRadius、slowAmount | 主角周围这个半径内的敌人减速（复用 `slowBy`、`slowLeft`） |
| p_growth 成长 | xpBonus | 经验获得加成，见 `src/game/combat/hero.ts` 的 `grantKillRewards` |
| p_greed 贪婪 | goldBonus | 金币收入加成，同上 |
| p_luck 幸运 | offerBonus | 升级选卡多出的候选数，见 `src/game/cards/offers.ts` |
| p_comprehension 悟道 | autoLevelUpChance | 选卡后有概率直接升一级 |
| p_leftover 剩饭 | enemiesPerSummon、summonCount | 每击杀若干只敌人召唤小鬼；召唤物没做好前只接计数并写测试 |

每张卡以 `docs/brainstorms/not-old-not-new/school-refinement-2026-12-06.md` 里的行为说明为准，卡面文字在 `data/cards_*.json` 的 `text`。

## 接线办法
1. 属性类（生命、护甲、护盾、闪避、移速）走 `src/game/player/stats.ts` 的 `compileStats`。现在只有函数、没有人调用：在 `world/run.ts` 里，卡组变化（选卡、商店、剪卡）后重新汇总并写回 `run.player`；基础值来自 `statsFromCharacter`。
2. 其余按“读 `bonuses.ts`”的方式：给 `Bonuses` 加字段，在 `cardBonuses` 里累加，在用到的地方读。
3. 数值全部来自卡片数据，不要在代码里写数。需要新的全局数值（例如回血的起算时机）放 `data/constants.json` 并通过现有的 `run.bulletTuning` 或新的注入表传入，game 层不直接引入 content 的值。
4. 一卡一个测试：拿到之前和之后的差（`tests/unit/game/card-effects.test.ts` 里有写法）。
5. `tests/unit/game/cards/effect.test.ts` 里“已接线”的判断现在靠 `cardBonuses` 的字段；你接的字段如果不在 `Bonuses` 里，要让它也被算作已接线（例如改为从一张“字段 → 接线位置”的表里判断），并把 `SKIPPED_LEVELS_MAX` 下调到实际数，只减不增。

## 硬规矩
- 严禁硬编码；每帧顺序固定：生成 → 移动 → 产出 → 结算伤害 → 清理并记录；一个功能只留一个实现。
- 界面、动画、特效、颜色不碰；缺画面就停下告诉黄鱼。
- 不放宽、不跳过已有测试。
- 单次改动的 `data/card_roster.json` 和 `data/card_pending.json` 不动。

## 流程
1. 新建分支 `feat/passives-<主题>`，一次一组（先属性类，再经济类，再其他）。
2. 本地先 `npm run build:single`，再 `npm test`，全绿。
3. 提交（`feat(cards): ...`），推送，开 PR；`gh pr checks <号> --watch` 退出码为 0 才 `gh pr merge <号> --squash --delete-branch`，然后回 main 拉最新。
4. 不强推，不绕过检查。

## 汇报格式
一句话结论（接好几张、还剩几张），再说玩家会看到的变化，最后写没做完或没验证的地方。
