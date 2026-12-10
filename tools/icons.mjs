// Build-time icon extraction (plan U9/KTD10).
//
// Reads data/icon_map.json (which icon each card / pickup uses) and the pinned
// `@iconify-json/game-icons` package, then writes
// assets/icons/game-icons.subset.json containing ONLY the icon paths this game
// draws. The runtime and the single-file build import the subset, never the
// full multi-megabyte package. A mapped icon name that does not exist in the
// package throws here at extraction time — there is no silent empty fallback.
//
// Icons come from GameIcons.net (https://game-icons.net), CC BY 3.0. The
// attribution lives in README.md, FRIEND-GUIDE.md and the in-game about sheet.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** The pinned icon source; the unit test asserts package.json pins this exact package. */
export const ICON_PACKAGE = '@iconify-json/game-icons';
/** Committed extraction output, imported by src/content/icons.ts. */
export const SUBSET_RELPATH = 'assets/icons/game-icons.subset.json';

function readJson(relPath) {
  return JSON.parse(readFileSync(join(ROOT, relPath), 'utf8'));
}

/** Every icon name the game draws: cards, pickups, and the misc table. */
export function mappedIconNames(iconMap = readJson('data/icon_map.json')) {
  return [...Object.values(iconMap.cards), ...Object.values(iconMap.pickups), ...Object.values(iconMap.misc)];
}

/** Pull the single SVG path `d` out of an iconify icon body. */
function pathFromBody(name, body) {
  const found = [...body.matchAll(/<path\b[^>]*\sd="([^"]+)"/g)].map((m) => m[1]);
  const elements = [...body.matchAll(/<([a-zA-Z]+)\b/g)].map((m) => m[1]).filter((tag) => tag !== 'path');
  if (found.length !== 1 || elements.length > 0) {
    throw new Error(`icons.mjs: icon "${name}" is not a single <path> body; extend the extractor before using it`);
  }
  return found[0];
}

/**
 * Build the subset object from an icon map + iconify package data.
 * Throws on any missing icon name; deterministic output (names sorted).
 */
export function extractSubset(iconMap = readJson('data/icon_map.json'), source = readJson(`node_modules/${ICON_PACKAGE}/icons.json`)) {
  const names = mappedIconNames(iconMap);
  const icons = {};
  for (const name of [...new Set(names)].sort()) {
    const entry = source.icons[name];
    if (!entry) throw new Error(`icons.mjs: icon "${name}" is not in ${ICON_PACKAGE}@${source.prefix}`);
    icons[name] = { d: pathFromBody(name, entry.body) };
  }
  return {
    source: `${ICON_PACKAGE} (${source.prefix}, GameIcons.net, CC BY 3.0)`,
    width: source.width,
    height: source.height,
    icons,
  };
}

/** Deterministic serialization so the unit test can compare byte-for-byte. */
export function serializeSubset(subset) {
  return `${JSON.stringify(subset, null, 2)}\n`;
}

/** Write the committed subset file; run via `node tools/icons.mjs`. */
export function writeSubset() {
  const out = join(ROOT, SUBSET_RELPATH);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, serializeSubset(extractSubset()));
  return out;
}

if (process.argv[1] && process.argv[1].endsWith('icons.mjs')) {
  const out = writeSubset();
  console.log(`icons.mjs: wrote ${SUBSET_RELPATH}`);
}
