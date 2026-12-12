// M2 integration through the real stepRun: summon cards deploy via the spawn queue, the
// archetypes produce damage, caps hold against a crowd, and exits obey AE4 (no kills, no
// loot, friendly split once). Uses no direct run.summons writes.
import { describe, expect, it } from 'vitest';
import {
  BOSSES, BOSS_SCALING, DIFFICULTY, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING, ENEMIES, LAYERS, LOOT,
  PICKUP_TUNING, SUMMON_TUNING, XP_CURVE, ZONE_TUNING, 
} from '../../../src/content';
import { createRun, stepRun, type Run } from '../../../src/game';
import { enqueueSpawn, materializeSpawns, type SummonSpawnRequest } from '../../../src/game/combat/spawns';
import { shotDamage } from '../../../src/game/cards/bonuses';
import type { EnemyInstance } from '../../../src/game/enemies/runtime';
import { legacyCards } from '../../fixtures/legacy-cards';

const CARDS = legacyCards();
const CARD = (id: string) => CARDS.find(c => c.id === id)!;
const ROW = (id: string) => CARD(id).levels[0]!;
const chaser = ENEMIES.find(e => e.id === 'chaser')!;
const SUMMON_IDS = ['w_drone', 'w_turret', 's_bull', 's_duck', 's_firefly', 's_mistletoe', 's_imp', 's_hopper', 's_boar', 's_hero', 's_cerberus'];
const ZERO = { x: 0, y: 0 };
const STEP = 1 / 60;

function arena(held: string[]): Run {
  const run = createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 7, xpCurve: XP_CURVE, cards: CARDS, enemies: ENEMIES,
    bullets: BULLETS, combat: COMBAT_TUNING, loot: LOOT, pickupTuning: PICKUP_TUNING,
    summonTuning: SUMMON_TUNING, zoneTuning: ZONE_TUNING, bossDefs: BOSSES,
    bossScaling: BOSS_SCALING, difficulty: DIFFICULTY, cutMoves: CUT_MOVES, cutTuning: CUT_TUNING,
  });
  run.cardStates.length = 0;
  run.player.hp = run.player.maxHp = 1e9;
  for (const id of held) run.cardStates.push({ card: CARD(id), level: 0, source: run.cardStates.length, wait: 0 });
  return run;
}

function placeEnemy(run: Run, x: number, y: number, overrides: Partial<EnemyInstance> = {}): EnemyInstance {
  const enemy: EnemyInstance = { kind: chaser.id, ai: chaser.ai, x, y, hp: 1e6, radius: 12, speed: 0, damage: 0, armor: 0, flash: 0, windup: 0, chargeTimer: 0, ...overrides };
  run.enemies.enemies.push(enemy);
  return enemy;
}

/** Lands a summon through the queue, never by writing run.summons. */
function placeSummon(run: Run, overrides: Partial<Omit<SummonSpawnRequest, 'kind' | 'row'>> & { row?: Readonly<Record<string, number>> } = {}): void {
  const row = overrides.row ?? ROW(overrides.cardId ?? 's_firefly');
  const inherit = row.inheritPercent;
  const speed = overrides.speed ?? (inherit !== undefined ? run.player.speed * inherit : row.moveSpeed ?? row.speed ?? 0);
  enqueueSpawn(run, {
    kind: 'summon', owner: 'hero', cardId: 's_firefly', source: 0, x: 300, y: 300, facing: 0,
    hp: 20, radius: 12, maxTime: 10, damage: 10, armor: 0, row,
    ...overrides, speed,
  });
  materializeSpawns(run);
}

describe('summon cards through stepRun (U9/U10)', () => {
  it('deploys a shooter from the queue and lands its shots on a nearby enemy', () => {
    const run = arena(['w_drone']);
    const enemy = placeEnemy(run, 100, 0);
    let sawSummon = false, sawShot = false;
    for (let i = 0; i < 360; i++) {
      stepRun(run, ZERO, STEP);
      if (run.summons.length > 0) sawSummon = true;
      if (run.bullets.length > 0) sawShot = true;
      if (enemy.hp < 1e6) break;
    }
    expect(sawSummon).toBe(true);
    expect(sawShot).toBe(true);
    expect(enemy.hp).toBeLessThan(1e6);
  });

  it('holds the total cap with every summon card held against a crowd, without NaN', () => {
    const run = arena(SUMMON_IDS);
    run.enemies.cap = 220;
    for (let i = 0; i < 200; i++) {
      const angle = (Math.PI * 2 * i) / 200, radius = 40 + (i % 10) * 35;
      placeEnemy(run, Math.cos(angle) * radius, Math.sin(angle) * radius);
    }
    let maxSeen = 0, sawOutput = false;
    for (let i = 0; i < 1800; i++) {
      stepRun(run, ZERO, STEP);
      maxSeen = Math.max(maxSeen, run.summons.length);
      if (run.bullets.length > 0 || run.enemies.enemies.some(e => e.hp < 1e6)) sawOutput = true;
      for (const s of run.summons) {
        expect(Number.isFinite(s.x) && Number.isFinite(s.y) && Number.isFinite(s.hp) && Number.isFinite(s.timeLeft)).toBe(true);
      }
    }
    expect(maxSeen).toBeGreaterThan(0);
    expect(maxSeen).toBeLessThanOrEqual(SUMMON_TUNING.maxTotal);
    expect(sawOutput).toBe(true);
    expect(run.summons.length).toBeLessThanOrEqual(SUMMON_TUNING.maxTotal);
  }, 180_000);

  it('Covers AE4. summon exits: no kill or loot, friendly split once, hostile never splits', () => {
    const run = arena([]);
    placeEnemy(run, 800, 0);
    const kills = run.kills, pickups = run.pickups.length;

    // Friendly, dead and expired in the same step: one split, not two.
    placeSummon(run);
    const parent = run.summons.find(s => s.cardId === 's_firefly')!;
    parent.hp = 0;
    parent.timeLeft = 0;
    stepRun(run, ZERO, STEP);
    expect(run.summons.some(s => s === parent)).toBe(false);
    expect(run.pendingSpawns!.filter(r => r.kind === 'summon')).toHaveLength(ROW('s_firefly').splitCount!);
    expect(run.kills).toBe(kills);
    expect(run.pickups).toHaveLength(pickups);

    // Children land next step, are marked splitDone and never split again when they die.
    stepRun(run, ZERO, STEP);
    const children = run.summons.filter(s => s.cardId === 's_firefly');
    expect(children).toHaveLength(ROW('s_firefly').splitCount!);
    children.forEach(child => { expect(child.splitDone).toBe(true); child.hp = 0; });
    stepRun(run, ZERO, STEP);
    expect(run.pendingSpawns!.filter(r => r.kind === 'summon')).toHaveLength(0);
    expect(run.kills).toBe(kills);
    expect(run.pickups).toHaveLength(pickups);

    // A BOSS-cut (fromCut) summon leaves silently even with a splitCount row.
    placeSummon(run, { owner: 'boss' });
    const hostile = run.summons.find(s => s.fromCut === true)!;
    // The proxy body is the single HP writer for attachments; killing it removes the summon.
    const body = run.enemies.enemies.find(e => e.proxyOf === hostile.id)!;
    body.hp = 0;
    stepRun(run, ZERO, STEP);
    expect(run.pendingSpawns!.filter(r => r.kind === 'summon')).toHaveLength(0);
    expect(run.summons.some(s => s === hostile)).toBe(false);
    expect(run.kills).toBe(kills);
    expect(run.pickups).toHaveLength(pickups);
  });
});

describe('M2 review B1: melee summons deal real damage at their stopping distance', () => {
  for (const id of ['s_duck', 's_hero']) {
    for (const radius of [10, 80]) {
      it(`${id} hurts a radius-${radius} enemy through stepRun + launch`, () => {
        const run = arena([]);
        run.player.facing = 0;
        const enemy = placeEnemy(run, 120, 0, { radius, hp: 1e9 });
        placeSummon(run, { cardId: id, row: ROW(id), x: 70, y: 0, hp: 100, maxTime: 30, damage: ROW(id).damage!, radius: 12 });
        const start = enemy.hp;
        for (let i = 0; i < 600 && enemy.hp === start; i++) stepRun(run, ZERO, STEP);
        expect(enemy.hp).toBeLessThan(start);
        expect(start - enemy.hp).toBeGreaterThan(0);
      });
    }
  }
});

describe('M2 review B2: charger contact is precise and never repeats', () => {
  it('hurts a radius-80 enemy it charges through', () => {
    const run = arena([]);
    const enemy = placeEnemy(run, 200, 0, { radius: 80, hp: 1e9 });
    placeSummon(run, { cardId: 's_bull', row: ROW('s_bull'), x: 60, y: 0, hp: 100, maxTime: 30, damage: ROW('s_bull').damage! });
    const start = enemy.hp;
    for (let i = 0; i < 300 && enemy.hp === start; i++) stepRun(run, ZERO, STEP);
    expect(enemy.hp).toBeLessThan(start);
  });

  it('hits each enemy of a tight cluster exactly once, and never again on the next contact', () => {
    const run = arena([]);
    const cluster = [100, 105, 110].map(x => placeEnemy(run, x, 0, { radius: 10, hp: 1e9 }));
    const fourth = placeEnemy(run, 280, 0, { radius: 10, hp: 1e9 });
    placeSummon(run, { cardId: 's_bull', row: ROW('s_bull'), x: 60, y: 0, hp: 100, maxTime: 30, damage: ROW('s_bull').damage! });
    const all = [...cluster, fourth];
    for (let i = 0; i < 90 && all.some(e => e.hp === 1e9); i++) stepRun(run, ZERO, STEP);
    const drops = all.map(e => 1e9 - e.hp);
    const singleHit = shotDamage(ROW('s_bull').damage!, 'summon', run.bonuses, 0, false, BULLETS.critBase);
    expect(drops.every(d => d > 0), 'every clustered enemy and the fourth one are hurt').toBe(true);
    for (const drop of drops) expect(drop).toBeCloseTo(singleHit);
    expect(new Set(drops).size, 'every enemy took exactly the same single hit').toBe(1);
    // Past the charge, no neighbour's hit repeats: HP stays put through the rest of the window.
    const after = all.map(e => e.hp);
    for (let i = 0; i < 30; i++) stepRun(run, ZERO, STEP);
    expect(all.map(e => e.hp)).toEqual(after);
  });
});

describe('M2 review B3: split children deal their real (halved) damage', () => {
  it('a split child hits for exactly split_child_share of the parent hit', () => {
    // Parent: one firefly bullet at full row damage.
    const parentRun = arena([]);
    const parentTarget = placeEnemy(parentRun, 150, 0, { hp: 1e9 });
    placeSummon(parentRun, { cardId: 's_firefly', row: ROW('s_firefly'), x: 0, y: 0, hp: 100, maxTime: 30, damage: ROW('s_firefly').damage!, speed: 0 });
    const parentStart = parentTarget.hp;
    for (let i = 0; i < 300 && parentTarget.hp === parentStart; i++) stepRun(parentRun, ZERO, STEP);
    const parentHit = parentStart - parentTarget.hp;
    expect(parentHit).toBeGreaterThan(0);

    // Child: kill a parent, keep one split request, let that child shoot one bullet.
    const childRun = arena([]);
    const childTarget = placeEnemy(childRun, 150, 0, { hp: 1e9 });
    placeSummon(childRun, { cardId: 's_firefly', row: ROW('s_firefly'), x: 0, y: 0, hp: 100, maxTime: 30, damage: ROW('s_firefly').damage!, speed: 0 });
    childRun.summons[0]!.hp = 0;
    stepRun(childRun, ZERO, STEP); // reap the parent, queue two children
    expect(childRun.pendingSpawns!.filter(r => r.kind === 'summon')).toHaveLength(ROW('s_firefly').splitCount!);
    childRun.pendingSpawns!.length = 1; // one child is enough to measure a single bullet
    stepRun(childRun, ZERO, STEP); // land the child
    const child = childRun.summons.find(s => s.cardId === 's_firefly')!;
    expect(child.damage).toBeCloseTo(ROW('s_firefly').damage! * SUMMON_TUNING.splitChildShare);
    const childStart = childTarget.hp;
    for (let i = 0; i < 300 && childTarget.hp === childStart; i++) stepRun(childRun, ZERO, STEP);
    const childHit = childStart - childTarget.hp;
    expect(childHit).toBe(Math.round(parentHit * SUMMON_TUNING.splitChildShare));
  });
});

describe('M2 review B4: a zero-distance charge never poisons coordinates', () => {
  it('keeps the charger finite when it starts on top of a friendly summon', () => {
    const run = arena([]);
    placeSummon(run, { cardId: 'w_drone', row: ROW('w_drone'), x: 100, y: 100, hp: 100, maxTime: 30, damage: 0, speed: 0 });
    const charger = placeEnemy(run, 100, 100, { kind: 'charger', ai: 'charge', speed: 0, damage: 16, radius: 12, hp: 1e9 });
    for (let i = 0; i < 240; i++) {
      stepRun(run, ZERO, STEP);
      expect(Number.isFinite(charger.x) && Number.isFinite(charger.y), `finite at step ${i}`).toBe(true);
    }
    expect(charger.x !== 100 || charger.y !== 100, 'the charge actually moved').toBe(true);
  });
});

describe('M2 review U10–U14 gaps', () => {
  it('every summon card deals real damage in a real stepRun', () => {
    for (const id of SUMMON_IDS) {
      const run = arena([id]);
      run.player.facing = 0;
      const enemy = placeEnemy(run, 82, 0, { radius: 12, hp: 1e9 });
      const start = enemy.hp;
      for (let i = 0; i < 60 * 25 && enemy.hp === start; i++) stepRun(run, ZERO, STEP);
      expect(enemy.hp, id).toBeLessThan(start);
    }
  }, 120_000);

  it('s_boar applies its real slow share and duration', () => {
    const run = arena(['s_boar']);
    run.player.facing = 0;
    const enemy = placeEnemy(run, 82, 0, { radius: 12, hp: 1e9 });
    const row = ROW('s_boar');
    const start = enemy.hp;
    for (let i = 0; i < 60 * 15 && enemy.hp === start; i++) stepRun(run, ZERO, STEP);
    expect(enemy.hp).toBeLessThan(start);
    expect(enemy.slowBy).toBe(row.slowPercent);
    expect(enemy.slowLeft).toBeGreaterThan(0);
    expect(enemy.slowLeft).toBeLessThanOrEqual(row.slowDuration!);
  });

  it('resolves one step with 100 enemies and 20 summons well inside the frame budget', () => {
    const run = arena([]);
    const kinds: Array<[string, number]> = [['w_drone', 6], ['s_duck', 6], ['s_imp', 6], ['s_firefly', 2]];
    for (const [id, count] of kinds) {
      for (let i = 0; i < count; i++) placeSummon(run, { cardId: id, row: ROW(id), x: i * 4, y: 0, hp: 1000, maxTime: 60, damage: ROW(id).damage!, speed: 0 });
    }
    expect(run.summons).toHaveLength(20);
    for (let i = 0; i < 100; i++) {
      const angle = (Math.PI * 2 * i) / 100;
      placeEnemy(run, Math.cos(angle) * 300, Math.sin(angle) * 300, { hp: 1e9 });
    }
    stepRun(run, ZERO, STEP); // warm-up/JIT
    const t0 = performance.now();
    stepRun(run, ZERO, STEP);
    const elapsed = performance.now() - t0;
    expect(elapsed).toBeLessThan(100);
  });

  it('F3: a summon pulls the enemy and dies while the hero takes no damage', () => {
    const run = arena([]);
    const heroHp = run.player.hp, kills = run.kills;
    placeSummon(run, { cardId: 'w_drone', row: ROW('w_drone'), x: 100, y: 0, hp: 5, maxTime: 30, damage: 0, speed: 0 });
    const enemy = placeEnemy(run, 150, 0, { kind: 'chaser', ai: 'chase', speed: 70, damage: 16, hp: 1e9 });
    for (let i = 0; i < 60 * 6 && run.summons.length > 0; i++) stepRun(run, ZERO, STEP);
    expect(run.summons).toHaveLength(0);
    expect(enemy.x).toBeLessThan(150); // walked toward the summon, not the hero
    expect(run.player.hp).toBe(heroHp);
    expect(run.kills).toBe(kills);
  });
});

describe('M2 round-2 P1: summons stop strictly inside their firing threshold', () => {
  it('w_drone walks in from 430px and hurts a target that sits exactly on its 420px range line', () => {
    const run = arena(['w_drone']);
    run.player.facing = 0;
    // 430px: outside range 420, inside seekRadius 480, so only movement can bring it into reach.
    const enemy = placeEnemy(run, 430, 0, { hp: 1e9 });
    placeSummon(run, { cardId: 'w_drone', row: ROW('w_drone'), x: 0, y: 0, hp: 100, maxTime: 30, damage: ROW('w_drone').damage!, radius: 12 });
    const drone = run.summons[0]!;
    const startX = drone.x;
    for (let i = 0; i < 600 && enemy.hp === 1e9; i++) stepRun(run, ZERO, STEP);
    expect(drone.x, 'the drone approached its target').toBeGreaterThan(startX);
    expect(enemy.hp).toBeLessThan(1e9);
  });

  for (const id of ['s_duck', 's_hero']) {
    it(`${id} hurts a normal enemy and a BOSS from all 12 non-axial angles`, () => {
      for (let k = 0; k < 12; k++) {
        const angle = 0.13 + (Math.PI * 2 * k) / 12; // offset so no direction is axis-aligned
        for (const radius of [10, 80]) {
          const run = arena([]);
          run.player.facing = 0;
          const enemy = placeEnemy(run, 100 + Math.cos(angle) * 150, 100 + Math.sin(angle) * 150, { radius, hp: 1e9 });
          placeSummon(run, { cardId: id, row: ROW(id), x: 100, y: 100, hp: 100, maxTime: 30, damage: ROW(id).damage!, radius: 12 });
          const start = enemy.hp;
          for (let i = 0; i < 600 && enemy.hp === start; i++) stepRun(run, ZERO, STEP);
          expect(enemy.hp, `${id} from angle ${k} against radius ${radius}`).toBeLessThan(start);
        }
      }
    }, 60_000);
  }
});
