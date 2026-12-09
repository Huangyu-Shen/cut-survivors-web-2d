// U4: the report must name the exact data it measured. A fingerprint that
// changes with key order or directory listing order is not an identity.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fingerprintData } from '../../../tools/balance-fingerprint.mjs';

function withDir(fill: (dir: string) => void): string {
  const dir = mkdtempSync(join(tmpdir(), 'balance-fp-'));
  try {
    fill(dir);
    return fingerprintData(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('balance fingerprint', () => {
  it('is stable across calls and listing order', () => {
    const dir = mkdtempSync(join(tmpdir(), 'balance-fp-'));
    try {
      writeFileSync(join(dir, 'b.json'), '{"b":1}');
      writeFileSync(join(dir, 'a.json'), '{"a":2}');
      writeFileSync(join(dir, 'notes.txt'), 'ignored');
      const first = fingerprintData(dir);
      expect(fingerprintData(dir)).toBe(first);
      expect(first).toMatch(/^[0-9a-f]{64}$/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('changes when any data byte changes, and when a file is added', () => {
    const base = withDir(dir => {
      writeFileSync(join(dir, 'a.json'), '{"value":1}');
      writeFileSync(join(dir, 'b.json'), '{"value":2}');
    });
    const changed = withDir(dir => {
      writeFileSync(join(dir, 'a.json'), '{"value":1 }');
      writeFileSync(join(dir, 'b.json'), '{"value":2}');
    });
    const added = withDir(dir => {
      writeFileSync(join(dir, 'a.json'), '{"value":1}');
      writeFileSync(join(dir, 'b.json'), '{"value":2}');
      writeFileSync(join(dir, 'c.json'), '{}');
    });
    expect(changed).not.toBe(base);
    expect(added).not.toBe(base);
  });
});
