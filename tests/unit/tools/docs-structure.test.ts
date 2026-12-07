// Static guard: enforces the standardized docs/ directory layout and two-file requirements/plan separation.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const REQUIRED_DOCS_DIRS = [
  'docs/brainstorms',
  'docs/plans',
  'docs/solutions',
  'docs/handoffs',
  'docs/architecture',
  'docs/engine-reference',
];

function walkMarkdown(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walkMarkdown(full));
    else if (full.endsWith('.md')) out.push(full);
  }
  return out;
}

describe('docs directory structure guardrails', () => {
  it('has all standard docs subdirectories', () => {
    const missing = REQUIRED_DOCS_DIRS.filter((dir) => !existsSync(dir));
    expect(missing).toEqual([]);
  });

  it('keeps only implementation plans (*-plan.md) in docs/plans/ with no requirements-only docs', () => {
    const violations: string[] = [];
    for (const name of readdirSync('docs/plans')) {
      const full = join('docs/plans', name);
      if (statSync(full).isDirectory()) continue;
      if (!name.endsWith('-plan.md')) {
        violations.push(`${relative('.', full)}: missing -plan.md suffix`);
        continue;
      }
      const text = readFileSync(full, 'utf8');
      if (/^artifact_readiness:\s*requirements-only\b/m.test(text)) {
        violations.push(`${relative('.', full)}: requirements-only doc must live in docs/brainstorms/`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('keeps implementation plans out of docs/brainstorms/', () => {
    const violations: string[] = [];
    for (const full of walkMarkdown('docs/brainstorms')) {
      if (full.endsWith('-plan.md')) {
        violations.push(`${relative('.', full)}: *-plan.md belongs in docs/plans/`);
      }
      const text = readFileSync(full, 'utf8');
      if (/^artifact_readiness:\s*implementation-ready\b/m.test(text)) {
        violations.push(`${relative('.', full)}: implementation-ready doc belongs in docs/plans/`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('keeps no loose handoff-*.md files directly under docs/', () => {
    const loose = readdirSync('docs')
      .filter((name) => name.startsWith('handoff-') && name.endsWith('.md'))
      .map((name) => join('docs', name));
    expect(loose).toEqual([]);
  });
});
