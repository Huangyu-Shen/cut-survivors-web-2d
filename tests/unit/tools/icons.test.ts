// The icon pipeline (plan U9/KTD10): data/icon_map.json + tools/icons.mjs
// statically extract only the used GameIcons.net paths into
// assets/icons/game-icons.subset.json. The committed subset must match a fresh
// extraction byte-for-byte, the map must cover the whole roster, and the
// runtime must never import the full icon package.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ICON_PACKAGE, SUBSET_RELPATH, extractSubset, mappedIconNames, serializeSubset } from '../../../tools/icons.mjs';
import { ROSTER } from '../../../src/content';

const ROOT = join(fileURLToPath(import.meta.url), '../../../..');

const iconMap = JSON.parse(readFileSync(join(ROOT, 'data/icon_map.json'), 'utf8')) as {
  cards: Record<string, string>;
  pickups: Record<string, string>;
  misc: Record<string, string>;
};
const committed = readFileSync(join(ROOT, SUBSET_RELPATH), 'utf8');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    return entry.isDirectory() ? sourceFiles(full) : [full];
  });
}

describe('the icon subset', () => {
  it('matches a fresh extraction byte-for-byte, so the committed file cannot go stale', () => {
    expect(serializeSubset(extractSubset())).toBe(committed);
  });

  it('holds every mapped icon with a real path and nothing else', () => {
    const subset = JSON.parse(committed) as { icons: Record<string, { d: string }> };
    const wanted = new Set(mappedIconNames(iconMap));
    expect(Object.keys(subset.icons).sort()).toEqual([...wanted].sort());
    for (const [name, entry] of Object.entries(subset.icons)) {
      expect(entry.d, `${name} has path data`).toMatch(/^[\w\s.,\-+]+$/);
    }
  });

  it('stays far lighter than the full package and inside the single-file budget', () => {
    const fullBytes = statSync(join(ROOT, `node_modules/${ICON_PACKAGE}/icons.json`)).size;
    const subsetBytes = statSync(join(ROOT, SUBSET_RELPATH)).size;
    expect(subsetBytes, 'the subset is a small fraction of the library').toBeLessThan(fullBytes * 0.1);
    expect(subsetBytes, 'icons grow the single file by under 300KB').toBeLessThan(300 * 1024);
  });

  it('is never reached through the full package: no source file imports it', () => {
    const importOf = new RegExp(String.raw`(from|import\s*\()\s*['"]${ICON_PACKAGE.replace('/', String.raw`[/\\]`)}['"]`);
    for (const file of sourceFiles(join(ROOT, 'src'))) {
      if (!/\.(ts|tsx|js|mjs)$/.test(file)) continue;
      expect(readFileSync(file, 'utf8'), `${file} must not import ${ICON_PACKAGE}`).not.toMatch(importOf);
    }
  });

  it('pins the exact package version and documents it in the engine version reference', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { devDependencies: Record<string, string> };
    const pinned = pkg.devDependencies[ICON_PACKAGE];
    expect(pinned, 'the icon package is a devDependency').toBeTruthy();
    expect(pinned, 'pinned exactly, no range').toMatch(/^\d+\.\d+\.\d+$/);
    const versionDoc = readFileSync(join(ROOT, 'docs/engine-reference/web/VERSION.md'), 'utf8');
    expect(versionDoc).toContain(ICON_PACKAGE);
    expect(versionDoc).toContain(pinned!);
  });
});

describe('the card icon map', () => {
  it('covers every roster card exactly once with distinct names and distinct paths', () => {
    const ids = Object.keys(iconMap.cards).sort();
    expect(ids).toEqual(ROSTER.map((entry) => entry.id).sort());
    const names = Object.values(iconMap.cards);
    expect(new Set(names).size, 'no two cards share an icon name').toBe(names.length);
    const subset = JSON.parse(committed) as { icons: Record<string, { d: string }> };
    const paths = names.map((name) => subset.icons[name]!.d);
    expect(new Set(paths).size, 'no two cards share an icon path').toBe(paths.length);
  });

  it('names the three pickups and the scissors with real icons', () => {
    expect(iconMap.pickups).toEqual({ bomb: expect.any(String), heal: expect.any(String), magnet: expect.any(String) });
    expect(iconMap.misc.scissors).toBeTruthy();
  });
});
