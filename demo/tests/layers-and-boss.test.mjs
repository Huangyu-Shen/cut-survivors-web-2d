import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRunState } from '../src/sim/state.mjs';
import { createInputState } from '../src/sim/input.mjs';
import { buildRunCardPool, installCard } from '../src/sim/cards.mjs';
import { executeCutCard } from '../src/sim/cut.mjs';
import { spawnEnemyFromDef, stepEnemies } from '../src/sim/enemies.mjs';
import { applyDamageToTarget, stepWeapons } from '../src/sim/weapons.mjs';
import { queuePlayerHit } from '../src/sim/player.mjs';
import { stepSpawner } from '../src/sim/spawner.mjs';
import { spawnXpOrb, spawnItemPickup, applyNukeBlast, stepPickups } from '../src/sim/pickups.mjs';
import { stepMerchantSchedule, interactWithMerchant, buyMerchantCard, buyMerchantHeal } from '../src/sim/merchant.mjs';
import { ensurePortalSpawned, resolveInteractAction } from '../src/sim/portal.mjs';
import { spawnLayerBoss, stepBoss } from '../src/sim/boss.mjs';
import { computeBossKillBounty } from '../src/sim/bounty.mjs';
import { stepWorld } from '../src/sim/world.mjs';
import { stepSummons } from '../src/sim/summons.mjs';
import { computeAttributes } from '../src/sim/attributes.mjs';

const PLAYTEST_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const constants = JSON.parse(fs.readFileSync(path.join(PLAYTEST_ROOT, 'data', 'constants.json'), 'utf8'));
const charactersData = JSON.parse(fs.readFileSync(path.join(PLAYTEST_ROOT, 'data', 'characters.json'), 'utf8'));
const layersData = JSON.parse(fs.readFileSync(path.join(PLAYTEST_ROOT, 'data', 'layers.json'), 'utf8'));
const enemiesData = JSON.parse(fs.readFileSync(path.join(PLAYTEST_ROOT, 'data', 'enemies.json'), 'utf8'));
const cardsData = JSON.parse(fs.readFileSync(path.join(PLAYTEST_ROOT, 'data', 'compiled-cards.json'), 'utf8'));

function makeRun(seed = 2026) {
  const run = createRunState({ seed, characterId: 'swordmaster', constants, charactersData, layersData });
  run.cardPool = buildRunCardPool({
    allCards: cardsData.cards,
    startingWeaponId: 'w_homing',
    rng: run.rng,
    constants,
  });
  const cardById = new Map(cardsData.cards.map((c) => [c.id, c]));
  installCard(run, cardById.get('w_homing'), { cardById, constants });
  return { run, cardById };
}

test('layers scale 4->6->8 enemies with layer multipliers and carry cards/gold across BOSS clear', () => {
  const { run, cardById } = makeRun(1);
  const pool1 = enemiesData.normalEnemies.filter((e) => e.minLayer <= 1);
  const pool2 = enemiesData.normalEnemies.filter((e) => e.minLayer <= 2);
  const pool3 = enemiesData.normalEnemies.filter((e) => e.minLayer <= 3);
  assert.equal(pool1.length, 4);
  assert.equal(pool2.length, 6);
  assert.equal(pool3.length, 8);

  const l2Enemy = spawnEnemyFromDef(enemiesData.normalEnemies.find((e) => e.id === 'enemy_normal'), layersData.layers[1], { x: 100, y: 0, idx: 1 });
  assert.equal(l2Enemy.hp, Math.round(30 * layersData.layers[1].hpMult));

  // Cut 1 card and earn bounty on Layer 1 clear -> vacuum ground XP/gold + 50% missing HP heal
  executeCutCard(run, cardById.get('w_volley'), { constants });
  run.player.hp = 40;
  spawnXpOrb(run, 500, 500, 12);
  run.goldPickups.push({ x: 500, y: 500, value: 10, magnetized: false });

  ensurePortalSpawned(run, constants);
  run.portal.x = run.player.x;
  run.portal.y = run.player.y;
  resolveInteractAction({ run, constants, enemiesData, layersData, cardsData, actionType: 'portal' });
  assert.equal(run.phase, 'BOSS_ACTIVE');

  run.boss.hp = 0;
  const stats = computeAttributes(run.player.baseStats, [...run.ownedCards.values()], constants);
  stepWorld(run, createInputState(), { constants, enemiesData, layersData, cardsData }, { holdMouseMove: true }, 1 / 60, stats);

  assert.equal(run.layerIndex, 2);
  assert.equal(run.phase, 'RUN');
  assert.equal(run.player.hp, 70);
  assert.ok(run.gold >= 10);
  assert.ok(run.bountyEarnedTotal > 0);
  assert.equal(run.ownedCards.has('w_homing'), true);
});

test('frenzy activates at 420s, cancels on BOSS summon, and yields to same-tick portal interaction', () => {
  const { run } = makeRun(2);
  const data = { constants, enemiesData, layersData, cardsData };
  run.clock.layerT = 419.99;
  ensurePortalSpawned(run, constants);
  run.portal.x = run.player.x;
  run.portal.y = run.player.y;

  // Same-tick portal trigger wins over frenzy at 420s
  stepWorld(run, createInputState(), data, { holdMouseMove: true, interactPressed: true }, 0.05);
  assert.equal(run.phase, 'BOSS_ACTIVE');
  assert.equal(run.frenzyActive, false);

  // Separate run: crosses 420 without portal -> enters frenzy; later portal cancels frenzy
  const { run: run2 } = makeRun(3);
  run2.clock.layerT = 419.99;
  stepWorld(run2, createInputState(), data, {}, 0.05);
  assert.equal(run2.frenzyActive, true);
  spawnLayerBoss(run2, { enemiesData, layersData, constants });
  assert.equal(run2.phase, 'BOSS_ACTIVE');
  assert.equal(run2.frenzyActive, false);
});

test('XP orb pool merges oldest orbs above 600 preserving exact sum, and nuke differentiates elite/boss/adds', () => {
  const { run } = makeRun(4);
  let totalXp = 0;
  for (let i = 0; i < 601; i++) {
    const val = (i % 5) + 1;
    totalXp += val;
    spawnXpOrb(run, i, 0, val, constants);
  }
  assert.ok(run.xpOrbs.length <= 510);
  const postSum = run.xpOrbs.reduce((s, o) => s + o.value, 0);
  assert.equal(postSum, totalXp);

  // Full HP does not pick up heal item
  spawnItemPickup(run, 0, 0, 'heal');
  const stats = computeAttributes(run.player.baseStats, [...run.ownedCards.values()], constants);
  stepPickups(run, 1 / 60, stats, constants);
  assert.equal(run.itemPickups.length, 1);

  // Nuke damage checks
  const elite = spawnEnemyFromDef(enemiesData.elite, layersData.layers[0], { x: 80, y: 0, idx: 1, isElite: true });
  const bossAdd = spawnEnemyFromDef(enemiesData.normalEnemies[0], layersData.layers[0], { x: 100, y: 0, idx: 2, isBossAdd: true });
  run.enemies.push(elite, bossAdd);
  spawnLayerBoss(run, { enemiesData, layersData, constants });
  const bossHpBefore = run.boss.hp;

  applyNukeBlast(run, constants);
  assert.equal(elite.hp, Math.round(elite.maxHp * 0.5));
  assert.equal(bossAdd.hp, 0);
  assert.equal(run.xpOrbs.filter((o) => o.fromBossAdd).length, 0);
  assert.equal(run.boss.hp, bossHpBefore);
});

test('merchant visits on schedule with stateful shelf and beats portal on overlapping E press', () => {
  const { run } = makeRun(5);
  run.clock.layerT = 75.0;
  stepMerchantSchedule(run, layersData.layers[0], constants, cardsData.cards);
  assert.ok(run.merchant);

  ensurePortalSpawned(run, constants);
  run.portal.x = run.player.x + 20;
  run.portal.y = run.player.y;
  run.merchant.x = run.player.x + 20;
  run.merchant.y = run.player.y;

  const chosen = resolveInteractAction({ run, constants, enemiesData, layersData, cardsData, actionType: 'auto' });
  assert.equal(chosen, 'merchant');

  // Buying marks sold and preserves shelf across re-entry
  run.gold = 500;
  run.player.hp = run.player.maxHp;
  assert.equal(buyMerchantHeal(run, constants).ok, false);

  const buyRes = buyMerchantCard(run, 0, { cardById: new Map(cardsData.cards.map((c) => [c.id, c])), constants });
  assert.equal(buyRes.ok, true);
  assert.equal(run.merchant.offers[0].sold, true);
  assert.equal(interactWithMerchant(run, constants).offers[0].sold, true);
});

test('BOSS sub-object cap defers casts without deleting existing shots, and mutual-kill defaults LOST', () => {
  const { run, cardById } = makeRun(6);
  executeCutCard(run, cardById.get('w_burst'), { constants });
  spawnLayerBoss(run, { enemiesData, layersData, constants });
  // Ensure w_burst (needs >= 3 sub-objects) is next up
  run.boss.moves = run.boss.moves.filter((m) => m.cardId === 'w_burst');

  for (let i = 0; i < 18; i++) {
    run.enemyProjectiles.push({ id: `ex_${i}`, x: 200, y: 200, vx: 10, vy: 0, damage: 5, radius: 6, expireAt: 999 });
  }
  run.boss.nextCastAt = run.clock.t;
  stepBoss(run, 1 / 60, constants);
  assert.ok(run.boss.activeCast, 'first step should begin activeCast telegraph');

  const origFireAt = run.boss.activeCast.fireAt;
  run.clock.t = origFireAt + 0.01;
  stepBoss(run, 1 / 60, constants);
  assert.equal(run.enemyProjectiles.length, 18, 'existing projectiles must not be deleted');
  assert.ok(run.boss.activeCast, 'cast must remain deferred while over sub-object cap');
  assert.ok(run.boss.activeCast.fireAt > origFireAt, 'fireAt should be deferred by bossSubDeferSec');

  // Clear projectiles and advance to deferred fireAt -> w_burst fires cleanly
  run.enemyProjectiles = [];
  run.clock.t = run.boss.activeCast.fireAt + 0.01;
  stepBoss(run, 1 / 60, constants);
  assert.equal(run.boss.activeCast, null);
  assert.ok(run.enemyProjectiles.length > 0, 'deferred w_burst cast should now fire');

  // Mutual kill on same tick (#13): BOSS death checked FIRST -> advances layer + player healed
  run.player.hp = 5;
  run.player.pendingHits.push({ rawDamage: 50, killer: run.boss.nameZh, damageSource: 'contact', sourceCard: null, cutIndex: null });
  run.boss.hp = 0;
  stepWorld(run, createInputState(), { constants, enemiesData, layersData, cardsData }, {}, 1 / 60);
  // After BOSS-first order: boss clear -> layer advance + cross-layer heal -> player alive
  assert.equal(run.phase, 'RUN', 'after BOSS-first mutual kill: boss dead, layer advanced, player healed, phase RUN');
  assert.ok(run.boss === null, 'boss should be cleared');
  assert.ok(run.player.hp > 5, 'player should receive cross-layer heal');
});

test('supports Layer 2/3 specialties, nuke elite rewards, and summon bankedGold debt repayment', () => {
  const { run, cardById } = makeRun(7);
  const splitter = spawnEnemyFromDef(enemiesData.normalEnemies.find((e) => e.id === 'enemy_splitter'), layersData.layers[1], { x: 120, y: 0, idx: 1 });
  const guardian = spawnEnemyFromDef(enemiesData.normalEnemies.find((e) => e.id === 'enemy_guardian'), layersData.layers[2], { x: 100, y: 0, idx: 2 });
  const bomber = spawnEnemyFromDef(enemiesData.normalEnemies.find((e) => e.id === 'enemy_bomber'), layersData.layers[2], { x: 20, y: 0, idx: 3 });
  splitter.hp = 0;
  run.enemies.push(splitter, guardian, bomber);
  stepEnemies(run, 1 / 60, constants, { layerDef: layersData.layers[1], enemiesData });
  const children1 = run.enemies.filter((e) => e.isSplitChild);
  assert.ok(children1.length >= 2);
  assert.equal(children1[0].maxHp, Math.round(enemiesData.normalEnemies.find((e) => e.id === 'enemy_splitter').splitChild.hp * layersData.layers[1].hpMult));

  // Second splitter dying later must get strictly distinct monotonic IDs
  const splitter2 = spawnEnemyFromDef(enemiesData.normalEnemies.find((e) => e.id === 'enemy_splitter'), layersData.layers[1], { x: 140, y: 0, idx: 99 });
  splitter2.hp = 0;
  run.enemies.push(splitter2);
  stepEnemies(run, 1 / 60, constants, { layerDef: layersData.layers[1], enemiesData });
  const allChildIds = run.enemies.filter((e) => e.isSplitChild).map((e) => e.id);
  assert.equal(new Set(allChildIds).size, allChildIds.length, 'split children must have unique IDs');
  assert.ok(bomber.armedUntil > 0);
  assert.ok(guardian.auraRadiusPx > 0);

  // Nuke killing a weakened elite awards killsTotal and XP orbs
  const weakElite = spawnEnemyFromDef(enemiesData.elite, layersData.layers[0], { x: 80, y: 0, idx: 500, isElite: true });
  weakElite.hp = 10;
  run.enemies.push(weakElite);
  const killsBefore = run.killsTotal;
  const orbsBefore = run.xpOrbs.length;
  applyNukeBlast(run, constants);
  assert.ok(run.killsTotal > killsBefore);
  assert.ok(run.xpOrbs.length > orbsBefore);

  // Expired s_hen pays bankedGold against run.debt via addGoldWithDebt
  installCard(run, cardById.get('s_hen'), { cardById, constants });
  run.debt = 15;
  run.gold = 0;
  run.summons.push({ id: 'hen_exp', cardId: 's_hen', x: 0, y: 0, hp: 10, maxHp: 10, damage: 1, expireAt: run.clock.t, bankedGold: 10 });
  stepSummons(run, 1 / 60, computeAttributes(run.player.baseStats, run.ownedCards.values(), constants), constants);
  assert.equal(run.debt, 5);
  assert.equal(run.gold, 0);

  const bountyFast = computeBossKillBounty(run, { summonSec: 60, constants });
  const bountySlow = computeBossKillBounty(run, { summonSec: 400, constants });
  assert.ok(bountyFast.total > bountySlow.total);
});

test('guardian aura reduces damage by 25% for allies inside aura', () => {
  const { run } = makeRun(10);
  const normalDef = enemiesData.normalEnemies.find((e) => e.id === 'enemy_normal');
  const guardianDef = enemiesData.normalEnemies.find((e) => e.id === 'enemy_guardian');
  const layer3 = layersData.layers[2];

  // Guardian at origin, aura radius 160px
  const guardian = spawnEnemyFromDef(guardianDef, layer3, { x: 0, y: 0, idx: 1 });
  // Enemy inside aura (50px from guardian — within 160px radius)
  const inside = spawnEnemyFromDef(normalDef, layer3, { x: 50, y: 0, idx: 2 });
  // Enemy outside aura (300px from guardian — beyond 160px radius)
  const outside = spawnEnemyFromDef(normalDef, layer3, { x: 300, y: 0, idx: 3 });
  run.enemies.push(guardian, inside, outside);

  // Player far so chase behavior doesn't matter
  run.player.x = 10000;
  run.player.y = 10000;

  // stepEnemies computes auraReduction on all enemies
  stepEnemies(run, 1 / 60, constants, { layerDef: layer3, enemiesData });

  // Inside enemy should have auraReduction = 0.25 (from guardian's auraDamageReduction)
  assert.equal(inside.auraReduction, guardianDef.auraDamageReduction, 'inside enemy should have aura reduction');
  assert.equal(outside.auraReduction, 0, 'outside enemy should have zero aura reduction');

  // Apply same raw damage to both — inside takes 25% less
  const rawDmg = 40;
  const insideDealt = applyDamageToTarget(run, { ...inside, hp: inside.maxHp }, rawDmg);
  const outsideDealt = applyDamageToTarget(run, { ...outside, hp: outside.maxHp }, rawDmg);
  assert.equal(insideDealt.dealt, Math.round(rawDmg * (1 - guardianDef.auraDamageReduction)));
  assert.equal(outsideDealt.dealt, rawDmg, 'outside enemy takes full damage');
});

test('bomber explodes for damage at blastRadiusPx when armedUntil passes', () => {
  const { run } = makeRun(11);
  const bomberDef = enemiesData.normalEnemies.find((e) => e.id === 'enemy_bomber');
  const layer3 = layersData.layers[2];

  // Bomber near player — player inside blast radius
  run.player.x = 10;
  run.player.y = 0;
  const bomber = spawnEnemyFromDef(bomberDef, layer3, { x: 0, y: 0, idx: 1 });
  // Arm the bomber: armedUntil = current clock t + fuse
  run.clock.t = 10;
  bomber.armedUntil = run.clock.t; // armed immediately
  run.enemies.push(bomber);

  // Clear pending hits so we can count them
  run.player.pendingHits = [];

  // Step past armedUntil — should trigger explosion
  stepEnemies(run, 1 / 60, constants, { layerDef: layer3, enemiesData });

  assert.equal(bomber.hp, 0, 'bomber should be marked dead after explosion');
  assert.ok(run.player.pendingHits.length >= 1, 'player should have queued hit from bomber');
  if (run.player.pendingHits.length > 0) {
    assert.ok(run.player.pendingHits[0].rawDamage >= bomber.damage);
  }
});

test('charger executes telegraph_dash windup->dash->cooldown cycle', () => {
  const { run } = makeRun(12);
  const chargerDef = enemiesData.normalEnemies.find((e) => e.id === 'enemy_charger');
  const layer2 = layersData.layers[1];

  // Player within trigger range (260px)
  run.player.x = 100;
  run.player.y = 0;
  run.clock.t = 0;
  const charger = spawnEnemyFromDef(chargerDef, layer2, { x: 0, y: 0, idx: 1 });
  run.enemies.push(charger);

  // Step 1: first tick should trigger windup (charger.dashState becomes 'windup')
  stepEnemies(run, 1 / 60, constants, { layerDef: layer2, enemiesData });
  assert.equal(charger.dashState, 'windup', 'charger should enter windup state when player in range');

  // Step 2: advance time past windupSec (0.7s) — should enter 'dash'
  run.clock.t = 0.71;
  const xBeforeTransition = charger.x;
  stepEnemies(run, 1 / 60, constants, { layerDef: layer2, enemiesData });
  assert.equal(charger.dashState, 'dash', 'charger should transition to dash after windup');
  // Same tick that transitions from windup doesn't execute dash movement yet
  assert.equal(charger.x, xBeforeTransition, 'no movement on transition tick');

  // Step 3: now in dash state — charger should move
  const xBefore = charger.x;
  run.clock.t = 0.72;
  stepEnemies(run, 1 / 60, constants, { layerDef: layer2, enemiesData });
  assert.equal(charger.dashState, 'dash', 'should still be in dash');
  assert.notEqual(charger.x, xBefore, 'charger should move during dash execution');

  // Step 4: advance past dashSec — should enter chase (cooldown)
  run.clock.t = 0.71 + chargerDef.dashSec + 0.01;
  stepEnemies(run, 1 / 60, constants, { layerDef: layer2, enemiesData });
  assert.equal(charger.dashState, 'chase', 'charger should return to chase after dash completes');
  assert.ok(charger.nextAttackAt > run.clock.t, 'nextAttackAt should be set for cooldown');
});

test('ranged enemy fires enemyProjectile when player enters fireRange', () => {
  const { run } = makeRun(13);
  const rangedDef = enemiesData.normalEnemies.find((e) => e.id === 'enemy_ranged');
  const layer1 = layersData.layers[0];

  run.clock.t = 0;
  run.player.x = 100;
  run.player.y = 0;
  const ranged = spawnEnemyFromDef(rangedDef, layer1, { x: 0, y: 0, idx: 1 });
  ranged.nextAttackAt = 0; // ready to fire now
  run.enemies.push(ranged);
  const before = run.enemyProjectiles.length;

  stepEnemies(run, 1 / 60, constants, { layerDef: layer1, enemiesData });

  assert.ok(run.enemyProjectiles.length > before, 'should have fired at least one projectile');
  const proj = run.enemyProjectiles[before];
  assert.ok(proj, 'projectile should exist');
  assert.ok(Math.abs(proj.vx) > 0, 'projectile should have velocity component');
  assert.ok(proj.damage > 0, 'projectile should carry damage');
});

test('spawner fires wave/elite timeline events at correct layerT thresholds', () => {
  const { run } = makeRun(14);
  const layer1 = layersData.layers[0];
  run.phase = 'RUN';
  run.clock.layerT = 0;
  run.clock.t = 0;
  run.player.x = 0;
  run.player.y = 0;
  run.spawnerState = null;

  // layer1 timeline: wave1Sec=120, elite1Sec=180, wave2Sec=240, elite2Sec=300
  // Burst counts from layers.json: wave1=8, wave2=10

  let totalSpawned = run.enemies.length;

  // layerT=0: nothing should fire (frenzyHardCap 120, maxNormalTarget 80, no gap spawn yet)
  stepSpawner(run, 0.1, layer1, enemiesData, constants, null);
  assert.equal(run.spawnerState.wave1Fired, false, 'wave1 should not fire before layerT=120');

  // layerT=119: still nothing
  run.clock.layerT = 119;
  run.clock.t = 119;
  stepSpawner(run, 0.1, layer1, enemiesData, constants, null);
  assert.equal(run.spawnerState.wave1Fired, false, 'wave1 should not fire at layerT=119');

  // layerT=120: wave1 fires with wave1BurstCount=8
  run.clock.layerT = 120;
  run.clock.t = 120;
  stepSpawner(run, 0.1, layer1, enemiesData, constants, null);
  assert.equal(run.spawnerState.wave1Fired, true, 'wave1 should fire at layerT=120');

  // layerT=179: elite1 shouldn't fire yet
  run.clock.layerT = 179;
  run.clock.t = 179;
  stepSpawner(run, 0.1, layer1, enemiesData, constants, null);
  assert.equal(run.spawnerState.elite1Fired, false, 'elite1 should not fire at layerT=179');

  // layerT=180: elite1 fires
  run.clock.layerT = 180;
  run.clock.t = 180;
  stepSpawner(run, 0.1, layer1, enemiesData, constants, null);
  assert.equal(run.spawnerState.elite1Fired, true, 'elite1 should fire at layerT=180');

  // layerT=239: wave2 shouldn't fire yet
  run.clock.layerT = 239;
  run.clock.t = 239;
  stepSpawner(run, 0.1, layer1, enemiesData, constants, null);
  assert.equal(run.spawnerState.wave2Fired, false, 'wave2 should not fire at layerT=239');

  // layerT=240: wave2 fires
  run.clock.layerT = 240;
  run.clock.t = 240;
  stepSpawner(run, 0.1, layer1, enemiesData, constants, null);
  assert.equal(run.spawnerState.wave2Fired, true, 'wave2 should fire at layerT=240');

  // layerT=299: elite2 shouldn't fire yet
  run.clock.layerT = 299;
  run.clock.t = 299;
  stepSpawner(run, 0.1, layer1, enemiesData, constants, null);
  assert.equal(run.spawnerState.elite2Fired, false, 'elite2 should not fire at layerT=299');

  // layerT=300: elite2 fires
  run.clock.layerT = 300;
  run.clock.t = 300;
  stepSpawner(run, 0.1, layer1, enemiesData, constants, null);
  assert.equal(run.spawnerState.elite2Fired, true, 'elite2 should fire at layerT=300');
});

function bossRunAt(dx, layerIndex = 1) {
  const { run } = makeRun(77);
  run.layerIndex = layerIndex;
  spawnLayerBoss(run, { enemiesData, layersData, constants });
  run.ownedCards.clear();
  run.enemies = [];
  run.boss.x = run.player.x + dx;
  run.boss.y = run.player.y;
  return run;
}

function stationaryShot(run, x) {
  run.friendlyProjectiles = [{ id: 'p', x, y: run.boss.y, vx: 0, vy: 0, speed: 0, damage: 50, radius: 8, pierce: 1, hitIds: new Set(), traveled: 0, maxRange: 999, expireAt: run.clock.t + 5 }];
  const before = run.boss.hp;
  stepWeapons(run, 1 / 60, computeAttributes(run.player.baseStats, [], constants), constants, createInputState());
  return before - run.boss.hp;
}

test('BOSS radius is about two and a half times the old body on every layer', () => {
  assert.deepEqual(enemiesData.bosses.map((b) => b.radius), [90, 100, 110]);
});

test('a shot touching the edge of the BOSS body hits, and one just outside misses', () => {
  const run = bossRunAt(600);
  const edge = run.boss.x - run.boss.radius - 8;
  assert.ok(stationaryShot(run, edge + 1) > 0, 'inside the edge should hit');
  assert.equal(stationaryShot(run, edge - 1), 0, 'outside the edge should miss');
});

test('an area attack damages the BOSS as soon as its circle touches the body', () => {
  const run = bossRunAt(600);
  const zone = (x) => [{ x, y: run.boss.y, radius: 50, damage: 40, nextTickAt: run.clock.t, tickInterval: 0.5, expireAt: run.clock.t + 1 }];
  const stats = computeAttributes(run.player.baseStats, [], constants);
  run.zones = zone(run.boss.x - run.boss.radius - 49);
  const before = run.boss.hp;
  stepWeapons(run, 1 / 60, stats, constants, createInputState());
  assert.ok(run.boss.hp < before);
});

test('normal enemies keep their old hit distance', () => {
  const run = bossRunAt(600);
  const enemy = { id: 'e', x: run.player.x - 200, y: 0, hp: 500, maxHp: 500, armor: 0, radius: 14 };
  run.enemies = [enemy];
  const shot = (gap) => {
    run.boss.hp = 0;
    run.friendlyProjectiles = [{ id: 'q', x: enemy.x - gap, y: 0, vx: 0, vy: 0, speed: 0, damage: 10, radius: 8, pierce: 1, hitIds: new Set(), traveled: 0, maxRange: 999, expireAt: run.clock.t + 5 }];
    const before = enemy.hp;
    stepWeapons(run, 1 / 60, computeAttributes(run.player.baseStats, [], constants), constants, createInputState());
    return before - enemy.hp;
  };
  assert.ok(shot(25) > 0);
  assert.equal(shot(27), 0);
});

test('a BOSS dash only hurts the player when the landing body reaches them', () => {
  const dashHits = (gap) => {
    const run = bossRunAt(600);
    const reach = run.boss.radius + run.player.hitRadius;
    run.boss.x = run.player.x + constants.bossDashJumpDist + reach + gap;
    run.boss.speed = 0;
    run.boss.moves = [{ id: 'dash', cardId: null, cutIndex: null, nameZh: '冲撞', decayMult: 1, prototype: 'dash', params: { warning: 0.6 } }];
    run.boss.activeCast = null;
    run.boss.nextCastAt = run.clock.t;
    stepBoss(run, 1 / 60, constants);
    run.clock.t = run.boss.activeCast.fireAt;
    run.player.pendingHits = [];
    stepBoss(run, 1 / 60, constants);
    return run.player.pendingHits.length > 0;
  };
  assert.equal(dashHits(-2), true);
  assert.equal(dashHits(2), false);
});

test('no BOSS spawns overlapping the player', () => {
  for (const layerIndex of [1, 2, 3]) {
    for (let seed = 1; seed <= 40; seed++) {
      const { run } = makeRun(seed);
      run.layerIndex = layerIndex;
      spawnLayerBoss(run, { enemiesData, layersData, constants });
      const gap = Math.hypot(run.boss.x - run.player.x, run.boss.y - run.player.y);
      assert.ok(gap > run.boss.radius + run.player.hitRadius);
    }
  }
});
