// Computes a SHA-256 over every data/*.json in name order, so a balance report
// can name the exact data it was measured against. Sorted order and length
// prefixes keep it stable across filesystems and immune to concatenation tricks.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * @param {string} dir directory holding the JSON files (defaults to data/)
 * @returns {string} hex digest
 */
export function fingerprintData(dir = 'data') {
  const files = readdirSync(dir).filter(name => name.endsWith('.json')).sort();
  const hash = createHash('sha256');
  for (const name of files) {
    // A checkout may rewrite line endings, which changes no value.
    const bytes = Buffer.from(readFileSync(join(dir, name), 'utf8').replaceAll('\r\n', '\n'));
    hash.update(`${name}:${bytes.length}:`);
    hash.update(bytes);
    hash.update('\n');
  }
  return hash.digest('hex');
}
