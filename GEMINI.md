# Gemini / Antigravity 项目规则（AGY IDE & AGY CLI 入口）

在新会话（包括 Antigravity IDE、AGY CLI 或切换任意新电脑后首次打开本仓库）启动时，**必须先完整遵守以下两条仓内根规则文件**：
- [AGENTS.md](./AGENTS.md) — **多 AI 串行 Compound Engineering 协作流程唯一事实源**（`ce-brainstorm` → `ce-plan` → `ce-work` → `ce-code-review` → `ce-compound`）
- [CLAUDE.md](./CLAUDE.md) — 技术栈、零硬编码架构原则、`stepRun` 五阶段循环、协作边界与 `docs/solutions/` 经验库索引

## 快速不可退让红线（冷启动即生效）

1. **严格串行分工，禁止并发写代码**：Antigravity/Gemini 只负责 `ce-brainstorm`（不得让 Claude Code 参与构思）、将纯需求落盘到 `docs/brainstorms/*-requirements.md`（禁止写入 `docs/plans/`）、调度 Claude Code 跑 `ce-plan` 生成独立 `docs/plans/*-plan.md`、组装国模完整 Prompt、调度 Claude Code 执行唯一独立只读 `ce-code-review`（Antigravity 不亲自审代码、不派自有子代理重复审）、结合门禁核验后合入 `main` 以及 `ce-compound` 沉淀。
2. **Claude Code 角色隔离（计划 + 唯一审查方）**：仅允许调用 `claude -p --model sonnet` 读取 `docs/brainstorms/*-requirements.md` 做 `ce-plan`（仅新建目标 `docs/plans/*-plan.md`，不改需求文档）与作为唯一代码审查方执行只读 `ce-code-review`；不得让 Claude Code 参与 `ce-brainstorm`，也不得与第三方开发 AI 并行修改代码。
3. **第三方国模（如 Qwen4）为唯一开发方**：通过给用户产出**完整、自包含的开发 Prompt** 由用户分发执行 `ce-work`，强制要求国模动手前先通读 `AGENTS.md`、`CLAUDE.md`、`docs/brainstorms/*-requirements.md`、`docs/plans/*-plan.md`、相关全套源码与 `docs/solutions/`，按里程碑分段交付审查。
4. **工程质量与防回退**：共用战斗原语必须数据驱动可复用、禁止卡 ID 硬编码、禁止 `src/game/` 出现玩法魔法数字、审查截获的缺陷必须补强为真实结算回归测试（`stepRun` / `launch`）。
5. **审查与提交纪律**：阻断级（P0/P1）必修，最多审 2 轮未收敛呈报用户拍板；没有用户明确指令绝不提交或推送远端。
