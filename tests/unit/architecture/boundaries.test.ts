// What each module under src/ may import (docs/architecture/architecture.md section 3).
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkImports } from '../../../tools/boundaries.mjs';

/** The one message for a single forbidden import. */
function only(file: string, source: string): string {
  const found = checkImports(file, source);
  expect(found).toHaveLength(1);
  return found[0]!;
}

describe('checkImports', () => {
  it('names the file and the library when rules import PixiJS', () => {
    const message = only('src/game/world/draw.ts', "import { Text } from 'pixi.js';");
    expect(message).toContain('src/game/world/draw.ts');
    expect(message).toContain('pixi.js');
  });

  it.each([
    ['rules reaching into the screen', 'src/game/index.ts', "import { createStage } from '../render';"],
    ['a module bypassing another module\'s index', 'src/app/game-app.ts', "import { createStage } from '../render/stage';"],
    ['rules taking values from content', 'src/game/index.ts', "import { TUNING } from '../content';"],
    ['a formal module importing devtools', 'src/app/game-app.ts', "import { panel } from '../devtools';"],
    ['audio reading the check hook', 'src/audio/sound.ts', "import { params } from '../hook';"],
    ['the entry skipping app', 'src/main.ts', "import { createStage } from './render';"],
    ['export from', 'src/core/index.ts', "export { newState } from '../game';"],
    ['export star from', 'src/core/index.ts', "export * from '../game';"],
    ['dynamic import', 'src/core/index.ts', "const game = await import('../game');"],
    ['a type-only import', 'src/core/index.ts', "import type { State } from '../game';"],
    ['an inline type import', 'src/core/index.ts', "let s: import('../game').State;"],
    ['a side-effect import', 'src/core/index.ts', "import '../game';"],
    ['an import over several lines', 'src/core/index.ts', "import {\n  newState,\n} from '../game';"],
    ['an import after a regular expression holding a quote', 'src/core/index.ts', "const q = /'/g;\nimport '../game';"],
    ['an unlisted module', 'src/helpers/a.ts', ''],
  ])('reports %s', (_, file, source) => {
    expect(only(file, source)).toContain(file);
  });

  it.each([
    ['an import in a comment', 'src/core/index.ts', "// import { x } from '../game';\n/* import 'pixi.js'; */"],
    ['an import written inside a string', 'src/core/index.ts', 'const help = "import \'pixi.js\'";'],
    ['files of one module importing each other', 'src/game/world/state.ts', "import { x } from '../cut/paper';"],
    ['rules taking a type from content', 'src/game/index.ts', "import type { Tuning } from '../content';"],
    ['the screen importing PixiJS', 'src/render/stage.ts', "import { Text } from 'pixi.js';"],
    ['content reading data/', 'src/content/index.ts', "import config from '../../data/config.json';"],
  ])('allows %s', (_, file, source) => {
    expect(checkImports(file, source)).toEqual([]);
  });
});

describe('src/', () => {
  it('imports only what the dependency table allows', () => {
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
      .filter(f => /\.[cm]?[jt]sx?$/.test(f))
      .map(f => join('src', f).replaceAll('\\', '/'));
    expect(files).toContain('src/main.ts');
    expect(files.flatMap(f => checkImports(f, readFileSync(f, 'utf8'))).join('\n')).toBe('');
  });
});
