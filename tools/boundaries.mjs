// Checks what each module under src/ imports against the table in
// docs/architecture/architecture.md section 3. tests/unit/architecture/ runs it
// over the real source. It reads the import statements itself: TypeScript 7 has
// no JavaScript API to parse with.

import { posix } from 'node:path';

/** The modules each module may import. 'types' allows `import type` only. */
const ALLOWED = {
  core: {},
  game: { core: 'all', content: 'types' },
  content: { core: 'all' },
  render: { core: 'all', content: 'all', game: 'all' },
  audio: { core: 'all', content: 'all', game: 'all' },
  ui: { core: 'all', content: 'all', game: 'all' },
  platform: { core: 'all', hook: 'all' },
  app: { core: 'all', content: 'all', game: 'all', render: 'all', audio: 'all', ui: 'all', platform: 'all', hook: 'all' },
  devtools: { core: 'all', content: 'all', game: 'all', render: 'all', audio: 'all', ui: 'all', platform: 'all', app: 'all', hook: 'all' },
  main: { app: 'all' },
  hook: {},
};

const PIXI = /^(pixi\.js|@pixi\/)/;

/**
 * Every import in one source file that the rules forbid.
 *
 * @param {string} file path from the repository root, with forward slashes (src/game/index.ts)
 * @param {string} source the file's text
 * @returns {string[]} one message per violation: the file, what it imports and how to fix it
 *
 * @example
 * checkImports('src/game/a.ts', "import { Text } from 'pixi.js';"); // one message
 */
export function checkImports(file, source) {
  const from = moduleOf(file);
  if (!(from in ALLOWED)) {
    return [`${file}: "${from}" is not a module in the dependency table. Move the file into a listed module, or add the module to the table and to tools/boundaries.mjs.`];
  }
  const found = [];
  for (const { target, typeOnly } of importsIn(source)) {
    const say = why => found.push(`${file} imports "${target}": ${why}`);
    if (PIXI.test(target)) {
      if (from !== 'render') say('only src/render may import PixiJS. Do the drawing in render and call it through src/render/index.ts.');
      continue;
    }
    if (!target.startsWith('.')) continue; // another package
    const path = posix.normalize(posix.join(posix.dirname(file), target.replace(/\?.*$/, '')));
    if (!path.startsWith('src/')) continue; // data/ and assets/
    const to = moduleOf(path);
    if (to === from) continue;
    const allowed = ALLOWED[from][to];
    if (!allowed) {
      const list = Object.keys(ALLOWED[from]).join(', ') || 'no other module';
      say(`${from} may not import ${to}. ${from} may import: ${list}. Pass what is needed in from app, or move the code.`);
    } else if (allowed === 'types' && !typeOnly) {
      say(`${from} may import only types from ${to}. Use "import type", and take the values as arguments.`);
    } else if (to !== 'hook' && !new RegExp(`^src/${to}(/index(\\.[jt]s)?)?/?$`).test(path)) {
      say(`other modules go through src/${to}/index.ts. Export it there and import "src/${to}".`);
    }
  }
  return found;
}

/** src/game/world/state.ts -> game; src/main.ts -> main. */
function moduleOf(path) {
  return path.split('/')[1].replace(/\.[^.]+$/, '');
}

/** The module specifiers of every import, export-from and import() in the source. */
function importsIn(source) {
  const tokens = tokenize(source);
  const found = [];
  let statement = -1; // index of the last import or export keyword
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.text === 'import' || t.text === 'export') statement = i;
    if (!t.string) continue;
    const before = tokens[i - 1]?.text, earlier = tokens[i - 2]?.text;
    if (before === '(' && earlier === 'import') {
      // import('x').Name in a type position brings in no code
      found.push({ target: t.text, typeOnly: tokens[i + 1]?.text === ')' && tokens[i + 2]?.text === '.' && /^[A-Z]/.test(tokens[i + 3]?.text ?? '') });
    } else if (before === 'import' || (before === 'from' && statement >= 0)) {
      found.push({ target: t.text, typeOnly: tokens[statement + 1]?.text === 'type' && tokens[statement + 2]?.text !== 'from' });
    }
  }
  return found;
}

/** Words, strings and punctuation, with comments and regular expressions left out. */
function tokenize(source) {
  const pattern = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|'((?:\\.|[^'\\\n])*)'|"((?:\\.|[^"\\\n])*)"|`((?:\\.|[^`\\])*)`|([A-Za-z_$][\w$]*)|(\/)|(\S)/g;
  const regex = /\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[a-z]*/y;
  const tokens = [];
  let m;
  while ((m = pattern.exec(source))) {
    const [, comment, single, double, template, word, slash, other] = m;
    if (comment !== undefined) continue;
    const text = single ?? double ?? template;
    if (text !== undefined) { tokens.push({ text, string: true }); continue; }
    if (slash) {
      const last = tokens.at(-1);
      // A slash after a value divides; anywhere else it opens a regular expression.
      if (!last || (!last.string && /^([(,=:[!&|?{};+\-*%<>~^]|return|typeof)$/.test(last.text))) {
        regex.lastIndex = m.index;
        if (regex.exec(source)) { pattern.lastIndex = regex.lastIndex; continue; }
      }
    }
    tokens.push({ text: word ?? slash ?? other, string: false });
  }
  return tokens;
}
