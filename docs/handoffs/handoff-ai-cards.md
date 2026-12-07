# 交接：把 27 张占位卡做成真的（给另一个 AI）

你是接手实现的 AI。用中文向黄鱼汇报，短，先说结论，不写命令和调试过程。不要派子代理，不要调用别的模型。

## 目标
`data/card_pending.json` 里还有 27 张卡只有占位行为（环绕、召唤、触发、经济、被动）。把它们做成真的会生效、会被测试看到的卡，每做完一张就从清单里删掉，并在同一个提交里把 `tests/unit/game/cards/effect.test.ts` 的 `PENDING_MAX` 同步调低。完成后清单为空，被跳过的测试随之变成真测试。

## 先读
1. `docs/handoffs/handoff-first-playtest.md`：地基、哪些能接、哪些不准碰。
2. `docs/architecture/architecture.md`，`tools/boundaries.mjs` 会检查模块边界。
3. 每张卡的原始设计在 `docs/brainstorms/not-old-not-new/` 对应段落；做之前先读，不凭印象。
4. 样例：`src/game/cards/projectile.ts`、追踪剑、飞剑连射。占位在 `src/game/cards/orbit.ts`、`summon.ts`、`economy.ts`、`runtime.ts`。
5. 飞行与命中：`src/game/combat/bullets.ts`；伤害只走 `src/game/combat/damage.ts`，不在别处减血。

## 硬规矩
- 严禁硬编码：伤害、冷却、半径、阈值、时长全部放进 `data/cards_*.json` 或常量表，行为代码只读参数。game 层不直接引入 content 的值，由 app 层注入。
- 每帧顺序固定：生成 → 移动 → 产出 → 结算伤害 → 清理并记录。不要跨阶段。
- 同一功能只留一个实现；第二次出现才抽公共模块。
- 界面、动画、特效、颜色：不改、不新增、不另画。缺画面就停下告诉黄鱼。
- 每张卡要有单元测试（`tests/unit/`），测试名用平实的话写场景和结果；不得跳过或放宽已有测试。
- 修了错的东西要先看测试失败再修好。

## 流程
1. 新建分支 `feat/cards-<主题>`，一次一组同模板的卡（例如先做环绕类）。
2. 做完先在本地跑 `npm run build:single` 再跑 `npm test`，必须全绿。
3. 提交，信息写 `feat(cards): ...`，推送，开 PR。
4. 用 `gh pr checks <号> --watch` 等 CI，退出码 0 才 `gh pr merge <号> --squash --delete-branch`，然后回 main 拉最新。
5. 不要强推，不要绕过检查，不要改 `data/card_roster.json`。

## 汇报格式
一句话结论（做完几张、还剩几张），再说玩家会看到的变化，最后写没做完或没验证的地方。不用术语。
