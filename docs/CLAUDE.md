# Docs Directory

When authoring or editing files in this directory, follow these standards (enforced by `tests/unit/tools/docs-structure.test.ts`).

## Standard Directory Structure

- `docs/brainstorms/`: **Requirements & brainstorm documents** (`ce-brainstorm` output ONLY). File naming: `YYYY-MM-DD-<topic>-requirements.md` (with legacy design baselines in `docs/brainstorms/not-old-not-new/`). Defines **WHAT** to build (`artifact_type: requirements`, `source_skill: ce-brainstorm`) — never place implementation plans (`*-plan.md`, `artifact_readiness: implementation-ready`) here.
- `docs/plans/`: **Technical implementation plans** (`ce-plan` output ONLY). Created by Claude Code from a confirmed `docs/brainstorms/*-requirements.md` origin. File naming: `YYYY-MM-DD-HHMM-<type>-<topic>-plan.md` with `artifact_readiness: implementation-ready` and `origin: docs/brainstorms/<requirements-file>.md` in frontmatter. NEVER place `requirements-only` documents under `docs/plans/`.
- `docs/solutions/`: **Post-work learnings & regression prevention** (`ce-compound` output), grouped by problem category (e.g., `logic-errors/`, `developer-experience/`).
- `docs/handoffs/`: **Cross-session & third-party AI handoff briefs** (`handoff-*.md`).
- `docs/architecture/` & `docs/registry/`: Architecture design, module boundaries, ADRs, and TR registry.
- `docs/engine-reference/`: Version-pinned engine API snapshots.
- `docs/` root: Reserved strictly for `CLAUDE.md`, `continue-on-new-machine.md`, and CCGS framework reference docs (`WORKFLOW-GUIDE.md`, `COLLABORATIVE-DESIGN-PRINCIPLE.md`, `migration-guide-v1.1.md`, `skill-flow-diagrams.md`). Do NOT place loose `handoff-*.md`, requirements, or plan files in `docs/` root.

## Architecture Decision Records (`docs/architecture/`)

Use the ADR template: `.claude/docs/templates/architecture-decision-record.md`

**Required sections:** Title, Status, Context, Decision, Consequences,
ADR Dependencies, Engine Compatibility, GDD Requirements Addressed

**Status lifecycle:** `Proposed` → `Accepted` → `Superseded`
- Never skip `Accepted` — stories referencing a `Proposed` ADR are auto-blocked
- Use `/architecture-decision` to create ADRs through the guided flow

**TR Registry:** `docs/architecture/tr-registry.yaml`
- Stable requirement IDs (e.g. `TR-movement-001`) that link GDD requirements to stories
- Never renumber existing IDs — only append new ones
- Updated by `/architecture-review` Phase 8

**Control Manifest:** `docs/architecture/control-manifest.md`
- Flat programmer rules sheet: Required / Forbidden / Guardrails per layer
- Date-stamped `Manifest Version:` in header
- Stories embed this version; `/story-done` checks for staleness

**Validation:** Run `/architecture-review` after completing a set of ADRs.

## Engine Reference (`docs/engine-reference/`)

Version-pinned engine API snapshots. **Always check here before using any
engine API** — the LLM's training data predates the pinned engine version.

Current engine: see `docs/engine-reference/<engine>/VERSION.md` (`<engine>` is `godot`, `unity`, `unreal` or `web`, matching `engine.name` in `project.yaml`)
