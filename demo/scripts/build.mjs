import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const IMPORT_STATEMENT_RE = /^import\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"];?\s*$/gm;

function transformModuleToIifeFactory(source, absPath, resolveDepId) {
  const deps = [];
  let body = source.replace(IMPORT_STATEMENT_RE, (_full, clause, relSpec) => {
    const depPath = path.resolve(path.dirname(absPath), relSpec);
    const depId = resolveDepId(depPath);
    deps.push(depPath);

    const trimmed = clause.trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      const bindings = trimmed.slice(1, -1).replace(/\s+as\s+/g, ': ');
      return `const { ${bindings} } = __mod_${depId};`;
    }
    if (trimmed.startsWith('* as ')) {
      const ns = trimmed.slice(5).trim();
      return `const ${ns} = __mod_${depId};`;
    }
    return `const ${trimmed} = __mod_${depId};`;
  });

  const exportedNames = new Set();

  body = body.replace(/^export\s+default\s+/gm, 'const __default_export = ');
  if (source.match(/^export\s+default\s+/m)) {
    exportedNames.add('default');
  }

  body = body.replace(/^export\s+(?:async\s+)?function\s+([A-Za-z_$][A-Za-z0-9_$]*)/gm, (_m, name) => {
    exportedNames.add(name);
    return _m.replace(/^export\s+/, '');
  });

  body = body.replace(/^export\s+class\s+([A-Za-z_$][A-Za-z0-9_$]*)/gm, (_m, name) => {
    exportedNames.add(name);
    return `class ${name}`;
  });

  body = body.replace(/^export\s+(const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)/gm, (_m, kind, name) => {
    exportedNames.add(name);
    return `${kind} ${name}`;
  });

  body = body.replace(/^export\s*\{([^}]+)\};?\s*$/gm, (_m, list) => {
    for (const part of list.split(',')) {
      const item = part.trim();
      if (!item) continue;
      const [localName, aliasName] = item.split(/\s+as\s+/).map((s) => s.trim());
      if (aliasName) {
        exportedNames.add(`${aliasName}: ${localName}`);
      } else {
        exportedNames.add(localName);
      }
    }
    return '';
  });

  const returnEntries = [...exportedNames].map((entry) =>
    entry === 'default' ? 'default: __default_export' : entry
  );

  return {
    deps,
    body,
    returnClause: `return { ${returnEntries.join(', ')} };`,
  };
}

/**
 * Bundle CSS, JSON payloads, and ES modules into a single self-contained classic IIFE HTML file.
 */
export function buildSingleFileHtml({ templatePath, stylesPath, dataFiles, entryPath }) {
  const templateHtml = fs.readFileSync(templatePath, 'utf8');
  const cssText = fs.readFileSync(stylesPath, 'utf8');

  const pathToId = new Map();
  let nextId = 0;
  function getModId(absPath) {
    const norm = path.resolve(absPath);
    if (!pathToId.has(norm)) {
      pathToId.set(norm, nextId++);
    }
    return pathToId.get(norm);
  }

  const orderedModules = [];
  const visiting = new Set();
  const visited = new Set();

  function visit(absPath) {
    const norm = path.resolve(absPath);
    if (visited.has(norm)) return;
    if (visiting.has(norm)) {
      throw new Error(`Circular module dependency involving ${norm}`);
    }
    visiting.add(norm);

    const src = fs.readFileSync(norm, 'utf8');
    const modId = getModId(norm);
    const transformed = transformModuleToIifeFactory(src, norm, getModId);
    for (const dep of transformed.deps) {
      visit(dep);
    }

    visiting.delete(norm);
    visited.add(norm);
    orderedModules.push({ modId, norm, ...transformed });
  }

  visit(entryPath);

  const dataDeclarations = Object.entries(dataFiles).map(([varName, jsonPath]) => {
    const jsonObj = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    return `const ${varName} = ${JSON.stringify(jsonObj)};`;
  });

  const moduleBlocks = orderedModules.map(
    (mod) =>
      `const __mod_${mod.modId} = (function () {\n${mod.body}\n${mod.returnClause}\n})();`
  );

  const fullJs = [
    '(function () {',
    '"use strict";',
    ...dataDeclarations,
    ...moduleBlocks,
    '})();',
  ]
    .join('\n\n')
    .replace(/<\/script>/gi, '<\\/script>');

  return templateHtml
    .replace('/*__INLINE_CSS__*/', () => cssText)
    .replace('/*__INLINE_JS__*/', () => fullJs);
}

/**
 * Audit generated HTML string for strict offline self-containment and valid JS syntax.
 */
export function verifyOfflineHtmlBundle(html) {
  if (/<script[^>]+type\s*=\s*["']module["']/i.test(html)) {
    throw new Error('Bundled HTML must not contain <script type="module">');
  }
  if (/https?:\/\//i.test(html)) {
    throw new Error('Bundled HTML must not reference external http:// or https:// URLs');
  }
  if (/\bfetch\s*\(/.test(html)) {
    throw new Error('Bundled HTML must not invoke fetch()');
  }
  const match = html.match(/<script>([\s\S]*?)<\/script>/);
  if (!match) {
    throw new Error('Bundled HTML missing classic inline <script> block');
  }
  new vm.Script(match[1]);
}

/**
 * Build web-playtest/dist/cut-survivor-playtest.html from repo sources and audit it.
 */
export function runBuildCli({ playtestRoot, checkOnly = false }) {
  const html = buildSingleFileHtml({
    templatePath: path.join(playtestRoot, 'src', 'template.html'),
    stylesPath: path.join(playtestRoot, 'src', 'styles.css'),
    dataFiles: {
      DATA_CONSTANTS: path.join(playtestRoot, 'data', 'constants.json'),
      DATA_ENEMIES: path.join(playtestRoot, 'data', 'enemies.json'),
      DATA_LAYERS: path.join(playtestRoot, 'data', 'layers.json'),
      DATA_CHARACTERS: path.join(playtestRoot, 'data', 'characters.json'),
      DATA_CARDS: path.join(playtestRoot, 'data', 'compiled-cards.json'),
    },
    entryPath: path.join(playtestRoot, 'src', 'main.mjs'),
  });

  verifyOfflineHtmlBundle(html);
  const outPath = path.join(playtestRoot, 'dist', 'cut-survivor-playtest.html');
  if (!checkOnly) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, html, 'utf8');
  }
  return { outPath, bytes: Buffer.byteLength(html, 'utf8') };
}

const isCliEntry = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCliEntry) {
  const playtestRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const checkOnly = process.argv.includes('--check');
  const { outPath, bytes } = runBuildCli({ playtestRoot, checkOnly });
  console.log(`[build] verified classic IIFE HTML (${bytes} bytes) -> ${outPath}`);
}
