import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRng } from '../src/sim/rng.mjs';
import { createClock, stepClock } from '../src/sim/clock.mjs';
import { createPauseManager } from '../src/sim/pause.mjs';
import { createInputState, computeMoveVector, screenToLogicalCenter } from '../src/sim/input.mjs';
import { createRunState } from '../src/sim/state.mjs';
import { getCharacterCatalog, canBuyCharacter, buyCharacter } from '../src/sim/characters.mjs';
import { computeAttributes, computeDamage, computeFinalCooldown } from '../src/sim/attributes.mjs';
import { createPlayer, movePlayer, queuePlayerHit, resolvePlayerHits } from '../src/sim/player.mjs';

const PLAYTEST_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const constants = JSON.parse(fs.readFileSync(path.join(PLAYTEST_ROOT, 'data', 'constants.json'), 'utf8'));
const charactersData = JSON.parse(fs.readFileSync(path.join(PLAYTEST_ROOT, 'data', 'characters.json'), 'utf8'));
const layersData = JSON.parse(fs.readFileSync(path.join(PLAYTEST_ROOT, 'data', 'layers.json'), 'utf8'));

test('clock steps deterministically and clamps/discards invalid dt', () => {
  const clock = createClock();
  for (let i = 0; i < 60; i++) {
    stepClock(clock, 1 / 60, constants.maxDt);
  }
  assert.ok(Math.abs(clock.t - 1.0) < 1e-9);
  assert.ok(Math.abs(clock.layerT - 1.0) < 1e-9);

  const acceptedNeg = stepClock(clock, -0.1, constants.maxDt);
  const acceptedNaN = stepClock(clock, Number.NaN, constants.maxDt);
  assert.equal(acceptedNeg, 0);
  assert.equal(acceptedNaN, 0);

  const clamped = stepClock(clock, 0.4, constants.maxDt);
  assert.equal(clamped, 0.05);
});

test('pause manager keeps clock frozen until all orthogonal reasons clear and blocks held mouse until release', () => {
  const input = createInputState();
  const pm = createPauseManager({ isMouseDown: () => input.mouseDown });
  input.mouseDown = true;
  input.mouseLogicalX = 200;
  input.mouseLogicalY = 0;

  pm.add('merchant');
  pm.add('levelup');
  assert.equal(pm.isPaused(), true);

  pm.remove('merchant');
  assert.equal(pm.isPaused(), true);

  pm.remove('levelup');
  assert.equal(pm.isPaused(), false);
  assert.equal(pm.requiresMouseRelease, true);

  // While mouse stayed held across pause boundary, player must not move
  const vecHeld = computeMoveVector(input, { holdMouseMove: true, mouseDeadzonePx: 20, pauseManager: pm });
  assert.deepEqual(vecHeld, { x: 0, y: 0 });

  // After releasing and pressing again, movement resumes
  pm.notifyMouseReleased();
  assert.equal(pm.requiresMouseRelease, false);
  const vecPressed = computeMoveVector(input, { holdMouseMove: true, mouseDeadzonePx: 20, pauseManager: pm });
  assert.equal(vecPressed.x, 1);
  assert.equal(vecPressed.y, 0);
});

test('keyboard 8-way normalization and bounding-rect HiDPI pointer mapping work accurately', () => {
  const pm = createPauseManager();
  const input = createInputState();
  input.keys.KeyW = true;
  input.keys.KeyD = true;

  const diag = computeMoveVector(input, { holdMouseMove: true, mouseDeadzonePx: 20, pauseManager: pm });
  const len = Math.hypot(diag.x, diag.y);
  assert.ok(Math.abs(len - 1) < 1e-9);

  const rect = { left: 100, top: 50, width: 1280, height: 720 };
  const mapped = screenToLogicalCenter(100 + 640 + 320, 50 + 360 - 180, rect, 1600, 900);
  assert.ok(Math.abs(mapped.x - 400) < 1e-6);
  assert.ok(Math.abs(mapped.y - -225) < 1e-6);

  const charMap = getCharacterCatalog(charactersData);
  const swordDef = charMap.get('swordmaster');
  const formDef = charMap.get('formationist');
  const pSword = createPlayer(swordDef, constants);
  const pForm = createPlayer(formDef, constants);
  movePlayer(pSword, diag, 1.0, computeAttributes(pSword.baseStats, [], constants));
  movePlayer(pForm, diag, 1.0, computeAttributes(pForm.baseStats, [], constants));
  assert.ok(Math.abs(Math.hypot(pSword.x, pSword.y) - swordDef.speed) < 1e-6);
  assert.ok(Math.abs(Math.hypot(pForm.x, pForm.y) - formDef.speed) < 1e-6);
});

test('attributes formulas and same-tick max damage resolution work cleanly', () => {
  assert.equal(computeDamage({ rawDamage: 20, armor: 3, damageTakenMult: 1.0 }), 17);
  assert.equal(computeDamage({ rawDamage: 2, armor: 10, damageTakenMult: 1.0 }), 1);
  assert.equal(computeFinalCooldown(0.4, 0.8, constants.minCardCooldown), constants.minCardCooldown);

  const charMap = getCharacterCatalog(charactersData);
  const rng = createRng(12345);
  const engDef = charMap.get('engineer');
  const player = createPlayer(engDef, constants);
  const stats = computeAttributes(player.baseStats, [], constants);
  const hpBefore = player.hp;

  queuePlayerHit(player, { rawDamage: 10, killer: '普通怪', damageSource: 'contact', sourceCard: null, cutIndex: null });
  queuePlayerHit(player, { rawDamage: 20, killer: '精英怪', damageSource: 'contact', sourceCard: 'w_sweep', cutIndex: 2 });

  const applied = resolvePlayerHits(player, 5.0, stats, rng, constants);
  const expectedDmg = Math.max(1, Math.round((20 - (engDef.armor || 0)) * (engDef.damageTakenMult ?? 1)));
  assert.equal(applied.damageApplied, expectedDmg);
  assert.equal(player.hp, hpBefore - expectedDmg);
  assert.equal(player.lastHitInfo.killer, '精英怪');
  assert.equal(player.lastHitInfo.sourceCard, 'w_sweep');
  assert.equal(player.postHitInvulnUntil, 5.0 + constants.playerPostHitInvulnSec);
});

test('character catalog unlock checks and run state initialization behave consistently', () => {
  const charMap = getCharacterCatalog(charactersData);
  const formCost = charMap.get('formationist').cost;
  assert.equal(canBuyCharacter({ id: 'formationist', metaGold: formCost - 1, unlockedIds: ['swordmaster'], charactersData }), false);
  assert.equal(canBuyCharacter({ id: 'formationist', metaGold: formCost, unlockedIds: ['swordmaster'], charactersData }), true);

  const bought = buyCharacter({ id: 'formationist', metaGold: formCost + 50, unlockedIds: ['swordmaster'], charactersData });
  assert.equal(bought.ok, true);
  assert.equal(bought.metaGold, 50);
  assert.ok(bought.unlockedIds.includes('formationist'));

  const run = createRunState({
    seed: 99,
    characterId: 'swordmaster',
    constants,
    charactersData,
    layersData,
  });
  assert.equal(run.phase, 'RUN');
  assert.equal(run.layerIndex, 1);
  assert.equal(run.cutsLeft, layersData.layers[0].cutChargesGranted);
});
