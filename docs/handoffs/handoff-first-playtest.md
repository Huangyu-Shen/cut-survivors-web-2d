# 交接说明：第一次朋友试玩版

给接手实现的 AI。照这份和实现计划做，用中文向黄鱼汇报，简短、先说结论。

## 先读

1. `docs/plans/2026-12-06-0129-feat-first-friend-playtest-plan.md`：要做什么（Product Contract）、怎么做（Planning Contract、U1–U15）。
2. `docs/architecture/architecture.md`：模块划分。`tools/boundaries.mjs` 会检查。
3. 做某张卡、某个敌人、某个 BOSS 前，读 `docs/brainstorms/not-old-not-new/` 里对应的段落。

## 已经打好的地基

| 内容 | 位置 | 怎么接 |
|---|---|---|
| 唯一的伤害结算 | `src/game/combat/damage.ts`、`record.ts` | 任何伤害都走它，不在别处减血。现有 `combat.ts` 里的样品扣血在 U1、U4 换掉 |
| 卡牌格式和读取校验 | `src/content/cards.ts` | 每个流派一个 `data/cards_<school>.json`，新文件加进 `allCards()` |
| 卡牌名单 | `data/card_roster.json`（87 张） | 不改。它来自卡表 |
| 未完成清单 | `data/card_pending.json` | 做完一张就删掉它，并把测试里的 `PENDING_MAX` 同步调低 |
| 卡牌行为接口 | `src/game/cards/behaviour.ts` | 新效果给 `CardWorld` 加方法，一局状态和测试各实现一份 |
| 生效检查 | `tests/unit/game/cards/effect.test.ts` | 现在只看弹体。加别的模板时扩展它记录的结果 |
| 样例 | `src/game/cards/projectile.ts`、追踪剑、飞剑连射 | 照它写其他模板 |

还没做的：一局状态（U1）、属性汇总、敌人、剪卡规则、BOSS 行为、商店规则，以及界面和动效之外的其余全部。追踪剑和飞剑连射只有玩家版的发射行为，分裂、回环、回头补射、姿态特性和 BOSS 招还没实现。它们的数值是起点。

## 界面、动画和特效：已经做好，只准接数据

黄鱼指定这部分由 Claude 完成。你只把一局状态换算成下面的数据传进去，**不改样式、不改动画时间、不另画一套、不新增颜色**。缺一种画面时停下告诉黄鱼，不自己补。

看效果：

```powershell
npm run dev
```

然后打开 `/gallery.html`（所有界面）和 `/fx.html`（所有战场动效）。两页的脚本 `src/devtools/gallery/main.ts`、`src/devtools/fx/main.ts` 就是用法示例。定稿截图在 `production/qa/evidence/paper-ui/`。

| 要做的画面 | 用什么（`src/ui`） | 用在 |
|---|---|---|
| 战斗界面、经验条、生命、卡槽、BOSS 血条、屏幕边缘指路 | `makeHud(...).update(HudView)` | U5、U6、U8 |
| 升级三选一、剪卡确认、剪刀动画、卡贴到 BOSS | `showChoice`，返回玩家选了什么 | U5、U7 |
| 选姿态、商人、暂停、结算、标题 | `showSheet` | U1、U8、U13 |
| 提示条：兽潮、精英、BOSS、商人到来、新手提示 | `banner` | U4、U6、U8、U13 |
| 设置、图鉴、伤害记录 | `showSettings`、`showCodex`、`showDamage` | U13 |

| 要做的动效 | 用什么（`src/render`） |
|---|---|
| 主角、BOSS（含贴卡、受击）、传送门、环绕飞剑 | `makeHero`、`makeBoss`、`makePortal`、`makeBlades` |
| 精英、召唤物、商人、金币和道具 | `makeElite`、`makeSummon`、`makeMerchant`、`makePickup` |
| 挥剑、范围、闪电、光束、爆炸、格挡 | `Attacks` |
| 危险预警 | `Hazards.draw`；形状用 `src/core/hazard.ts`，命中判定用同一份形状 |
| 击杀碎纸、打击、升级、BOSS 死亡 | `Bursts` |
| 震屏、受伤红边 | `Camera` |
| 图层顺序 | 照 `src/render/fx/stage.ts` |

成百上千的小怪、子弹、经验和伤害数字沿用 `src/render/horde/` 的粒子做法，不要给每只怪建一个独立图形。

接线时注意：`showChoice`、`showSheet` 和设置类界面打开期间，一局时间要停住；设置里关掉震屏时不调用 `Camera.shake`。

## 顺序

U1 → U2 余下部分（属性汇总、事件）→ U3 余下部分 → U4 → U5 → U6 → U7 → U8 → U9，然后 PR2、PR3。一次只做一个 U，做完提交。

## 每个 U 做完前必须过

```powershell
npm run typecheck
```

```powershell
npm test
```

- 计划里该 U 的每条测试场景都有对应测试。
- 在浏览器里实际打开玩一遍，界面和画面截图存进 `production/qa/evidence/`。画布文字用有窗口的浏览器判断。
- 合并前 GitHub 的 `check` 通过。

## 不许做

- 删测试、跳过测试、放宽检查、调高 `PENDING_MAX`。
- 在 `src/game/` 里用浏览器接口或 `Math.random`。
- 改 Product Contract。发现需求做不通时停下问黄鱼。
- 把没实现的卡写成空数据充数。
- 改 `demo/` 和 `old-design/`。

## 要问黄鱼的事

删数据、花钱、对外发送、改产品方向、密钥和权限。其他自己决定。

## 回来验收

每个合并请求做完后，可以让更强的模型只做审查：对照计划看差异、跑检查、实际玩一局。这比让它从头写省额度得多。

## 发给接手 AI 的话

> 读 `docs/handoffs/handoff-first-playtest.md`，按它接手实现。从 U1 开始，一次做一个单元，做完告诉我结果。
