import { describe, expect, it } from 'vitest';
import { BULLETS, CHARACTERS, COMBAT_TUNING, ENEMIES, LAYERS, LOOT, PICKUP_TUNING, XP_CURVE } from '../../../src/content';
import { applyOffer, createRun, grantKillRewards, queueHeroHit, refreshRunStats, stepEnemies, stepPickups, stepRun, tickPassiveInvuln, tryHurtHero, type Run } from '../../../src/game';
import { buildCardStates, cardBonuses, shotDamage, stepRunCards, type CardWorld } from '../../../src/game/cards';
import { fillField, launch, stepBullets } from '../../../src/game/combat/bullets';
import { hurtEnemy } from '../../../src/game/combat/routing';
import { legacyCards } from '../../fixtures/legacy-cards';

const CARDS = legacyCards();
const def = ENEMIES[0]!;

function arena(held: string[], enemies: [number, number][] = []): Run {
  const run = createRun({ character: CHARACTERS[0]!, layers: LAYERS, seed: 1, xpCurve: XP_CURVE, cards: CARDS, enemies: ENEMIES, bullets: BULLETS, loot: LOOT, pickupTuning: PICKUP_TUNING });
  run.cardStates = buildCardStates(held, CARDS);
  refreshRunStats(run);
  for (const [x, y] of enemies) run.enemies.enemies.push({ kind: def.id, ai: def.ai, x, y, hp: 1000, radius: 12, speed: 100, damage: 0, armor: 0, flash: 0, windup: 0, chargeTimer: 0 });
  return run;
}

/** A run with cards but no enemies, so passive timers can be stepped in isolation. */
function bare(held: string[]): Run {
  const run = createRun({ character: CHARACTERS[0]!, layers: LAYERS, seed: 1, xpCurve: XP_CURVE, cards: CARDS });
  run.cardStates = buildCardStates(held, CARDS);
  refreshRunStats(run);
  return run;
}

/** Replaces the run's RNG so dodge rolls are deterministic. */
function forceRng(run: Run, value: number): void {
  (run as unknown as { rng: () => number }).rng = () => value;
}

function world(run: Run): CardWorld {
  return {
    hero: { x: 0, y: 0, faceX: 1, faceY: 0 },
    nearest: (from, range, _pref, sector) => {
      let best: { x: number; y: number } | null = null, bestD = range * range;
      for (const e of run.enemies.enemies) {
        const dx = e.x - from.x, dy = e.y - from.y;
        if (sector && dx * sector.dirX + dy * sector.dirY <= 0) continue;
        const d = dx ** 2 + dy ** 2;
        if (d < bestD) { bestD = d; best = e; }
      }
      return best;
    },
    shoot: () => {}, zone: () => {}, summon: () => {}, summonRoom: () => 0, hasTakenDamage: () => false,
    grantGold: () => {}, lastKills: () => 0, heroSpeed: () => 0, rng: () => 0,
  };
}

/** Steps the cards for `seconds` and returns the shots they fired in total. */
function play(run: Run, seconds: number) {
  const out: Run['pendingShots'] = [];
  for (let i = 0; i < seconds * 60; i++) { stepRunCards(run, run.cardStates, world(run), 1 / 60, run.pendingShots); out.push(...run.pendingShots); }
  return out;
}

describe('passive cards change the other cards', () => {
  it('sums the damage, cooldown, count, radius, speed and crit of the held passives', () => {
    const run = arena(['p_might', 'p_haste', 'p_amount', 'p_area', 'p_projspeed', 'p_crit']);
    const b = cardBonuses(run.cardStates);
    expect(b.damage).toBeCloseTo(0.06); expect(b.cooldown).toBeCloseTo(0.08); expect(b.count).toBe(1);
    expect(b.radius).toBeCloseTo(0.1); expect(b.projSpeed).toBeCloseTo(0.1); expect(b.critChance).toBeCloseTo(0.05);
  });

  it('raises the damage and the speed of a blade, and adds to the count', () => {
    const plain = play(arena(['w_homing'], [[200, 0]]), 0.1).filter(s => s.speed > 0);
    const boosted = play(arena(['w_homing', 'p_might', 'p_projspeed', 'p_amount'], [[200, 0]]), 0.1).filter(s => s.speed > 0);
    expect(boosted.length).toBe(plain.length + 1);
    expect(boosted[0]!.damage).toBeCloseTo(plain[0]!.damage * 1.06);
    expect(boosted[0]!.speed).toBeCloseTo(plain[0]!.speed * 1.1);
  });

  it('fires more often with a shorter cooldown', () => {
    const plain = play(arena(['w_homing'], [[200, 0]]), 10).length;
    const fast = play(arena(['w_homing', 'p_haste'], [[200, 0]]), 10).length;
    expect(fast).toBeGreaterThan(plain);
  });

  it('crits sometimes and never when the chance is zero', () => {
    const run = arena(['w_volley', 'p_crit'], [[200, 0]]);
    const damages = play(run, 60).map(s => s.damage);
    expect(Math.max(...damages)).toBeGreaterThan(Math.min(...damages));
    const none = play(arena(['w_volley'], [[200, 0]]), 60).map(s => s.damage);
    expect(Math.max(...none)).toBe(Math.min(...none));
  });
});

describe('orbit cards', () => {
  it('lands one hit per blade on the ring around the hero', () => {
    const shots = play(arena(['w_tornado']), 0.1);
    expect(shots).toHaveLength(3);
    for (const s of shots) expect(Math.hypot(s.x, s.y)).toBeCloseTo(110);
  });

  it('closes in, then bursts out for more damage', () => {
    const shots = play(arena(['w_orbitburst']), 3);
    const inner = Math.min(...shots.map(s => Math.hypot(s.x, s.y))), outer = Math.max(...shots.map(s => Math.hypot(s.x, s.y)));
    expect(inner).toBeLessThan(outer * 0.5);
    const base = Math.min(...shots.map(s => s.damage));
    expect(Math.max(...shots.map(s => s.damage))).toBeCloseTo(base * 2);
  });
});

describe('area card extras', () => {
  const hit = (run: Run, shotIndex = 0, seconds = 0.1) => {
    const shots = play(run, seconds);
    fillField(run.field, run.enemies, 0, 0);
    launch(run, run.field, [shots[shotIndex]!]);
    return shots[shotIndex]!;
  };

  it('strikes the nearest enemy where it stands, not the hero', () => {
    const run = arena(['w_strike'], [[300, 0], [400, 0]]);
    const s = hit(run);
    expect([s.x, s.y]).toEqual([300, 0]);
    expect(run.enemies.enemies[0]!.hp).toBeLessThan(1000);
    expect(run.enemies.enemies[1]!.hp).toBe(1000);
  });

  it('does not strike when nothing is in range', () => {
    expect(play(arena(['w_strike'], [[3000, 0]]), 1)).toHaveLength(0);
  });

  it('slows the enemies it hits, and they recover', () => {
    const run = arena(['w_blizzard'], [[100, 0]]);
    hit(run);
    const e = run.enemies.enemies[0]!;
    stepEnemies(run, 1);
    expect(100 - e.x).toBeCloseTo(100 * 0.65 - 0, 0); // moved only 65% of its speed
    stepEnemies(run, 5);
    const x = e.x; stepEnemies(run, 0.1);
    expect(Math.abs(x - e.x)).toBeLessThanOrEqual(10.01);
  });

  it('pulls enemies in but never past the hero', () => {
    const run = arena(['w_singularity'], [[200, 0], [50, 0]]);
    hit(run);
    expect(run.enemies.enemies[0]!.x).toBeCloseTo(80);
    expect(run.enemies.enemies[1]!.x).toBeGreaterThanOrEqual(0);
  });

  it('gives the hero shield up to a cap and knocks the crowd back', () => {
    const run = arena(['w_pillar'], [[60, 0]]);
    for (let i = 0; i < 5; i++) { run.cardStates[0]!.wait = 0; hit(run); }
    expect(run.player.shield).toBe(40);
    expect(run.enemies.enemies[0]!.x).toBeGreaterThan(60);
  });
});

describe('stat passives reach the hero', () => {
  const card = (id: string) => CARDS.find(c => c.id === id)!;
  const baseHp = () => CHARACTERS[0]!.maxHp;
  const baseSpeed = () => CHARACTERS[0]!.speed;

  it('p_vitality raises max hp and adds the same share to current hp once', () => {
    const row = card('p_vitality').levels[0]!;
    const expected = baseHp() * (1 + row.maxHpBonus!);
    const run = arena(['p_vitality']);
    expect(run.player.maxHp).toBeCloseTo(expected);
    expect(run.player.hp).toBeCloseTo(expected);
    refreshRunStats(run);
    expect(run.player.hp).toBeCloseTo(expected);
  });

  it('p_armor raises armour', () => {
    expect(arena(['p_armor']).player.armor).toBe(3);
  });

  it('p_speed raises speed by the stance share', () => {
    const row = card('p_speed').levels[0]!;
    expect(arena(['p_speed']).player.speed).toBeCloseTo(baseSpeed() * (1 + row.speedBonus!));
  });

  it('p_shield grants the shield once and never refills it', () => {
    const run = arena(['p_shield']);
    expect(run.player.shield).toBe(30);
    tryHurtHero(run, 10);
    expect(run.player.shield).toBe(20);
    refreshRunStats(run);
    expect(run.player.shield).toBe(20);
  });

  it('p_evasion dodges the hit that rolls under the card share', () => {
    const dodged = arena(['p_evasion']);
    forceRng(dodged, 0);
    expect(tryHurtHero(dodged, 10).dodged).toBe(true);
    expect(dodged.player.hp).toBe(baseHp());

    const hit = arena(['p_evasion']);
    forceRng(hit, 0.99);
    expect(tryHurtHero(hit, 10).dodged).toBe(false);
    expect(hit.player.hp).toBe(baseHp() - 10);
  });

  it('p_regen heals the card share of max hp each second and stops at the cap', () => {
    const row = card('p_regen').levels[0]!;
    const run = bare(['p_regen']);
    run.player.hp = 100;
    for (let i = 0; i < 60; i++) stepRun(run, { x: 0, y: 0 }, 1 / 60);
    expect(run.player.hp).toBeCloseTo(100 + baseHp() * row.regenPerSec!);

    const plain = bare([]);
    plain.player.hp = 100;
    for (let i = 0; i < 60; i++) stepRun(plain, { x: 0, y: 0 }, 1 / 60);
    expect(plain.player.hp).toBe(100);

    const capped = bare(['p_regen']);
    capped.player.hp = capped.player.maxHp;
    for (let i = 0; i < 60; i++) stepRun(capped, { x: 0, y: 0 }, 1 / 60);
    expect(capped.player.hp).toBe(capped.player.maxHp);
  });
});

describe('survival passives', () => {
  it('p_revive restores the row HP once at level 1, then the run ends', () => {
    const run = bare(['p_revive']);
    run.player.hp = 0;
    stepRun(run, { x: 0, y: 0 }, 1 / 60);
    expect(run.player.hp).toBe(CHARACTERS[0]!.maxHp);
    expect(run.result).toBeNull();

    run.player.hp = 0;
    stepRun(run, { x: 0, y: 0 }, 1 / 60);
    expect(run.result).toBe('defeat');
  });

  it('p_revive level 5 gives two revives at full HP', () => {
    const run = bare(['p_revive']);
    run.cardStates[0]!.level = 4;
    refreshRunStats(run);
    for (let i = 0; i < 2; i++) {
      run.player.hp = 0;
      stepRun(run, { x: 0, y: 0 }, 1 / 60);
      expect(run.player.hp).toBe(CHARACTERS[0]!.maxHp);
    }
    run.player.hp = 0;
    stepRun(run, { x: 0, y: 0 }, 1 / 60);
    expect(run.result).toBe('defeat');
  });

  it('p_invuln opens a window every period, from the card row', () => {
    const run = bare(['p_invuln']);
    tickPassiveInvuln(run, 20);
    expect(run.player.safeFor).toBeCloseTo(1.5);

    run.cardStates[0]!.level = 4;
    refreshRunStats(run);
    run.player.safeFor = 0;
    tickPassiveInvuln(run, 15);
    expect(run.player.safeFor).toBeCloseTo(3.5);
  });

  it('p_lifesteal heals the share of the damage a blade deals', () => {
    const run = arena(['w_homing', 'p_lifesteal'], [[300, 0]]);
    run.player.hp = 100;
    const shots = play(run, 0.1).filter(s => s.speed > 0);
    expect(shots.length).toBeGreaterThan(0);
    fillField(run.field, run.enemies, 0, 0);
    launch(run, run.field, shots.slice(0, 1));
    for (let i = 0; i < 120; i++) stepBullets(run, run.field, BULLETS, 1 / 60);
    expect(run.player.hp).toBeCloseTo(100 + shots[0]!.damage * 0.03);
  });

  it('p_focus ignores the card share of enemy armour, up to the cap', () => {
    const run = arena(['p_focus']);
    expect(run.bonuses.armorPen).toBeCloseTo(0.15);
    const dummy = () => ({ hp: 1000, armor: 10, flash: 0, reduction: 0 });
    expect(hurtEnemy(dummy(), 20)).toBeCloseTo(10);
    expect(hurtEnemy(dummy(), 20, run.bonuses.armorPen, BULLETS.armorPenCap)).toBeCloseTo(20 - 10 * 0.85);
    expect(hurtEnemy(dummy(), 20, 0.9, BULLETS.armorPenCap)).toBeCloseTo(20 - 10 * 0.4);
  });
});

describe('synergy passives', () => {
  it('p_resonance adds its share per duplicate of the same school, capped at maxStacks', () => {
    const plain = play(arena(['w_homing', 'p_resonance'], [[300, 0]]), 0.1).filter(s => s.source === 0);
    const duo = play(arena(['w_homing', 'w_chain', 'p_resonance'], [[300, 0]]), 0.1).filter(s => s.source === 0);
    const base = CARDS.find(c => c.id === 'w_homing')!.levels[0]!.damage!;
    const share = CARDS.find(c => c.id === 'p_resonance')!.levels[0]!.resonanceBonus!;
    expect(plain[0]!.damage).toBeCloseTo(base);
    expect(duo[0]!.damage).toBeCloseTo(base * (1 + share));

    const crowd = play(arena(['w_homing', 'w_chain', 'w_fireball', 'w_piercethrow', 'p_resonance'], [[300, 0]]), 0.1)
      .filter(s => s.source === 0);
    expect(crowd[0]!.damage).toBeCloseTo(base * (1 + share * 3));
  });

  it('p_magnet lengthens every card range by the row share', () => {
    const plain = play(arena(['w_homing'], [[300, 0]]), 0.1).filter(s => s.speed > 0);
    const boosted = play(arena(['w_homing', 'p_magnet'], [[300, 0]]), 0.1).filter(s => s.speed > 0);
    expect(boosted[0]!.range).toBeCloseTo(plain[0]!.range * 1.1);
  });

  it('p_slowaura slows enemies inside its radius and releases them outside', () => {
    const inside = arena(['p_slowaura'], [[100, 0]]);
    const near = inside.enemies.enemies[0]!;
    stepEnemies(inside, 1);
    expect(100 - near.x).toBeCloseTo(85);

    const outside = arena(['p_slowaura'], [[300, 0]]);
    const far = outside.enemies.enemies[0]!;
    stepEnemies(outside, 1);
    expect(300 - far.x).toBeCloseTo(100);
  });

  it('p_curse raises summon damage through the shared damage helper', () => {
    const run = arena(['p_curse']);
    expect(shotDamage(10, 'summon', run.bonuses, 0, false, 1.5)).toBeCloseTo(11.5);
    expect(shotDamage(10, 'projectile', run.bonuses, 0, false, 1.5)).toBeCloseTo(10);
  });
});

describe('economy and progress passives', () => {
  it('p_growth raises kill XP by the row share', () => {
    const plain = arena([]);
    plain.enemies.killsThisStep.push({ kind: def.id, x: 0, y: 0 });
    grantKillRewards(plain);
    stepPickups(plain, 1 / 60);
    const grown = arena(['p_growth']);
    grown.enemies.killsThisStep.push({ kind: def.id, x: 0, y: 0 });
    grantKillRewards(grown);
    stepPickups(grown, 1 / 60);
    expect(plain.xp).toBeGreaterThan(0);
    expect(grown.xp).toBeCloseTo(plain.xp * 1.1);
  });

  it('p_greed raises the gold of a guaranteed drop by the row share', () => {
    const rich = ENEMIES.find(e => e.goldAlways)!;
    const plain = arena([]);
    plain.goldBudget = LOOT.goldGuaranteed;
    plain.enemies.killsThisStep.push({ kind: rich.id, x: 0, y: 0 });
    grantKillRewards(plain);
    stepPickups(plain, 1 / 60);
    const greedy = arena(['p_greed']);
    greedy.goldBudget = LOOT.goldGuaranteed;
    greedy.enemies.killsThisStep.push({ kind: rich.id, x: 0, y: 0 });
    grantKillRewards(greedy);
    stepPickups(greedy, 1 / 60);
    expect(plain.gold).toBe(LOOT.goldGuaranteed);
    expect(greedy.gold).toBe(Math.floor(LOOT.goldGuaranteed * 1.15)); // the half carries over
  });

  it('p_leftover turns every 25 kills into one summon credit', () => {
    const ready = arena(['p_leftover']);
    for (let i = 0; i < 25; i++) ready.enemies.killsThisStep.push({ kind: def.id, x: 0, y: 0 });
    grantKillRewards(ready);
    expect(ready.summonCredits).toBe(1);
    expect(ready.leftoverKills).toBe(0);

    const almost = arena(['p_leftover']);
    for (let i = 0; i < 24; i++) almost.enemies.killsThisStep.push({ kind: def.id, x: 0, y: 0 });
    grantKillRewards(almost);
    expect(almost.summonCredits).toBe(0);
    expect(almost.leftoverKills).toBe(24);
  });

  it('p_comprehension gives the picked card a free level when the roll succeeds', () => {
    const pick = CARDS.find(c => c.id === 'w_strike')!;
    const pickedLevel = (run: Run) => run.cardStates.find(s => s.card.id === 'w_strike')!.level;

    const lucky = arena(['p_comprehension']);
    forceRng(lucky, 0);
    applyOffer(lucky, { kind: 'card', card: pick }, CARDS);
    expect(pickedLevel(lucky)).toBe(1);

    const unlucky = arena(['p_comprehension']);
    forceRng(unlucky, 0.99);
    applyOffer(unlucky, { kind: 'card', card: pick }, CARDS);
    expect(pickedLevel(unlucky)).toBe(0);

    const plain = arena([]);
    forceRng(plain, 0);
    applyOffer(plain, { kind: 'card', card: pick }, CARDS);
    expect(pickedLevel(plain)).toBe(0);
  });
});

describe('melee and projectile card extras (U3)', () => {
  const hit = (run: Run, seconds = 0.1) => {
    const shots = play(run, seconds);
    fillField(run.field, run.enemies, 0, 0);
    launch(run, run.field, shots);
    return shots;
  };

  it('w_sweep aims at the nearest enemy in radius, so a pursuer behind still gets cut', () => {
    // 旧语义“弧斩不打背后”按 KTD4 新语义改写：有弧的斩击瞄向半径内最近的敌人。
    const run = arena(['w_sweep'], [[-100, 0]]);
    hit(run);
    expect(run.enemies.enemies[0]!.hp).toBeLessThan(1000);
  });

  it('w_frenzy lands three cuts inside one cooldown, four at level 5', () => {
    expect(play(arena(['w_frenzy']), 0.55)).toHaveLength(3);
    const run5 = arena(['w_frenzy']);
    run5.cardStates[0]!.level = 4;
    expect(play(run5, 0.45)).toHaveLength(4);
  });

  it('w_frenzy spreads its cuts evenly across the cooldown', () => {
    const run = arena(['w_frenzy']);
    const at: number[] = [];
    for (let i = 0; i < 33; i++) {
      stepRunCards(run, run.cardStates, world(run), 1 / 60, run.pendingShots);
      if (run.pendingShots.length > 0) at.push(i / 60);
    }
    expect(at).toHaveLength(3);
    expect(at[1]! - at[0]!).toBeCloseTo(0.55 / 3, 1);
    expect(at[2]! - at[1]!).toBeCloseTo(0.55 / 3, 1);
  });

  it('w_fist knocks the enemy it hits away from the hero', () => {
    const run = arena(['w_fist'], [[60, 0]]);
    hit(run);
    expect(run.enemies.enemies[0]!.x).toBeCloseTo(120);
  });

  it('w_verdict bursts a bonus cut on the third stack', () => {
    const run = arena(['w_verdict'], [[50, 0]]);
    const shots = play(run, 3.7);
    expect(shots).toHaveLength(3);
    fillField(run.field, run.enemies, 0, 0);
    launch(run, run.field, shots);
    const row = CARDS.find(c => c.id === 'w_verdict')!.levels[0]!;
    expect(run.enemies.enemies[0]!.hp).toBeCloseTo(1000 - row.damage! * 3 - row.stackDamage!);
  });

  it('w_lightbeam reaches enemies off the centre line', () => {
    const run = arena(['w_lightbeam'], [[300, 22]]);
    const shots = play(run, 0.1);
    expect(shots[0]!.width).toBe(24);
    fillField(run.field, run.enemies, 0, 0);
    launch(run, run.field, shots);
    for (let i = 0; i < 60; i++) stepBullets(run, run.field, BULLETS, 1 / 60);
    expect(run.enemies.enemies[0]!.hp).toBeLessThan(1000);
  });

  it('w_piercethrow ignores part of the armour', () => {
    const run = arena(['w_piercethrow'], [[300, 0]]);
    run.enemies.enemies[0]!.armor = 10;
    const shots = play(run, 0.1);
    expect(shots[0]!.armorPen).toBeCloseTo(0.2);
    fillField(run.field, run.enemies, 0, 0);
    launch(run, run.field, shots);
    for (let i = 0; i < 60; i++) stepBullets(run, run.field, BULLETS, 1 / 60);
    const row = CARDS.find(c => c.id === 'w_piercethrow')!.levels[0]!;
    expect(run.enemies.enemies[0]!.hp).toBeCloseTo(1000 - (row.damage! - 10 * (1 - row.armorPen!)));
  });

  it('e_banknote drops no more gold per cast than its cap', () => {
    const run = arena(['e_banknote'], [[50, 0], [0, 60]]);
    hit(run);
    const gold = run.pickups.filter(p => p.kind === 'gold');
    expect(run.enemies.enemies.every(e => e.hp < 1000)).toBe(true);
    expect(gold.reduce((sum, g) => sum + g.value, 0)).toBe(4); // 2 per hit, under the cap of 6
  });

  it('e_banknote keeps its cooldown until an enemy is in reach', () => {
    const run = arena(['e_banknote']);
    expect(play(run, 0.1)).toHaveLength(0);
    expect(run.cardStates[0]!.wait).toBe(0);
  });

  it('Covers AE1. e_debtblade spends gold only when the swing lands', () => {
    const whiff = arena(['e_debtblade']);
    whiff.gold = 1000;
    whiff.cardStates[0]!.level = 4;
    const miss = play(whiff, 0.1);
    fillField(whiff.field, whiff.enemies, 0, 0);
    launch(whiff, whiff.field, miss);
    expect(whiff.gold).toBe(1000);

    const run = arena(['e_debtblade'], [[50, 0], [0, 60]]);
    run.gold = 1000;
    run.cardStates[0]!.level = 4;
    hit(run);
    expect(run.enemies.enemies.map(e => e.hp)).toEqual([939, 939]);
    expect(run.gold).toBe(830);
    expect(run.damageRecord.effective[0]).toBeCloseTo(122);

    // The next swing still lands with a smaller purse: base 26 + 830 × 0.035.
    for (const e of run.enemies.enemies) e.hp = 1000;
    run.cardStates[0]!.wait = 0;
    hit(run);
    for (const e of run.enemies.enemies) expect(e.hp).toBe(945); // 26 base + round(830 × 0.035)
    expect(run.gold).toBe(660);
  });
});

describe('blades still fly after the passives', () => {
  it('stays a blade: nothing in the air at the start, hits later', () => {
    const run = arena(['w_homing', 'p_projspeed'], [[300, 0]]);
    const shots = play(run, 1).filter(s => s.speed > 0);
    fillField(run.field, run.enemies, 0, 0);
    launch(run, run.field, shots.slice(0, 1));
    for (let i = 0; i < 120; i++) stepBullets(run, run.field, BULLETS, 1 / 60);
    expect(run.enemies.enemies[0]!.hp).toBeLessThan(1000);
  });
});

describe('stance traits wire into the real run (U6)', () => {
  /** A run with no auto-spawn (enemies: []) and two hand-placed targets: a near normal and a far elite. */
  function traitRun(characterIndex: number): Run {
    const run = createRun({
      character: CHARACTERS[characterIndex]!, layers: LAYERS, seed: 1, xpCurve: XP_CURVE,
      cards: CARDS, enemies: [], bullets: BULLETS, loot: LOOT, combat: COMBAT_TUNING, pickupTuning: PICKUP_TUNING,
    });
    run.enemies.enemies.push({ kind: def.id, ai: def.ai, x: 50, y: 0, hp: 1000, radius: 12, speed: 0, damage: 0, armor: 0, flash: 0, windup: 0, chargeTimer: 0 });
    run.enemies.enemies.push({ kind: def.id, ai: def.ai, x: 0, y: 200, hp: 1000, radius: 12, speed: 0, damage: 0, armor: 0, flash: 0, windup: 0, chargeTimer: 0, elite: 'hunter' });
    return run;
  }
  const startingShot = (run: Run) => {
    const slot = run.cardStates.find(s => s.card.id === run.startingWeapon)!.source;
    return run.pendingShots.find(s => s.source === slot)!;
  };

  it('追锋 (sword-precision) aims w_homing at the far elite, not the near normal', () => {
    const run = traitRun(0);
    stepRun(run, { x: 0, y: 0 }, 1 / 60);
    const shot = startingShot(run);
    expect(shot.dy).toBeGreaterThan(0.9);
    expect(Math.abs(shot.dx)).toBeLessThan(0.1);
  });

  it('连射 (sword-barrage) aims w_volley at the nearest enemy instead', () => {
    const run = traitRun(1);
    stepRun(run, { x: 0, y: 0 }, 1 / 60);
    const shot = startingShot(run);
    expect(shot.dx).toBeGreaterThan(0.9);
    expect(Math.abs(shot.dy)).toBeLessThan(0.1);
  });

  it('tookDamageThisStep is set on the hit step, observed by cards next step, then cleared once', () => {
    const run = createRun({
      character: CHARACTERS[1]!, layers: LAYERS, seed: 1, cards: CARDS,
      enemies: [], bullets: BULLETS, combat: COMBAT_TUNING,
    });
    run.player.shield = 0;
    queueHeroHit(run, 10, 'test');
    stepRun(run, { x: 0, y: 0 }, 1 / 60); // step N: resolve in P4 sets the flag
    expect(run.tookDamageThisStep).toBe(true);
    // Arm the starting card's streak so we can see the reset the next step.
    run.cardStates[0]!.streak = 3;
    run.cardStates[0]!.extraNext = true;
    stepRun(run, { x: 0, y: 0 }, 1 / 60); // step N+1: cards observe the hit, then it is cleared
    expect(run.tookDamageThisStep).toBe(false);
    expect(run.cardStates[0]!.streak).toBe(0);
    expect(run.cardStates[0]!.extraNext).toBe(false);
    stepRun(run, { x: 0, y: 0 }, 1 / 60); // step N+2: no repeat reset signal
    expect(run.tookDamageThisStep).toBe(false);
  });
});

describe('KTD4: 瞄准由数据字段决定（R14/R15）', () => {
  /** Hero keeps walking right; one pursuer stays behind him on the left.
   *  `enemies: [def]` keeps stepRun's enemy movement and bullet collision alive
   *  (both gates on a non-empty enemyDefs roster). */
  function pursuitRun(cardId: string): Run {
    const run = createRun({
      character: CHARACTERS[0]!, layers: LAYERS, seed: 1, xpCurve: XP_CURVE,
      cards: CARDS, enemies: [def], bullets: BULLETS, combat: COMBAT_TUNING, loot: LOOT, pickupTuning: PICKUP_TUNING,
    });
    run.cardStates = buildCardStates([cardId], CARDS);
    refreshRunStats(run);
    run.enemies.enemies.push({
      kind: def.id, ai: def.ai, x: -120, y: 0, hp: 1000, radius: 12,
      speed: CHARACTERS[0]!.speed, damage: 0, armor: 0, flash: 0, windup: 0, chargeTimer: 0,
    });
    return run;
  }

  it('主角持续向右走、追兵在左：后向重锤、弧斩、扇射都让追兵掉血', () => {
    for (const cardId of ['w_backhammer', 'w_sweep', 'w_fan']) {
      const run = pursuitRun(cardId);
      for (let i = 0; i < 300; i++) stepRun(run, { x: 1, y: 0 }, 1 / 60);
      expect(run.enemies.enemies[0]!.hp, cardId).toBeLessThan(1000);
    }
  });

  it('后向重锤身后没有目标时就朝身后打，不朝面前打', () => {
    const run = arena(['w_backhammer'], [[300, 0]]); // 只有面前有敌人
    const shots = play(run, 0.1).filter(s => s.speed > 0);
    expect(shots.length).toBeGreaterThan(0);
    for (const s of shots) expect(s.dx).toBeLessThan(-0.9);
  });

  it('弧斩没有目标时朝面向方向', () => {
    const shots = play(arena(['w_sweep']), 0.1);
    expect(shots).toHaveLength(1);
    expect(shots[0]!.dx).toBeCloseTo(1);
  });
});

describe('KTD5: 悟道结果由入账函数返回（R17）', () => {
  it('Covers AE4. 悟道触发且所选卡满级，另一张卡升一级并出现提示；全满级时不报错', () => {
    const run = arena(['p_comprehension', 'w_strike', 'w_homing']);
    forceRng(run, 0);
    const strike = run.cardStates.find(s => s.card.id === 'w_strike')!;
    strike.level = strike.card.levels.length - 1; // 所选卡已满级
    // 悟道改升另一张未满级持有卡；把其他卡也顶满，只留 w_homing 可升。
    const comp = run.cardStates.find(s => s.card.id === 'p_comprehension')!;
    comp.level = comp.card.levels.length - 1;
    const homing = run.cardStates.find(s => s.card.id === 'w_homing')!;
    const before = homing.level;
    const result = applyOffer(run, { kind: 'card', card: strike.card }, CARDS);
    // 另一张未封存、未满级的持有卡升一级，返回值指名道姓供界面提示。
    expect(homing.level).toBe(before + 1);
    expect(result.comprehension).toEqual({ cardId: 'w_homing', name: homing.card.name, level: homing.level + 1 });

    // 全满级时没有可升的卡：不报错，也没有提示。
    for (const state of run.cardStates) state.level = state.card.levels.length - 1;
    const none = applyOffer(run, { kind: 'card', card: strike.card }, CARDS);
    expect(none.comprehension).toBeNull();
  });

  it('悟道在所选卡未满级时多升这张卡，并在结果里指名道姓', () => {
    const run = arena(['p_comprehension']);
    forceRng(run, 0);
    const pick = CARDS.find(c => c.id === 'w_strike')!;
    const result = applyOffer(run, { kind: 'card', card: pick }, CARDS);
    const state = run.cardStates.find(s => s.card.id === 'w_strike')!;
    expect(state.level).toBe(1);
    expect(result.comprehension).toEqual({ cardId: 'w_strike', name: pick.name, level: 2 });
  });
});

describe('KTD6: 复活逐级更强', () => {
  it('复活 1 到 5 级逐级更强，各级都满血复活', () => {
    const strength = (level: number): { count: number; invuln: number } => {
      const run = bare(['p_revive']);
      run.cardStates[0]!.level = level - 1;
      refreshRunStats(run);
      run.player.hp = 0;
      stepRun(run, { x: 0, y: 0 }, 1 / 60);
      expect(run.player.hp, `Lv${level} 满血复活`).toBe(CHARACTERS[0]!.maxHp);
      return { count: run.bonuses.reviveCount, invuln: run.player.safeFor };
    };
    let prev = { count: 0, invuln: 0 };
    for (let level = 1; level <= 5; level++) {
      const now = strength(level);
      expect(now.count > prev.count || now.invuln > prev.invuln, `Lv${level} 必须比上一级强`).toBe(true);
      prev = now;
    }
  });
});
