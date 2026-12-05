import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import { createGameApp, runHeadlessThreeLayerSimulation } from '../src/main.mjs';
import { createRunState } from '../src/sim/state.mjs';
import { createInputState } from '../src/sim/input.mjs';
import { buildRunCardPool, installCard } from '../src/sim/cards.mjs';
import { executeCutCard } from '../src/sim/cut.mjs';
import { ensurePortalSpawned, resolveInteractAction } from '../src/sim/portal.mjs';
import { stepWorld } from '../src/sim/world.mjs';
import { formatPlaytestReport } from '../src/ui/report.mjs';
import { buildSingleFileHtml, verifyOfflineHtmlBundle } from '../scripts/build.mjs';

const PLAYTEST_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const data = {
  constants: JSON.parse(fs.readFileSync(path.join(PLAYTEST_ROOT, 'data', 'constants.json'), 'utf8')),
  enemiesData: JSON.parse(fs.readFileSync(path.join(PLAYTEST_ROOT, 'data', 'enemies.json'), 'utf8')),
  layersData: JSON.parse(fs.readFileSync(path.join(PLAYTEST_ROOT, 'data', 'layers.json'), 'utf8')),
  charactersData: JSON.parse(fs.readFileSync(path.join(PLAYTEST_ROOT, 'data', 'characters.json'), 'utf8')),
  cardsData: JSON.parse(fs.readFileSync(path.join(PLAYTEST_ROOT, 'data', 'compiled-cards.json'), 'utf8')),
};

test('headless 3-layer deterministic run completes WON with >= 4 varied cuts, merchant purchase, and full report', () => {
  const res = runHeadlessThreeLayerSimulation({
    seed: 202612,
    characterId: 'swordmaster',
    data,
    cutsTarget: 4,
  });

  assert.equal(res.run.phase, 'WON');
  assert.equal(res.run.layerTimesSec.length, 3);
  assert.ok(res.run.cutsHistory.length >= 4);
  const cutTypes = new Set(res.run.cutsHistory.map((c) => c.type));
  assert.ok(cutTypes.size >= 2, 'cuts should span multiple card categories');
  assert.equal(res.merchantPurchaseCount >= 1, true);

  const reportText = formatPlaytestReport(res.run);
  assert.ok(reportText.includes('通关胜利 (WON)'));
  assert.ok(reportText.includes('第 1 层'));
  assert.ok(reportText.includes('第 2 层'));
  assert.ok(reportText.includes('第 3 层'));
  assert.ok(reportText.includes(`#${res.run.cutsHistory[0].cutIndex} ${res.run.cutsHistory[0].nameZh}`));
});

test('BOSS real cut-move execution consumes p_revive, reaches LOST, and attributes boss_cut_move in death review', () => {
  const cardById = new Map(data.cardsData.cards.map((c) => [c.id, c]));
  const run = createRunState({
    seed: 991,
    characterId: 'formationist',
    constants: data.constants,
    charactersData: data.charactersData,
    layersData: data.layersData,
  });
  run.cardPool = buildRunCardPool({
    allCards: data.cardsData.cards,
    startingWeaponId: 'w_burst',
    rng: run.rng,
    constants: data.constants,
  });
  installCard(run, cardById.get('p_revive'));
  executeCutCard(run, cardById.get('w_burst'), { constants: data.constants });

  ensurePortalSpawned(run, data.constants);
  run.portal.x = run.player.x;
  run.portal.y = run.player.y;
  resolveInteractAction({ run, constants: data.constants, enemiesData: data.enemiesData, layersData: data.layersData, actionType: 'portal' });
  run.boss.moves = run.boss.moves.filter((m) => m.cardId === 'w_burst');
  run.boss.x = run.player.x - 160;
  run.boss.y = run.player.y;
  run.boss.speed = 0;

  const input = createInputState();
  for (let tick = 0; tick < 1800 && run.phase !== 'LOST'; tick++) {
    run.enemies = [];
    if (!run.reviveUsed || run.clock.t > run.player.postHitInvulnUntil) {
      run.player.hp = Math.min(run.player.hp, 1);
    }
    stepWorld(run, input, data, {}, 1 / 60);
  }

  assert.equal(run.phase, 'LOST');
  assert.equal(run.reviveUsed, true);
  assert.ok(run.lastDeathSummary);
  assert.equal(run.lastDeathSummary.damageSource, 'boss_cut_move');
  assert.equal(run.lastDeathSummary.sourceCard, 'w_burst');
  assert.equal(run.lastDeathSummary.cutIndex, 1);

  const reportText = formatPlaytestReport(run);
  assert.ok(reportText.includes('阵亡失败 (LOST)'));
  assert.ok(reportText.includes('死亡回顾'));
  assert.ok(reportText.includes('w_burst'));
});

test('bundled dist HTML matches live build output, passes offline audit, and runs VM gameplay + modal flows', () => {
  assert.equal(typeof createGameApp, 'function');
  const distPath = path.join(PLAYTEST_ROOT, 'dist', 'cut-survivor-playtest.html');
  assert.equal(fs.existsSync(distPath), true, 'cut-survivor-playtest.html must be built before integration bundle check');
  const html = fs.readFileSync(distPath, 'utf8');
  const expectedHtml = buildSingleFileHtml({
    templatePath: path.join(PLAYTEST_ROOT, 'src', 'template.html'),
    stylesPath: path.join(PLAYTEST_ROOT, 'src', 'styles.css'),
    dataFiles: {
      DATA_CONSTANTS: path.join(PLAYTEST_ROOT, 'data', 'constants.json'),
      DATA_ENEMIES: path.join(PLAYTEST_ROOT, 'data', 'enemies.json'),
      DATA_LAYERS: path.join(PLAYTEST_ROOT, 'data', 'layers.json'),
      DATA_CHARACTERS: path.join(PLAYTEST_ROOT, 'data', 'characters.json'),
      DATA_CARDS: path.join(PLAYTEST_ROOT, 'data', 'compiled-cards.json'),
    },
    entryPath: path.join(PLAYTEST_ROOT, 'src', 'main.mjs'),
  });
  assert.equal(html, expectedHtml, 'dist HTML must stay synchronized with src/ and data/ sources');
  assert.doesNotThrow(() => verifyOfflineHtmlBundle(html));
  assert.ok(Buffer.byteLength(html, 'utf8') > 40000);

  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch);

  const els = new Map();
  let elemSeq = 0;
  const noop = () => {};
  const ctx2d = new Proxy({}, { get: (_t, prop) => (prop === 'fillStyle' || prop === 'strokeStyle' ? '' : noop) });
  function getEl(id) {
    if (!els.has(id)) {
      const listeners = {};
      els.set(id, {
        id,
        type: id.includes('toggle') || id.includes('mute') || id.includes('shake') || id.includes('hold') || id.includes('reduced') ? 'checkbox' : 'div',
        checked: false,
        value: '70',
        textContent: '',
        innerHTML: '',
        style: {},
        width: 1280,
        height: 720,
        disabled: false,
        classList: {
          _s: new Set(['hidden']),
          add(c) { this._s.add(c); },
          remove(c) { this._s.delete(c); },
          toggle(c, f) { if (f === undefined) this._s.has(c) ? this._s.delete(c) : this._s.add(c); else f ? this._s.add(c) : this._s.delete(c); },
          contains(c) { return this._s.has(c); },
        },
        addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
        dispatch(type, ev = {}) { for (const fn of listeners[type] || []) fn({ target: this, stopPropagation: noop, ...ev }); },
        appendChild: noop,
        getContext() { return ctx2d; },
        getBoundingClientRect() { return { left: 0, top: 0, width: 1280, height: 720 }; },
      });
    }
    return els.get(id);
  }

  let rafCb = null;
  const winListeners = {};
  const winObj = {
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio: 1,
    addEventListener(type, fn) { (winListeners[type] ||= []).push(fn); },
    dispatch(type, ev = {}) { for (const fn of winListeners[type] || []) fn({ ...ev }); },
    requestAnimationFrame(fn) { rafCb = fn; },
  };
  const docObj = {
    getElementById: getEl,
    createElement: (tag) => getEl(`${tag}_${++elemSeq}`),
  };

  const sandbox = {
    window: winObj,
    document: docObj,
    navigator: {},
    globalThis: null,
    Math,
    Date,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Set,
    Map,
    JSON,
    Error,
  };
  sandbox.globalThis = sandbox;

  vm.runInNewContext(scriptMatch[1], sandbox);
  assert.equal(winObj.__CUT_PLAYTEST__.getState().phase, 'TITLE');

  // Escape closes QuickRef on title screen and repeat keydown does not toggle mute twice
  winObj.dispatch('keydown', { code: 'KeyH', repeat: false });
  assert.equal(getEl('modal-quickref').classList.contains('hidden'), false);
  winObj.dispatch('keydown', { code: 'Escape', repeat: false });
  assert.equal(getEl('modal-quickref').classList.contains('hidden'), true);

  winObj.dispatch('keydown', { code: 'KeyM', repeat: false });
  assert.equal(getEl('title-mute').checked, true);
  winObj.dispatch('keydown', { code: 'KeyM', repeat: true });
  assert.equal(getEl('title-mute').checked, true, 'OS key repeat must not re-toggle mute');

  // Toggle unlock-all -> uncheck must reset locked selection back to playable starter
  getEl('toggle-unlock-all').checked = true;
  getEl('toggle-unlock-all').dispatch('change');
  assert.equal(getEl('toggle-unlock-all').checked, true);
  getEl('toggle-unlock-all').checked = false;
  getEl('toggle-unlock-all').dispatch('change');
  assert.equal(getEl('toggle-unlock-all').checked, false);

  getEl('btn-start-run').dispatch('click');
  assert.equal(winObj.__CUT_PLAYTEST__.getState().phase, 'RUN');
  assert.equal(typeof rafCb, 'function');
  let now = 0;
  for (let i = 0; i < 6; i++) {
    now += 25;
    assert.doesNotThrow(() => rafCb(now));
  }

  // Blur resets held mouse and ESC pauses/resumes cleanly
  winObj.dispatch('blur');
  winObj.dispatch('focus');
  winObj.dispatch('keydown', { code: 'KeyP', repeat: false });
  assert.equal(getEl('modal-pause').classList.contains('hidden'), false);
  winObj.dispatch('keydown', { code: 'Escape', repeat: false });
  assert.equal(getEl('modal-pause').classList.contains('hidden'), true);
});
