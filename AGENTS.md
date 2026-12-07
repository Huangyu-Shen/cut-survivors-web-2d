# 多 AI 串行 Compound Engineering 协作规范（唯一事实源）

本文件定义本项目在 **Antigravity IDE / AGY CLI（Gemini）**、**Claude Code** 与 **第三方开发 AI（如 Qwen4）** 之间的强制串行研发流水线。只要在任意机器拉取本仓库，所有 AI 会话均须自动遵守本规范。

## 1. 强制串行五步流水线

全程严格遵循 Compound Engineering（`ce-*`）插件工作流顺序，**严禁多 AI 并发改写代码**：

```text
ce-brainstorm（Antigravity/Gemini + 自有子代理）
  → 产出独立需求文档 docs/brainstorms/YYYY-MM-DD-<topic>-requirements.md → 用户确认
ce-plan（Claude Code Sonnet 读取需求文档，新建独立计划文档 docs/plans/YYYY-MM-DD-HHMM-<type>-<topic>-plan.md）
  → Antigravity 核验计划并产出完整国模开发 Prompt
ce-work（第三方开发 AI 单人按里程碑顺序实现，每段完成即停）
  → Claude Code 独立只读 ce-code-review + 本地全量门禁复核（Antigravity 仅调度与汇总，不自审代码、不派自有子代理重复审）
  → 0 阻断后快进合入本地 main（最多 2 轮未收敛呈报用户拍板）
ce-compound（Antigravity 沉淀经验至 docs/solutions/）
```

## 2. 三方角色硬边界

### A. Antigravity / Gemini（总控、需求构思与验收方）
- 负责 `ce-brainstorm` 需求梳理与范围确认；**构思阶段仅由自己或自有只读子代理完成，严禁让 Claude Code 参与构思**。
- 用户确认综合范围后，将纯需求（WHAT，含 `artifact_type: requirements`）写入 `docs/brainstorms/YYYY-MM-DD-<topic>-requirements.md`；**严禁向 `docs/plans/` 写入 `requirements-only` 文档**。
- 调度 Claude Code 基于该需求文档运行 `ce-plan`，在 `docs/plans/` 下**新建**独立 `implementation-ready` 计划文档，并核验计划事实与可行性。
- 为第三方开发 AI 组装**完整、自包含的里程碑开发 Prompt**（必须强制通读需求、计划、相关源码/数据/测试及 `docs/solutions/`）。
- 每段交付后仅负责调度 Claude Code 执行唯一独立只读 `ce-code-review`（**Antigravity 不亲自审代码，也不派自有只读子 Agent 做双模型重复审查**，以节省额度），结合本地全量门禁实跑（`typecheck`、`test:unit`、`build:single`、`test:e2e`、视觉截图核验）汇总结论或组装返修 Prompt；0 阻断后快进合入本地 `main` 并清理特性分支。
- 阶段收官后运行 `ce-compound`，把关键坑点与防回归规则沉淀到 `docs/solutions/`。

### B. Claude Code（负责 `ce-plan` 计划编写与唯一独立只读 `ce-code-review`）
- **计划阶段**：以只读方式读取已确认的 `docs/brainstorms/*-requirements.md`（作为 `origin`），运行 `ce-plan`（`--model sonnet`），在 `docs/plans/YYYY-MM-DD-HHMM-<type>-<topic>-plan.md` **新建**独立 `implementation-ready` 计划文件（frontmatter 写明 `origin:` 与 `artifact_readiness: implementation-ready`）；**严禁改写上游需求文档，也严禁修改任何 `src/`、`data/`、`tests/` 或 `tools/` 文件**。
- **审查阶段（唯一代码审查方）**：在每个里程碑交付后，作为唯一独立代码审查方，以严格只读权限（`--permission-mode plan --disallowedTools "Write,Edit,NotebookEdit"`）执行完整 `ce-code-review`（对照需求/计划、审查 diff、核查门禁与架构红线），产出分级结论（Blocking P0/P1 与 Advisory P2/P3）及明确 `file:line` 触发路径。
- **禁止越界**：除非用户明确临时授权，否则**不得参与 `ce-brainstorm` 构思，也不得与第三方开发 AI 同时写业务代码**。

### C. 第三方开发 AI（如 Qwen4，唯一代码实现方，由用户分发）
- **唯一实现者**：负责按 `ce-work` 顺序逐里程碑（M1 → M2 → M3…）完成全部源码、数据与测试开发；每个里程碑做完且本地门禁全绿后**立即停下汇报**，等待独立审查与合入后再领下一里程碑。
- **分支与红线**：每次从最新干净 `main` 切特性分支（如 `feat/m2-...`），严禁直接改动 `main`、严禁自行合并或推送远端、严禁提前越界实现后续里程碑。

## 3. 国模开发 Prompt 必备强制上下文

每次给第三方开发 AI 下发里程碑开发或返修 Prompt，必须明确列出并强制要求其在写第一行代码前**完整通读**以下内容，防止上下文缺失导致质量滑坡：
1. 项目规则与架构红线：`AGENTS.md`、`CLAUDE.md`、`tools/boundaries.mjs`、`tests/unit/tools/no-hardcoded-constants.test.ts`、`tests/unit/tools/no-skipped-tests.test.ts`。
2. 当前需求与计划全文：`docs/brainstorms/` 下对应 `*-requirements.md` 与 `docs/plans/` 下对应 `*-plan.md`（从头到尾读完 Product Contract 与 Planning / Implementation Units / Verification Contract / DoD）。
3. 本里程碑触及的全部核心源码、配置数据与现有测试夹具，以及 `docs/solutions/` 中相关经验文档。

## 4. 工程质量与审查硬规则

- **一切共用机制确保可复用**：严禁按卡牌 ID 硬编码分支（如 `if (card.id === '...')`），统一采用数据字段语义与分阵营/通用原语设计；严守 `src/game/` 零玩法数字字面量、`data/card_roster.json` 冻结及 `stepRun` 五阶段固定顺序（详见 `CLAUDE.md`）。
- **错一次就变硬拦截**：审查拦截到的每个真实缺陷（以及返修要求）必须固化为端到端真实结算回归测试（例如跑完完整 `stepRun` / `launch` 断言真实 HP/金币变化，严禁只测中间结构如 `pendingShots.length`）。
- **两级审查与两轮上限**：仅 **Blocking（P0/P1，含明确触发路径与 `file:line`）** 打回返修，**Advisory（P2/P3）** 记入建议或顺带卫生；同一段最多审查 2 轮，2 轮未收敛直接呈报用户拍板。
- **提交与推送边界**：无用户明确指令，AI 不得擅自 `git commit` 或 `git push`。

## 5. 文档目录规范与防回退硬拦截

- 全部 `docs/` 子目录归属规范见 [docs/CLAUDE.md](./docs/CLAUDE.md)：需求文档统一放 `docs/brainstorms/*-requirements.md`，实现计划统一放 `docs/plans/*-plan.md`，交接文档统一放 `docs/handoffs/`，经验沉淀放 `docs/solutions/`。
- `tests/unit/tools/docs-structure.test.ts` 对上述双文件分离与目录边界做自动硬拦截，任何文档新增或迁移须保持全绿。
