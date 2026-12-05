# Technical Preferences

<!-- project.yaml at the repo root is the machine-readable source of truth for
     engine, specialists, naming, performance, platform, and testing.framework.
     This file is the human-readable LEGACY FALLBACK: agents and skills resolve
     each key from project.yaml first and fall back here only when the
     project.yaml key is absent. /setup-engine dual-writes both.
     Forbidden patterns and allowed libraries are NOT migrated — they live only
     in this file. Populated by /setup-engine; updated as decisions are made. -->

## Engine & Language

- **Engine**: Web (Vite 8.3.4)
- **Language**: TypeScript
- **Rendering**: PixiJS 8
- **Physics**: none

## Input & Platform

- **Target Platforms**: Web, desktop browsers only
- **Input Methods**: Keyboard/Mouse
- **Primary Input**: Keyboard/Mouse
- **Gamepad Support**: None
- **Touch Support**: None
- **Platform Notes**: No mobile. Must also ship as one HTML file that runs offline.

## Naming Conventions

- **Classes**: PascalCase, also types and interfaces (`GameHook`)
- **Variables**: camelCase, also functions (`newState()`)
- **Signals/Events**: handlers `on<Event>`
- **Files**: kebab-case (`rules.ts`)
- **Scenes/Prefabs**: snake_case
- **Constants**: SCREAMING_SNAKE for module-level constants (`STEP`)

## Performance Budgets

- **Target Framerate**: 60 fps with 2000 enemies on an integrated-graphics laptop
- **Frame Budget**: 16.6 ms
- **Draw Calls**: [TO BE CONFIGURED]
- **Memory Ceiling**: [TO BE CONFIGURED]
- **Source**: `docs/plans/2026-12-05-2155-refactor-web-architecture-plan.md` (R1, R2)

## Testing

- **Framework**: Vitest (unit), Playwright (integration)
- **Minimum Coverage**: [TO BE CONFIGURED]
- **Required Tests**: Balance formulas, gameplay systems

## Forbidden Patterns

<!-- Add patterns that should never appear in this project's codebase -->
- [None configured yet — add as architectural decisions are made]

## Allowed Libraries / Addons

- `pixi.js` 8 (rendering)

## Architecture Decisions Log

<!-- Quick reference linking to full ADRs in docs/architecture/ -->
- [No ADRs yet — use /architecture-decision to create one]

## Engine Specialists

<!-- Web has no engine specialist agent. -->

- **Primary**: lead-programmer
- **Language/Code Specialist**: lead-programmer
- **Shader Specialist**: lead-programmer
- **UI Specialist**: lead-programmer
- **Additional Specialists**: none
- **Routing Notes**: Check engine APIs against `docs/engine-reference/web/`.
