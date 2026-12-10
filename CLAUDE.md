# Claude Code Game Studios -- Game Studio Agent Architecture

Indie game development managed through 49 coordinated Claude Code subagents.
Each agent owns a specific domain, enforcing separation of concerns and quality.

## Technology Stack

- **Engine**: Web (Vite 8.3.4, TypeScript 7.0.2, PixiJS 8.22.0)
- **Language**: TypeScript
- **Version Control**: Git with trunk-based development
- **Build System**: Vite — `npm run build` for `dist/`, `npm run build:single` for one self-contained HTML file, `npm run package` for the versioned friend build in `release/`, `npm run stress` to measure the horde stress page on both graphics cards
- **Asset Pipeline**: plain files in `assets/`, imported in the code

> **Note**: Engine-specialist agents exist for Godot, Unity, and Unreal with
> dedicated sub-specialists. Use the set matching your engine.

## Project Structure

@.claude/docs/directory-structure.md

## Engine Version Reference

<!-- ENGINE-REFERENCE-IMPORT: the line under this comment is engine-specific,
     and there is none until an engine is set. /setup-engine, the grow's record
     step and /project-settings (engine.name) write
     @docs/engine-reference/<engine>/VERSION.md here for the chosen engine. Skills
     that need the pinned version read that file on demand either way. -->
@docs/engine-reference/web/VERSION.md


## Technical Preferences

`project.yaml` at the repo root is the primary config store — engine, specialists,
naming, platform, performance, modes. Skills resolve it via `resolve_config`
(see `.claude/docs/config-resolution.md`).

`.claude/docs/technical-preferences.md` is the **legacy fallback**, read on demand
when a key is absent from `project.yaml`. It is not imported here: before
`/setup-engine` runs it is almost entirely `[TO BE CONFIGURED]` placeholders, and
after it runs `project.yaml` holds the real values.

## Architecture Principles

**严禁硬编码。** 任何 gameplay 值（伤害、冷却、速度、阈值、曲线、警告下限等）都必须从 data JSON（`data/cards_*.json`、`data/bosses*.json`）或 content 模块导出表读取，不能直接写在 game 层 behaviour、combat、run 里。发现 magic number → 立即重构为参数注入或 data 字段。game 层不 import content values（architecture boundary 强制检查），需要值时由 app 层注入预构建表。

**尽可能高内聚低耦合。** 每个模块单一职责；模块间通过 type 接口和显式依赖注入通信，不隐式共享全局可变状态。同一功能的实现只保留一个版本（DRY），重复逻辑抽公共模块，抽取时机是第二次出现时。不要为了"完整"提前实现未设计好的 behaviour（占位 behaviour 如 summon/orbit/trigger/economy 是合法状态，由后续单元逐步填充）。

**每帧系统编排顺序严格固定。** 每步 stepRun 内各阶段必须按"spawn → move → produce → consume → cleanup+record"顺序执行，严禁跨阶段交叉。具体：(1) 生成新实体（spawn enemies, summon cards）；(2) 所有实体位置更新（hero move, enemy chase）；(3) 所有 behaviour 产生输出（stepRunCards → pendingShots）；(4) 消费伤害（applyShots → enemy.hp--）；(5) 清理已死实体 + 记录 kill + 掉落 loot/xp。违反这个顺序会导致：伤害在同 step 内不被记录（kill 永远 0）、spawn 的实体在同 step 内不被 behaviour 发现、loot 在 applyShots 之前掉落、boss warning zone 标记的敌人还没被 draw 渲染就消失。教训实例：U14 初始代码把 enemy 清理（hp<=0 → killsThisStep.push）放在 applyShots 之前执行，导致本 step 被射掉 hp 的敌人静默消失；修复方式是把 stepEnemies 拆成 stepEnemiesMoveOnly（只动 + flash）和 cleanupDead（最后清理 + 记 kill）两个函数。

## 版本号

每批发布到主分支、玩家能感觉到的改动都要升版本号并在 [CHANGELOG.md](./CHANGELOG.md) 顶部记一条（给玩家看的话）。小改动升第三位（0.1.x），加了新内容才升第二位。`tests/unit/tools/package.test.ts` 检查两处版本一致。

升版本后：`npm run package`，打 `v<版本>` 标签推送，用 `gh release create` 把 `release/` 里该版本的文件传到本仓库的 Release，正文用 CHANGELOG.md 里那一段。GitHub 会丢掉文件名里的中文，试玩说明改名为 `.guide.md` 再传。

## Documented Solutions

`docs/solutions/` — documented solutions to past problems (bugs, geometry invariants, test patterns), organized by category with YAML frontmatter (`module`, `tags`, `problem_type`). Relevant when implementing or debugging in documented areas.

## Multi-AI Sequential CE Workflow

All collaboration in this repository follows [AGENTS.md](./AGENTS.md) (`ce-brainstorm` -> `ce-plan` -> `ce-work` -> `ce-code-review` -> `ce-compound`).

**Claude Code strict role boundary (unless the user explicitly overrides):**
- **Planning (`ce-plan`)**: Read confirmed requirements from `docs/brainstorms/*-requirements.md` as read-only `origin` and create a NEW standalone `implementation-ready` plan file under `docs/plans/YYYY-MM-DD-HHMM-<type>-<topic>-plan.md` (with `origin:` in frontmatter); NEVER edit the upstream requirements doc and NEVER touch `src/`, `data/`, `tests/`, or `tools/`.
- **Sole Independent Review (`ce-code-review`)**: Serve as the sole independent code reviewer after each milestone delivered by the single coding agent (`ce-work`), running strictly read-only reviews (`--permission-mode plan --disallowedTools "Write,Edit,NotebookEdit"`) against the requirements, plan, diff, and architecture guardrails, and classifying findings cleanly into Blocking (`P0`/`P1` with `file:line` trigger path) and Advisory (`P2`/`P3`). Antigravity only dispatches and synthesizes the review rather than running a duplicate review.
- **Off-limits by default**: Do NOT join `ce-brainstorm` ideation and do NOT implement game source code concurrently alongside the external coding model.

## Coordination Rules

@.claude/docs/coordination-rules.md

## Collaboration Protocol

> Where this section conflicts with Huangyu's global rules
> (`~/.claude/CLAUDE.md`), the global rules win.

**User-driven collaboration, not autonomous execution.**
Every task follows: **Question -> Options -> Decision -> Draft -> Approval**

- Agents MUST ask "May I write this to [filepath]?" before using Write/Edit tools
  (exempt: `active.md` appends, agent memory, a subagent's new file at the path
  its orchestrating skill named; see `.claude/rules/agent-memory.md`)
- Agents MUST show drafts or summaries before requesting approval
- Multi-file changes require explicit approval for the full changeset
- No commits without user instruction
- A skipped or dismissed question is not an answer: act on nothing, re-ask in
  plain text and wait
- Started outside this file's folder? Warn first: hooks, deny rules and the
  ask-first mode load only when Claude Code starts here

See `docs/COLLABORATIVE-DESIGN-PRINCIPLE.md` for full protocol and examples.

> **First session?** Say "make me a game" (`/prototype`), or run `/start` to begin
> the guided onboarding flow.

## Coding Standards

@.claude/docs/coding-standards.md

## Context Management

Read `.claude/docs/context-management.md` on demand — it is a reference, not
session context. Two of its conventions are load-bearing and cited by name
elsewhere in the repo, so they are restated here rather than lost:

- **`production/session-state/active.md` is the session checkpoint.** The file is
  the memory, not the conversation. Read it first after any compaction, crash, or
  `/clear`.
- **Helpers in `.claude/scripts/` emit observations, never verdicts.** A script
  that scores or judges will eventually contradict a mode or override it cannot
  see. (Cited by `artifact-check.sh` and `adr-dep-graph.sh`.)
