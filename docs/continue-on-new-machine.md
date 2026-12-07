# 换电脑后怎么接着做

写给下一台电脑上的 Claude（和黄鱼本人）。先读这一页，再动手。

## 1. 十分钟接上

```powershell
git clone https://github.com/Huangyu-Shen/cut-survivors-web-2d.git
cd cut-survivors-web-2d
npm ci
npx playwright install chromium
npm run typecheck
npm run test:unit
```

- 需要 Node.js 22.12 或更高（推荐 24）、`gh`（GitHub 命令行，已登录）。
- 全部测试：`npm test`（单元 + 浏览器）。2026-12-07 在上一台电脑上：单元 651 通过、90 跳过；浏览器 21 通过。
- 手玩：`npm run dev`，打开 `?manual=1&seed=7&scene=play` 直接进战斗。
- 浏览器里有测试入口 `window.game`（`scene`、`state`、`press`、`hold`、`step(n, draw)`），自动试玩靠它。

## 2. 不在仓库里、要手动带走的东西

仓库只存代码和文档。下面这些在用户目录里，换电脑后要自己带：

| 东西 | 位置（上一台电脑） | 作用 |
|---|---|---|
| 黄鱼的全局工作规矩 | `C:\Users\HuangyuShen\.claude\CLAUDE.md` | 汇报语气、先问什么后问什么、子代理规则 |
| 自动记忆 | `C:\Users\HuangyuShen\.claude\projects\D--project-cut-survivors-web-2d\memory\` | 两条：路线、界面归 Claude。内容已抄在下面第 3 节，丢了也不影响 |
| 自己写的技能 | `C:\Users\HuangyuShen\.claude\skills\`（如 `git-push-project`） | 一键提交推送 |
| 插件 | compound-engineering 等 | `ce-plan`、`ce-work` 用 |

新电脑上没有这些，也能做事：下面第 3 节已把必须遵守的规矩写全了。

## 3. 已拍板的规矩（不要再问）

**怎么跟黄鱼说话**
- 一律中文，短，先说结论，语气温和。不报文件名、不讲代码、不用术语。
- 黄鱼行动不便，不能操作浏览器；需要点网页的事一律自己做。
- 做完直接提交、合并、验证，不回头要确认。只有删除数据、花钱、对外发送、改产品方向才先问。
- 不主动派子代理和 Gemini；只有黄鱼明说要独立构思时才派。

**产品**
- 路线：网页版做成完整游戏 → Unity 2D（Steam）→ 3D → VR。本仓库只做网页版，数值和规则要便于以后搬走。
- 持卡攻击 6 格、辅助 6 格；剪掉的已持有卡继续生效但不占格。
- 开局几十只怪，后期上千只；只做御剑者；三层三个 BOSS；BOSS 战小怪减半并设上限；按住鼠标左键移动默认开；没有障碍物。
- **六个流派全部做完，再发给朋友。**

**分工**
- 界面、动画、特效、新画面：只有 Claude 做，沿用现有纸片风格，不新增颜色。其他 AI 只做数据、规则、接线。
- 所有玩法数值进 `data/*.json`，不写死在代码里（CLAUDE.md 的“严禁硬编码”）。
- 每步顺序固定：生成 → 移动 → 产出 → 结算 → 清理记录。

**每个改动的流程**：新分支 → `npm run build:single` → `npm test` → 提交（结尾带 `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`）→ 推送 → `gh pr create --body-file` → `gh pr checks N --watch` 全绿 → `gh pr merge N --squash --delete-branch` → 回主线 `git pull --ff-only`。只改文档的提交可以直接推主线。

## 4. 现在做到哪

已合并到主线：真飞行的飞剑、读数据的升级经验和掉落、敌人共用贴图绘制、8 张攻击卡类型、辅助卡接线管道、敌人真行为加预警、刷怪升温曲线、BOSS 生命基线、平衡机器人、18 张辅助卡接线（PR 35–38）。

没做完（对照 `docs/plans/2026-12-06-2200-feat-finish-friend-build-plan.md`）：

| 项 | 谁做 | 状态 |
|---|---|---|
| U21 精英怪（游猎型 3:00、镇卫型 5:00） | Claude | 没做，**下一件事** |
| U25 召唤、反击、经济卡逻辑 | 另一个 AI | 交接文档 `docs/handoffs/handoff-ai-summons.md` 已写好，**结果未回** |
| 召唤物形象和动画 | Claude | 等逻辑合并后做 |
| U26 回血、吸铁、炸弹掉落物；精华选项生效 | Claude | 没做 |
| U27 BOSS 补齐（BOSS1 招式对齐设计文档 4.2；终律核心加“牵引”） | Claude | 没做 |
| `p_luck`（幸运）：选卡界面只显示 3 张，要加候选位置 | Claude | 停手等界面 |
| `p_duration`（延续）：目前没有系统读“持续时间” | 等召唤物 | 停手 |
| `w_erase`（抹除）：唯一没数据的卡，敌方弹幕已有，可做 | Claude | 没做 |
| U28 画面声音：环绕剑刃转圈、召唤物形象、伤害面板、声音设置、首次游玩指引、结算页复制战报 | Claude | 没做 |
| U29 真显卡压力测试 | 需要黄鱼的电脑 | `npm run stress`，两块显卡各跑一遍，约 3 分钟别碰电脑 |
| U30 打包与验收 | Claude | 最后做 |
| 再调平衡 | Claude | 机器人 6 局里 4 局死在第一层，“20–25 分钟通关”没验证；BOSS1 战 54–174 秒 |
| 欠账 | Claude | `src/game/combat/hero.ts` 里 `INVULN_TIME`、`HERO_RADIUS` 写死，要搬进数据 |

## 5. 容易踩的坑

- 改敌人行为会让现有平衡作废，平衡最后再调。
- 真显卡性能只在无显卡环境量过；到黄鱼的电脑上必须跑 `npm run stress`。
- 混合换行符：在 Windows 上编辑文件前先统一成一种，别让一个文件里 CRLF 和 LF 混着。
- 浏览器截图用 `.claude/scripts/page-shot.sh`；Playwright 浏览器没装时先 `npx playwright install chromium`。
- 钩子会提醒“写死数值”，要听：搬进 `data/`。
- 远程分支里有很多已合并的旧分支（`feat/...`），可以以后清理，现在不影响。

## 6. 文档地图

| 想知道 | 看 |
|---|---|
| 要做什么、做到什么算完 | `docs/plans/2026-12-06-0129-feat-first-friend-playtest-plan.md`（产品要求 R1–R29） |
| 剩下的活和顺序 | `docs/plans/2026-12-06-2200-feat-finish-friend-build-plan.md` |
| 模块怎么分 | `docs/architecture/architecture.md`，`tools/boundaries.mjs` 自动检查 |
| 某张卡、某个敌人、某个 BOSS 的设计 | `docs/brainstorms/not-old-not-new/` |
| 给其他 AI 的交接 | `docs/handoffs/handoff-ai-cards.md`、`docs/handoffs/handoff-ai-passives.md`、`docs/handoffs/handoff-ai-summons.md` |
| 看过的画面证据 | `production/qa/evidence/` |
