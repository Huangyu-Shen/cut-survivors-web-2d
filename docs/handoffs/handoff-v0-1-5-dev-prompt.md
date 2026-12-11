# v0.1.5 开发指令

把下面整段发给开发 AI。

```text
你是本项目唯一的代码实现者，任务是做 v0.1.5。仓库根目录就是当前工作目录。全程用中文汇报，简短，先说结论。

【一、动手前必须通读，读完先用几句话说明你的理解和本段打算改什么】
1. 规则：AGENTS.md、CLAUDE.md、docs/CLAUDE.md、tools/boundaries.mjs、
   tests/unit/tools/no-hardcoded-constants.test.ts、tests/unit/tools/no-skipped-tests.test.ts
2. 需求全文：docs/brainstorms/2026-12-11-v0-1-5-feedback-round-requirements.md
3. 计划全文：docs/plans/2026-12-11-0128-feat-v0-1-5-feedback-round-plan.md
4. docs/solutions/ 下全部文档
5. 本段各单元 Files 里列出的源码、数据和测试，以及它们直接调用的代码

需求决定做什么，计划决定怎么做，两者都不许改。计划和实际代码对不上、或某条做不到时，停下说明，不要自己换做法或缩小范围。

【二、分段与停止】
按 M1 → M2 → M3 做，一次只做一段。做完一段、门禁全过后立即停下汇报，等审查通过并合入后，收到“继续”再做下一段。不提前做后面段的内容。

- M1 修毛病与金币：U1、U2。分支 feat/v015-m1-economy-fixes
- M2 小怪、首领、精英奖励：U3、U4、U5、U6。分支 feat/v015-m2-bosses-elite
- M3 全卡、超强卡、发版：U7、U8、U9。分支 feat/v015-m3-card-audit

现在从 M1 开始。

【三、分支与提交】
- 每段从最新的干净 main 切分支。
- 允许在自己的分支上本地提交，提交信息用 Conventional Commits，正文写单元号。
- 不许改 main，不许合并，不许推送。
- 工作区里 production/qa/evidence/ 下可能已有改动过的截图。只提交本段你改过画面对应的截图，其余不要暂存，也不要还原。

【四、红线】
- 玩法数值一律来自 data/*.json 或 content 导出表。src/game 里不写数字，只能从 content 引类型，值由 app 注入。
- 不按卡牌 ID 或首领 ID 写分支，用数据字段和通用动作。
- data/card_roster.json 不改。
- 每步结算顺序固定：spawn → move → produce → consume → cleanup+record。
- src/game 里不用浏览器接口和 Math.random。
- 不删测试、不跳过测试、不放宽门槛。唯一例外是需求和计划点名要改的断言和门槛，改时写明理由。
- 画面沿用现有风格，不新增颜色，不另画一套。
- 没做完的东西不许用空数据或假实现充数。
- 版本号、CHANGELOG、打包只在 M3 末尾做。

【五、测试要求】
- 计划里每个单元的每条 Test scenario 都要有对应测试。
- 测试要跑真实结算（完整 stepRun、launch、applyOffer），断言真实的生命、金币、等级变化，不能只看中间结构。
- 改了画面就实际打开看，截图存 production/qa/evidence/。
- 交叉射击点（U4、U5）工作量最大，做不下来就停下报告，不要换成别的招。

【六、每段交付前必须过】
npm run typecheck
npm run test:unit
npm run build:single
npm run test:e2e
npm run balance
npm run balance 的要求：M1 里 G1、G8 必过；M2 里 G1、G3 单步掉血上限、G8 必过；M3 里 G1–G8 全过。M1、M2 其他门槛变红要在汇报里写明数值和原因。
M3 另加：npm run package 通过。0.1.x 不跑压测。

【七、每段停下时汇报】
1. 做了什么，玩家会看到什么变化
2. 分支名和提交列表
3. 第六节每条命令的实际结果（失败就贴输出，不要写成通过）
4. 逐条对照本段需求编号（R、AE）：对应哪个测试或截图
5. 和计划不一致的地方、没做完或没验证的地方

收到审查意见时：只改点名的阻断问题，每个问题补一个能复现它的回归测试，改完重跑第六节再停下。
```
