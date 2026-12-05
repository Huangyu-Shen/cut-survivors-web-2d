import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRunState, advanceToNextLayer, enterBossPhase } from '../src/sim/state.mjs';
import {
  buildRunCardPool,
  installCard,
  upgradeCard,
  uninstallCard,
  countOffensiveCards,
} from '../src/sim/cards.mjs';
import { stepWeapons, triggerChainStrike, applyDamageToTarget } from '../src/sim/weapons.mjs';
import { stepSummons } from '../src/sim/summons.mjs';
import { stepPassives, computePassiveExtraBuffs, handlePassiveHitReactions } from '../src/sim/passives.mjs';
import { addGoldWithDebt, stepEconomy } from '../src/sim/economy.mjs';
import { createInputState } from '../src/sim/input.mjs';
import {
  xpRequiredForLevel,
  grantXp,
  rollLevelUpOffers,
  rerollOffers,
  rollFreeWeaponOffers,
} from '../src/sim/upgrade.mjs';
import { canCutCard, executeCutCard } from '../src/sim/cut.mjs';
import { computeRunExtraBuffs } from '../src/sim/world.mjs';
import { spawnLayerBoss, stepBoss } from '../src/sim/boss.mjs';
import { computeBossKillBounty } from '../src/sim/bounty.mjs';
import { resolvePlayerHits, queuePlayerHit } from '../src/sim/player.mjs';
import { formatHudState } from '../src/render/hud.mjs';
import { computeAttributes } from '../src/sim/attributes.mjs';

const PLAYTEST_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const constants = JSON.parse(fs.readFileSync(path.join(PLAYTEST_ROOT, 'data', 'constants.json'), 'utf8'));
const charactersData = JSON.parse(fs.readFileSync(path.join(PLAYTEST_ROOT, 'data', 'characters.json'), 'utf8'));
const layersData = JSON.parse(fs.readFileSync(path.join(PLAYTEST_ROOT, 'data', 'layers.json'), 'utf8'));
const cardsData = JSON.parse(fs.readFileSync(path.join(PLAYTEST_ROOT, 'data', 'compiled-cards.json'), 'utf8'));
const enemiesData = JSON.parse(fs.readFileSync(path.join(PLAYTEST_ROOT, 'data', 'enemies.json'), 'utf8'));

function makeFreshRun(characterId = 'swordmaster', seed = 42) {
  const run = createRunState({ seed, characterId, constants, charactersData, layersData });
  run.cardPool = buildRunCardPool({
    allCards: cardsData.cards,
    startingWeaponId: charactersData.characters.find((c) => c.id === characterId).startingWeaponId,
    rng: run.rng,
    constants,
  });
  return run;
}

test('installs, levels to maxLevel, ticks combat, and cleanly uninstalls all 131 cards with 0 residuals', () => {
  const cardById = new Map(cardsData.cards.map((c) => [c.id, c]));
  for (const card of cardsData.cards) {
    const run = makeFreshRun('swordmaster', 101);
    run.enemies.push({
      id: 'dummy_e',
      x: 80,
      y: 0,
      hp: 5000,
      maxHp: 5000,
      speed: 0,
      damage: 5,
      armor: 0,
      radius: 14,
      behavior: 'chase',
    });

    installCard(run, card, { cardById, constants });
    assert.equal(run.ownedCards.get(card.id)?.level, 1, `${card.id} should install at level 1`);
    while ((run.ownedCards.get(card.id)?.level || 0) < card.maxLevel) {
      upgradeCard(run, card, { cardById, constants });
    }
    assert.equal(run.ownedCards.get(card.id)?.level, card.maxLevel);

    const ownedList = [...run.ownedCards.values()];
    const stats = computeAttributes(run.player.baseStats, ownedList, constants);
    run.clock.t += 2.5;
    stepWeapons(run, 1 / 60, stats, constants, { lastMoveDir: { x: 1, y: 0 } });
    stepSummons(run, 1 / 60, stats, constants);
    stepPassives(run, 1 / 60, stats, constants, { cardById });
    stepEconomy(run, 1 / 60, stats, constants);

    uninstallCard(run, card.id);
    assert.equal(run.ownedCards.has(card.id), false, `${card.id} must be removed on uninstall`);
    assert.equal(
      run.summons.some((s) => s.cardId === card.id),
      false,
      `${card.id} summons must clear on uninstall`
    );
    assert.equal(
      run.zones.some((z) => z.cardId === card.id),
      false,
      `${card.id} zones must clear on uninstall`
    );
    assert.equal(
      run.friendlyProjectiles.some((p) => p.cardId === card.id),
      false,
      `${card.id} projectiles must clear on uninstall`
    );
  }
});

test('handles cut carryover, BOSS_ACTIVE prohibition, cut_decay floor, and dual economy-summon bounty', () => {
  const cardById = new Map(cardsData.cards.map((c) => [c.id, c]));
  const run = makeFreshRun('swordmaster', 7);
  const poolSample = run.cardPool.slice(0, 3);

  const cutRes1 = executeCutCard(run, poolSample[0], { constants });
  assert.equal(cutRes1.ok, true);
  // Spec Mode 2026-12-05: cutChargesGranted 层1=4, 剪1后剩3
  assert.equal(run.cutsLeft, 3);

  advanceToNextLayer(run, layersData.layers[1], constants);
  // Spec Mode 2026-12-05: 层1剩3 + 层2 grant3 = 6（maxCutChargesStored=9）
  assert.equal(run.cutsLeft, 6);

  const ratCard = cardById.get('s_rat');
  const henCard = cardById.get('s_hen');
  const hornCard = cardById.get('s_cornucopia');
  const turretCard = cardById.get('w_turret');

  assert.equal(executeCutCard(run, ratCard, { constants }).ok, true);
  assert.equal(executeCutCard(run, henCard, { constants }).ok, true);
  const thirdCut = executeCutCard(run, hornCard, { constants });
  assert.equal(thirdCut.ok, true);
  assert.ok(Math.abs(thirdCut.entry.decayMult - Math.pow(0.6, 2)) < 1e-9);
  assert.equal(thirdCut.entry.isEconomyBounty, true);

  // Fill many more summon cuts up to floor 0.15 (Spec Mode 2026-12-05)
  run.cutsLeft = 10;
  for (let i = 0; i < 6; i++) {
    executeCutCard(run, { ...turretCard, id: `fake_summon_${i}` }, { constants });
  }
  const latestDecay = run.cutsHistory[run.cutsHistory.length - 1].decayMult;
  assert.equal(latestDecay, 0.15);

  enterBossPhase(run);
  assert.equal(canCutCard(run).allowed, false);
  const blocked = executeCutCard(run, poolSample[1], { constants });
  assert.equal(blocked.ok, false);
});

test('XP curve, level-up guaranteed owned offer, escalating rerolls, and max 3 rerolls per modal', () => {
  const cardById = new Map(cardsData.cards.map((c) => [c.id, c]));
  assert.equal(xpRequiredForLevel(1, constants), 40);
  assert.equal(xpRequiredForLevel(2, constants), Math.round(40 * 1.15));

  const run = makeFreshRun('swordmaster', 12);
  installCard(run, cardById.get('w_homing'), { cardById, constants });
  run.gold = 200;

  const lvCount = grantXp(run, 120, constants);
  assert.ok(lvCount >= 2);
  assert.equal(run.pendingModalQueue.filter((m) => m === 'levelup').length, lvCount);

  const offers1 = rollLevelUpOffers(run, { constants });
  assert.equal(offers1.length, 3);
  assert.equal(offers1.some((c) => run.ownedCards.has(c.id)), true);

  const r1 = rerollOffers(run, { constants });
  assert.equal(r1.ok, true);
  assert.equal(r1.cost, constants.rerollBaseCost);
  assert.equal(run.gold, 200 - r1.cost);
  assert.equal(r1.offers.some((c) => run.ownedCards.has(c.id)), true);

  const r2 = rerollOffers(run, { constants });
  assert.equal(r2.ok, true);
  assert.equal(r2.cost, constants.rerollBaseCost + constants.rerollCostStep);
  assert.equal(run.gold, 200 - r1.cost - r2.cost);

  const r3 = rerollOffers(run, { constants });
  assert.equal(r3.ok, true);
  assert.equal(r3.cost, constants.rerollBaseCost + constants.rerollCostStep * 2);
  assert.equal(run.gold, 200 - r1.cost - r2.cost - r3.cost);

  const r4 = rerollOffers(run, { constants });
  assert.equal(r4.ok, false);
});

test('Spec Mode 2026-12-05: cutting owned card retains it + grants level+1 elixir buff (no uninstall)', () => {
  const cardById = new Map(cardsData.cards.map((c) => [c.id, c]));
  const run = makeFreshRun('engineer', 55);
  const turret = cardById.get('w_turret');
  installCard(run, turret, { cardById, constants });

  assert.equal(countOffensiveCards(run), 1);
  assert.equal(run.pendingModalQueue.includes('free_weapon'), false);
  assert.equal(run.ownedCards.get('w_turret').level, 1);

  run.pendingModalQueue.push('levelup');
  const res = executeCutCard(run, turret, { constants });
  assert.equal(res.ok, true);
  assert.equal(res.wasOwned, true);
  // 关键：已持有卡**不再卸载**，保留且 level+1
  assert.equal(run.ownedCards.has('w_turret'), true);
  assert.equal(run.ownedCards.get('w_turret').level, 2);
  assert.equal(countOffensiveCards(run), 1); // 卡还在，count 不变
  assert.equal(run.pendingModalQueue.includes('free_weapon'), false); // 不会触发 free_weapon
  // 即时金币 +25
  assert.ok(run.gold >= 25);
});

test('e_loan repays debt first and trigger chain obeys depth <= 2 and 200/frame cap', () => {
  const cardById = new Map(cardsData.cards.map((c) => [c.id, c]));
  const run = makeFreshRun('swordmaster', 88);

  installCard(run, cardById.get('e_loan'), { cardById, constants });
  assert.equal(run.gold, 100);
  assert.equal(run.debt, 120);

  const coinRes = addGoldWithDebt(run, 50);
  assert.equal(run.debt, 70);
  assert.equal(run.gold, 100);
  assert.equal(coinRes.repaid, 50);

  for (let i = 0; i < 15; i++) {
    run.enemies.push({
      id: `crowd_${i}`,
      x: 20 + i * 10,
      y: 0,
      hp: 9999,
      maxHp: 9999,
      radius: 14,
      armor: 0,
    });
  }

  const triggerBudget = { frameTriggers: 0, perEntityLastHit: new Map() };
  let calls = 0;
  for (let i = 0; i < 250; i++) {
    const fired = triggerChainStrike({
      run,
      originX: 0,
      originY: 0,
      damage: 10,
      jumps: 3,
      depth: 0,
      budget: triggerBudget,
      constants,
    });
    calls += fired;
  }
  assert.ok(triggerBudget.frameTriggers <= constants.triggerPerFrameMax);
  assert.ok(calls <= constants.triggerPerFrameMax);

  const blockedDepth = triggerChainStrike({
    run,
    originX: 0,
    originY: 0,
    damage: 10,
    jumps: 3,
    depth: 3,
    budget: { frameTriggers: 0, perEntityLastHit: new Map() },
    constants,
  });
  assert.equal(blockedDepth, 0);
});

test('passive stat keys, periodic passives, hit reactions, economy timers, and shield damage absorption all function at runtime', () => {
  const cardById = new Map(cardsData.cards.map((c) => [c.id, c]));
  const run = makeFreshRun('swordmaster', 88);

  installCard(run, cardById.get('p_might'), { cardById, constants });
  installCard(run, cardById.get('p_haste'), { cardById, constants });
  installCard(run, cardById.get('p_slowaura'), { cardById, constants });
  installCard(run, cardById.get('p_lifesteal'), { cardById, constants });
  installCard(run, cardById.get('p_soulcharge'), { cardById, constants });
  installCard(run, cardById.get('p_dodge'), { cardById, constants });
  installCard(run, cardById.get('p_retaliate'), { cardById, constants });
  installCard(run, cardById.get('p_shieldbreak'), { cardById, constants });
  installCard(run, cardById.get('p_resonance'), { cardById, constants });
  installCard(run, cardById.get('p_spiritshield'), { cardById, constants });
  installCard(run, cardById.get('p_breath'), { cardById, constants });
  installCard(run, cardById.get('p_bloodshield'), { cardById, constants });
  installCard(run, cardById.get('p_leftover'), { cardById, constants });

  run.weaponCastCount = 24;
  const stats = computeAttributes(run.player.baseStats, run.ownedCards.values(), constants, computePassiveExtraBuffs(run));
  assert.ok(stats.mightPct >= 0.12, 'p_might + p_soulcharge should raise mightPct');
  assert.ok(stats.cooldownPct >= 0.08, 'p_haste should raise cooldownPct');
  assert.ok(stats.slowAuraPct > 0 && stats.slowAuraRadius > 0);

  const nearby = { id: 'en_near', x: 50, y: 0, hp: 40, maxHp: 40, shield: 15, armor: 0, slowUntil: -1, slowFactor: 0 };
  run.enemies.push(nearby);
  run.summons.push({ id: 'sum1', x: 10, y: 0, hp: 50, maxHp: 100, expireAt: 999, nextAttackAt: 999 });
  run.player.hp = 60;

  // Trigger p_dodge at t=16 (duration 4 -> active until 20), then advance across 35s for p_resonance
  for (let i = 1; i <= 17; i++) {
    run.clock.t += 1.0;
    stepPassives(run, 1.0, stats, constants, { inputState: createInputState() });
  }
  assert.ok(run.evadeBurstUntil > run.clock.t, 'p_dodge should activate evade burst');
  for (let i = 18; i <= 40; i++) {
    run.clock.t += 1.0;
    stepPassives(run, 1.0, stats, constants, { inputState: createInputState() });
  }
  assert.ok(nearby.slowUntil > run.clock.t, 'p_slowaura should slow nearby enemy');
  assert.ok(run.summons[0].hp > 50, 'p_leftover should heal active summons');
  assert.ok(run.player.shield > 0, 'p_spiritshield/p_bloodshield should add shield');

  const shieldBefore = nearby.shield;
  applyDamageToTarget(run, nearby, 10, false, stats);
  assert.equal(nearby.shield, shieldBefore - 10, 'target.shield should absorb incoming damage');
  assert.equal(nearby.hp, 40, 'target.hp unchanged while shield absorbs hit');

  run.player.hp = 50;
  applyDamageToTarget(run, nearby, 50, false, stats);
  assert.equal(nearby.hp, 0);
  assert.ok(run.player.hp > 50, 'healOnKill should heal on enemy death');

  const hitEnemy = { id: 'en_ret', x: 40, y: 0, hp: 100, maxHp: 100, armor: 0 };
  run.enemies.push(hitEnemy);
  handlePassiveHitReactions(run, { tookDamage: true, shieldBroken: true }, stats);
  assert.ok(hitEnemy.hp < 100, 'p_retaliate and p_shieldbreak should damage nearby enemies on hit/shield break');

  // Economy cards: e_idle, e_roam, e_banker, e_dice, e_debtblade, e_banknote
  const econRun = makeFreshRun('swordmaster', 99);
  for (const id of ['e_idle', 'e_roam', 'e_banker', 'e_dice', 'e_debtblade', 'e_banknote', 'e_gamble']) {
    installCard(econRun, cardById.get(id), { cardById, constants });
  }
  econRun.debt = 50;
  econRun.gold = 40;
  const econEnemy = { id: 'en_ec', x: 60, y: 0, hp: 200, maxHp: 200, armor: 0 };
  econRun.enemies.push(econEnemy);
  const econStats = computeAttributes(econRun.player.baseStats, econRun.ownedCards.values(), constants);

  econRun.player.vx = 0;
  econRun.player.vy = 0;
  for (let i = 0; i < 10; i++) {
    econRun.clock.t += 1.0;
    stepEconomy(econRun, 1.0, econStats);
  }
  assert.ok(econRun.debt < 50, 'e_idle + e_dice + e_banker should repay debt');
  assert.ok(econEnemy.hp < 200, 'e_debtblade and e_banknote should strike enemies');

  econRun.player.vx = 120;
  const goldBeforeRoam = econRun.gold;
  for (let i = 0; i < 6; i++) {
    econRun.clock.t += 1.0;
    stepEconomy(econRun, 1.0, econStats);
  }
  assert.ok(econRun.gold >= goldBeforeRoam, 'e_roam should tick while moving');
});

const SHOT_PARAMS = { damage_mult: 1.0, count: 1, warning: 0.6, speed: 220 };

function fakeCard(id, nameZh, tag = id) {
  return { id, nameZh, type: 'passive', tags: [tag], bossSpec: { prototype: 'projectile', params: { ...SHOT_PARAMS } } };
}

function fireOnlyMove(run, move) {
  run.boss.moves = [move];
  run.boss.activeCast = null;
  run.boss.nextCastAt = run.clock.t;
  run.enemyProjectiles = [];
  stepBoss(run, 1 / 60, constants);
  run.clock.t = run.boss.activeCast.fireAt;
  stepBoss(run, 1 / 60, constants);
  return run.enemyProjectiles[0];
}

test('cut bonuses add to temporary passive bonuses instead of replacing them', () => {
  const run = makeFreshRun();
  run.bankerBuffUntil = 99;
  run.bankerBuffPct = 0.5;
  run.evadeBurstUntil = 99;
  run.evadeBurstPct = 0.3;

  executeCutCard(run, fakeCard('x_plain', '木桩'), { constants });
  const buffs = computeRunExtraBuffs(run);

  assert.ok(Math.abs(buffs.mightPct - 0.55) < 1e-9, `might ${buffs.mightPct}`);
  assert.ok(Math.abs(buffs.evasionPct - 0.3) < 1e-9, `evasion ${buffs.evasionPct}`);
});

test('BOSS cut moves deal 80 percent of an identical signature move', () => {
  const run = makeFreshRun();
  executeCutCard(run, fakeCard('x_shot', '木桩'), { constants });
  spawnLayerBoss(run, { enemiesData, layersData, constants });
  const cutMove = run.boss.moves.find((m) => m.cardId === 'x_shot');
  const signature = { ...cutMove, id: 'sig', cardId: null, cutIndex: null };

  const cutShot = fireOnlyMove(run, cutMove);
  const sigShot = fireOnlyMove(run, signature);

  assert.equal(sigShot.damage, Math.round(run.boss.baseDamage));
  assert.equal(cutShot.damage, Math.round(run.boss.baseDamage * 0.8));
});

test('six cuts keep full history with unique numbers while the BOSS carries the newest four', () => {
  const run = makeFreshRun();
  run.cutsLeft = 10;
  for (let i = 1; i <= 6; i++) executeCutCard(run, fakeCard(`x_${i}`, `卡${i}`, 'same'), { constants });

  assert.deepEqual(run.cutsHistory.map((c) => c.cutIndex), [1, 2, 3, 4, 5, 6]);
  assert.ok(Math.abs(run.cutsHistory[5].decayMult - Math.max(0.15, 0.6 ** 5)) < 1e-9);
  assert.equal(computeBossKillBounty(run, { summonSec: 0, constants }).cutBounty, 6 * constants.cutBountyPerCard);

  spawnLayerBoss(run, { enemiesData, layersData, constants });
  assert.deepEqual(run.boss.moves.filter((m) => m.cardId).map((m) => m.cutIndex), [3, 4, 5, 6]);
  assert.deepEqual(formatHudState(run).boss.cuts.map((c) => c.cutIndex), [3, 4, 5, 6]);
});

test('cut gold repays debt before reaching the wallet', () => {
  const run = makeFreshRun();
  run.gold = 0;
  run.debt = 10;
  executeCutCard(run, fakeCard('x_debt', '木桩'), { constants });
  assert.equal(run.debt, 0);
  assert.equal(run.gold, 15);
});

test('cut shield reward grants 15 shield immediately and absorbs the next hit', () => {
  const run = makeFreshRun();
  assert.equal(run.player.shield, 0);
  executeCutCard(run, fakeCard('x_guard', '铁盾'), { constants });
  assert.equal(run.player.shield, 15);
  assert.equal(computeRunExtraBuffs(run).shieldFlat, 15);

  const hpBefore = run.player.hp;
  queuePlayerHit(run.player, { rawDamage: 10, killer: 't', damageSource: 'contact' });
  resolvePlayerHits(run.player, run.clock.t + 5, { armor: 0, evasionPct: 0 }, run.rng, constants);
  assert.equal(run.player.hp, hpBefore);
  assert.ok(run.player.shield < 15);
});
