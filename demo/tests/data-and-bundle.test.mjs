import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import {
  loadSourceInputs,
  validateAndCompileCards,
  runCompileCli,
} from '../scripts/compile-cards.mjs';
import { buildSingleFileHtml } from '../scripts/build.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLAYTEST_ROOT = path.resolve(HERE, '..');
const REPO_ROOT = path.resolve(PLAYTEST_ROOT, '..');

test('compiles all 131 cards with exact type counts and unique look signatures', () => {
  const inputs = loadSourceInputs(REPO_ROOT, PLAYTEST_ROOT);
  const compiled = validateAndCompileCards(inputs);

  assert.equal(compiled.cards.length, 131);
  const counts = compiled.cards.reduce((acc, card) => {
    acc[card.type] = (acc[card.type] || 0) + 1;
    return acc;
  }, {});
  assert.deepEqual(counts, {
    weapon: 58,
    summon: 26,
    passive: 35,
    economy: 12,
  });

  const sigs = new Set();
  for (const card of compiled.cards) {
    assert.ok(card.playerSpec, `${card.id} missing playerSpec`);
    assert.ok(card.bossSpec, `${card.id} missing bossSpec`);
    assert.ok(card.lookSpec, `${card.id} missing lookSpec`);
    assert.ok(
      Number.isInteger(card.maxLevel) && card.maxLevel >= 1 && card.maxLevel <= 5,
      `${card.id} invalid maxLevel`
    );
    sigs.add(JSON.stringify(card.lookSpec));
  }
  assert.equal(sigs.size, 131, 'all 131 cards must have distinct look signatures');
});

test('preserves critical card semantics: p_empower cap, w_turret offense, dual economy-summons, and p_comprehension stance', () => {
  const inputs = loadSourceInputs(REPO_ROOT, PLAYTEST_ROOT);
  const compiled = validateAndCompileCards(inputs);
  const byId = new Map(compiled.cards.map((c) => [c.id, c]));

  assert.equal(byId.get('p_empower').maxLevel, 1);
  for (const card of compiled.cards) {
    if (card.id !== 'p_empower') {
      assert.equal(card.maxLevel, 5, `${card.id} should default maxLevel=5`);
    }
  }

  const turret = byId.get('w_turret');
  assert.equal(turret.type, 'summon');
  assert.equal(turret.playerSpec.isOffensiveAction, true);

  for (const id of ['s_rat', 's_hen', 's_cornucopia']) {
    const c = byId.get(id);
    assert.equal(c.type, 'economy');
    assert.equal(c.tags[0], 'summon');
    assert.equal(c.playerSpec.dualEconomySummon, true);
  }

  const comp = byId.get('p_comprehension');
  assert.equal(comp.bossSpec.params.threeStateStance, true);
  assert.equal(comp.bossSpec.params.noBaseStatBuff, true);
  assert.equal(comp.bossSpec.params.speed_mult, undefined);
  assert.equal(comp.bossSpec.params.dmg_mult, undefined);
  assert.equal(comp.bossSpec.params.hp_mult, undefined);
});

test('rejects missing card bindings, unsafe boss bounds, and raw boss stat buffs', () => {
  const inputs = loadSourceInputs(REPO_ROOT, PLAYTEST_ROOT);

  const missingClone = structuredClone(inputs);
  delete missingClone.bindings.cards.w_homing;
  assert.throws(() => validateAndCompileCards(missingClone), /w_homing/);

  const badWarning = structuredClone(inputs);
  badWarning.bindings.cards.w_scatterknife.bossSpec.params.warning = 0.4;
  assert.throws(() => validateAndCompileCards(badWarning), /warning/);

  const badSubCount = structuredClone(inputs);
  badSubCount.bindings.cards.w_burst.bossSpec.params.sub_per_attack = 6;
  assert.throws(() => validateAndCompileCards(badSubCount), /sub_per_attack/);

  const badBossBuff = structuredClone(inputs);
  badBossBuff.bindings.cards.p_comprehension.bossSpec.params.hp_mult = 1.15;
  assert.throws(() => validateAndCompileCards(badBossBuff), /p_comprehension/);
});

test('runCompileCli emits valid compiled-cards.json and buildSingleFileHtml bundles synthetic fixture cleanly', () => {
  const result = runCompileCli({ repoRoot: REPO_ROOT, playtestRoot: PLAYTEST_ROOT, checkOnly: true });
  assert.equal(result.count, 131);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cut-bundle-fixture-'));
  try {
    const srcDir = path.join(tmpDir, 'src');
    const simDir = path.join(srcDir, 'sim');
    const dataDir = path.join(tmpDir, 'data');
    fs.mkdirSync(simDir, { recursive: true });
    fs.mkdirSync(dataDir, { recursive: true });

    fs.writeFileSync(
      path.join(srcDir, 'template.html'),
      '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>测试</title><style>/*__INLINE_CSS__*/</style></head><body><div id="app"></div><script>/*__INLINE_JS__*/</script></body></html>',
      'utf8'
    );
    fs.writeFileSync(path.join(srcDir, 'styles.css'), 'body{margin:0;background:#090D16;}', 'utf8');
    fs.writeFileSync(path.join(dataDir, 'constants.json'), JSON.stringify({ fixedHz: 60 }), 'utf8');
    fs.writeFileSync(
      path.join(simDir, 'helper.mjs'),
      'export function addOne(x) { return x + 1; }\n',
      'utf8'
    );
    fs.writeFileSync(
      path.join(srcDir, 'main.mjs'),
      "import { addOne } from './sim/helper.mjs';\nwindow.__TEST_VAL = addOne(DATA_CONSTANTS.fixedHz);\n",
      'utf8'
    );

    const html = buildSingleFileHtml({
      templatePath: path.join(srcDir, 'template.html'),
      stylesPath: path.join(srcDir, 'styles.css'),
      dataFiles: { DATA_CONSTANTS: path.join(dataDir, 'constants.json') },
      entryPath: path.join(srcDir, 'main.mjs'),
    });

    assert.equal(html.includes('<script type="module">'), false);
    assert.equal(/https?:\/\//i.test(html), false);
    assert.equal(/\bfetch\s*\(/.test(html), false);

    const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
    assert.ok(scriptMatch, 'bundled HTML must contain a classic <script> block');
    new vm.Script(scriptMatch[1]);
    const sandbox = { window: {} };
    vm.runInNewContext(scriptMatch[1], sandbox);
    assert.equal(sandbox.window.__TEST_VAL, 61);

    const cliTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cut-compile-check-'));
    try {
      const cliDataDir = path.join(cliTmp, 'data');
      fs.mkdirSync(cliDataDir, { recursive: true });
      fs.copyFileSync(path.join(PLAYTEST_ROOT, 'data', 'constants.json'), path.join(cliDataDir, 'constants.json'));
      fs.copyFileSync(path.join(PLAYTEST_ROOT, 'data', 'card-bindings.json'), path.join(cliDataDir, 'card-bindings.json'));

      assert.throws(() => runCompileCli({ repoRoot: REPO_ROOT, playtestRoot: cliTmp, checkOnly: true }), /ENOENT/);
      assert.equal(fs.existsSync(path.join(cliDataDir, 'compiled-cards.json')), false);

      runCompileCli({ repoRoot: REPO_ROOT, playtestRoot: cliTmp, checkOnly: false });
      assert.equal(runCompileCli({ repoRoot: REPO_ROOT, playtestRoot: cliTmp, checkOnly: true }).count, 131);

      const compiledPath = path.join(cliDataDir, 'compiled-cards.json');
      const parsed = JSON.parse(fs.readFileSync(compiledPath, 'utf8'));
      parsed.cards[0].nameZh = 'STALE';
      fs.writeFileSync(compiledPath, JSON.stringify(parsed, null, 2), 'utf8');
      assert.throws(() => runCompileCli({ repoRoot: REPO_ROOT, playtestRoot: cliTmp, checkOnly: true }), /stale/i);
    } finally {
      fs.rmSync(cliTmp, { recursive: true, force: true });
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
