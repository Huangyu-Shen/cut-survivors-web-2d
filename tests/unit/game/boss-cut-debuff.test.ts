// U5: all 28 debuff cards apply a real, capped, non-stacking state through stepRun.
import { describe, expect, it } from 'vitest';
import {
  BOSSES, BOSS_SCALING, DIFFICULTY, BOSS_SUMMON_TUNING, BULLETS, CHARACTERS, COMBAT_TUNING, CUT_MOVES, CUT_TUNING,
  DEBUFF_FIELDS, DEBUFF_TUNING, ENEMIES, LAYERS, LOOT, PICKUP_TUNING, SUMMON_TUNING, TRIGGER_TUNING,
  XP_CURVE, ZONE_TUNING,  type DebuffField,
} from '../../../src/content';
import { bossEnemy, createRun, enterPortal, placeEnemy, stepRun, type Run } from '../../../src/game';
import { applyDebuff, type DebuffKind } from '../../../src/game/combat/debuffs';
import { enqueueEnemyShot } from '../../../src/game/enemies/ai';
import { advanceLayer } from '../../../src/game/layers/transition';
import { legacyCards, teachBoss } from '../../fixtures/legacy-cards';

const STEP = 1 / 60, ZERO = { x: 0, y: 0 };
const CARDS = legacyCards();
const DEF = BOSSES[0]!;
const CARD = (id: string) => CARDS.find(c => c.id === id)!;

const KIND: Record<DebuffField, DebuffKind> = {
  slowDebuff: 'slow', vulnerableDebuff: 'vulnerable', attackSlowDebuff: 'attackSlow', pullDebuff: 'pull',
};

function makeRun(sealed: string[] = []): Run {
  const run = createRun({
    character: CHARACTERS[0]!, layers: LAYERS, seed: 41, xpCurve: XP_CURVE, cards: CARDS,
    enemies: ENEMIES, bullets: BULLETS, loot: LOOT, combat: COMBAT_TUNING, bossDefs: BOSSES,
    bossScaling: BOSS_SCALING, difficulty: DIFFICULTY, cutMoves: CUT_MOVES, cutTuning: CUT_TUNING, summonTuning: SUMMON_TUNING,
    pickupTuning: PICKUP_TUNING, zoneTuning: ZONE_TUNING, debuffTuning: DEBUFF_TUNING,
    triggerTuning: TRIGGER_TUNING, bossSummonTuning: BOSS_SUMMON_TUNING,
  });
  run.cards.sealed.push(...sealed);
  teachBoss(run, sealed);
  run.cardStates.length = 0;
  run.player.hp = run.player.maxHp = 1e6;
  run.player.armor = 0; run.player.shield = 0; run.player.dodge = 0;
  return run;
}

function startFight(run: Run): void {
  run.clock.elapsed = DEF.portal.appearAt;
  const tick = (): void => { run.enemies.enemies = run.enemies.enemies.filter(e => e.boss); stepRun(run, ZERO, STEP); };
  tick();
  run.player.x = run.boss.portal!.x; run.player.y = run.boss.portal!.y;
  tick();
  enterPortal(run);
  run.boss.cap = 0;
  run.player.x = 800; run.player.y = 450;
}

function pinBoss(run: Run, dx: number): void {
  const boss = bossEnemy(run)!;
  boss.x = run.player.x + dx; boss.y = run.player.y;
  boss.speed = 0; boss.damage = 0;
  run.boss.tracks.own.moves = [];
  run.boss.tracks.cut.wait = 0;
}

function advance(run: Run, seconds: number, move = ZERO): void {
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    run.enemies.enemies = run.enemies.enemies.filter(e => e.boss || e.proxyOf !== undefined);
    stepRun(run, move, STEP);
  }
}

/** Drives one cut card until its debuff lands; the hero stands at the cast target. */
function landDebuff(id: string): Run {
  const run = makeRun([id]);
  startFight(run);
  pinBoss(run, -400);
  for (let i = 0; i < Math.round(4 / STEP) && run.debuffs.length === 0; i++) {
    run.enemies.enemies = run.enemies.enemies.filter(e => e.boss);
    stepRun(run, ZERO, STEP);
  }
  return run;
}

describe('U5 every debuff card lands its own family', () => {
  it('applies each of the 28 cards with a positive, capped amplitude', () => {
    const cards = CARDS.filter(c => c.boss.prototype === 'debuff');
    expect(cards).toHaveLength(28);
    for (const card of cards) {
      const field = DEBUFF_FIELDS.find(f => f in card.boss.params)!;
      const kind = KIND[field];
      const run = landDebuff(card.id);
      const d = run.debuffs.find(x => x.kind === kind);
      expect(d, `${card.id} -> ${kind}`).toBeDefined();
      expect(d!.amount).toBeGreaterThan(0);
      const cap = kind === 'slow' ? DEBUFF_TUNING.slowCap
        : kind === 'vulnerable' ? DEBUFF_TUNING.vulnerableCap
          : kind === 'attackSlow' ? DEBUFF_TUNING.attackSlowCap : DEBUFF_TUNING.pullCap;
      expect(d!.amount).toBeLessThanOrEqual(cap + 1e-9);
    }
  }, 240_000);
});

describe('U5 slow', () => {
  it('moves exactly 0.75x as far under a 0.25 slow, without rewriting player.speed', () => {
    const slowed = landDebuff('p_duration');
    expect(slowed.debuffs.some(d => d.kind === 'slow')).toBe(true);
    const speed = slowed.player.speed;
    const x0 = slowed.player.x;
    advance(slowed, 1, { x: 1, y: 0 });
    const slowDisp = slowed.player.x - x0;

    const base = makeRun([]);
    startFight(base); pinBoss(base, -400);
    const bx0 = base.player.x;
    advance(base, 1, { x: 1, y: 0 });
    const baseDisp = base.player.x - bx0;

    expect(baseDisp).toBeGreaterThan(0);
    expect(slowDisp / baseDisp).toBeCloseTo(0.75, 2);
    expect(slowed.player.speed).toBe(speed);
  });

  it('never stacks beyond the cap when the same family lands again', () => {
    const run = makeRun([]);
    startFight(run); pinBoss(run, -400);
    applyDebuff(run, 'slow', 0.25, 5);
    applyDebuff(run, 'slow', 0.35, 5);
    applyDebuff(run, 'slow', 0.5, 5);
    const slow = run.debuffs.filter(d => d.kind === 'slow');
    expect(slow).toHaveLength(1);
    expect(slow[0]!.amount).toBeCloseTo(DEBUFF_TUNING.slowCap);
    const x0 = run.player.x;
    advance(run, 1, { x: 1, y: 0 });
    expect(run.player.x - x0).toBeGreaterThanOrEqual(200 * (1 - DEBUFF_TUNING.slowCap) - 1);
  });
});

describe('U5 vulnerable', () => {
  function shotDamage(withVulnerable: number | null, shield = 0, armor = 0): { hp: number; shield: number } {
    const run = makeRun([]);
    startFight(run); pinBoss(run, -400);
    run.player.shield = shield; run.player.armor = armor;
    if (withVulnerable !== null) applyDebuff(run, 'vulnerable', withVulnerable, 5);
    const hp = run.player.hp;
    enqueueEnemyShot(run, {
      x: run.player.x, y: run.player.y, dx: 1, dy: 0, speed: 0, range: 1, radius: 5, damage: 10,
    });
    stepRun(run, ZERO, STEP);
    return { hp: hp - run.player.hp, shield: run.player.shield };
  }

  it('raises the same hit from 10 to 12 and clamps at 1.3x', () => {
    expect(shotDamage(null).hp).toBe(10);
    expect(shotDamage(0.2).hp).toBe(12);
    expect(shotDamage(0.5).hp).toBe(13);
  });

  it('applies before shield and armor', () => {
    const base = shotDamage(null, 5, 0);
    expect(base.shield).toBe(0);
    expect(base.hp).toBe(5);
    const vulnerable = shotDamage(0.2, 5, 0);
    expect(vulnerable.shield).toBe(0);
    expect(vulnerable.hp).toBe(7);
    // armor 2: 10 -> 8, 12 -> 10
    expect(shotDamage(null, 0, 2).hp).toBe(8);
    expect(shotDamage(0.2, 0, 2).hp).toBe(10);
  });
});

describe('U5 attack slow', () => {
  function weaponDamage(withSlow: boolean): number {
    const run = createRun({
      character: CHARACTERS[0]!, layers: LAYERS, seed: 77, xpCurve: XP_CURVE, cards: CARDS,
      enemies: ENEMIES, bullets: BULLETS, loot: LOOT, combat: COMBAT_TUNING,
      debuffTuning: DEBUFF_TUNING,
    });
    run.cardStates = [{ card: CARD('w_volley'), level: 0, source: 0, wait: 0 }];
    run.bonuses.critChance = 0;
    run.player.hp = run.player.maxHp = 1e6;
    run.player.armor = 0; run.player.shield = 0;
    const dummy = placeEnemy(run.enemies, ENEMIES.find(e => e.id === 'chaser')!, 120, 0);
    dummy.hp = dummy.maxHp = 1e9; dummy.speed = 0; dummy.damage = 0;
    if (withSlow) applyDebuff(run, 'attackSlow', 0.2, 5);
    const hp = dummy.hp;
    for (let i = 0; i < Math.round(4 / STEP); i++) {
      run.enemies.enemies = run.enemies.enemies.filter(e => e === dummy);
      stepRun(run, ZERO, STEP);
    }
    return hp - dummy.hp;
  }

  it('reduces real weapon output over the same window', () => {
    const base = weaponDamage(false), slowed = weaponDamage(true);
    expect(base).toBeGreaterThan(0);
    expect(slowed).toBeLessThan(base);
  });

  it('never touches an economy card clock', () => {
    function economyGold(withSlow: boolean): number {
      const run = createRun({
        character: CHARACTERS[0]!, layers: LAYERS, seed: 88, xpCurve: XP_CURVE, cards: CARDS,
        enemies: ENEMIES, bullets: BULLETS, loot: LOOT, combat: COMBAT_TUNING,
        debuffTuning: DEBUFF_TUNING,
      });
      run.cardStates = [{ card: CARD('e_idle'), level: 0, source: 0, wait: 0 }];
      run.player.hp = run.player.maxHp = 1e6;
      if (withSlow) applyDebuff(run, 'attackSlow', 0.2, 5);
      const gold = run.gold;
      for (let i = 0; i < Math.round(20 / STEP); i++) {
        run.enemies.enemies.length = 0;
        stepRun(run, ZERO, STEP);
      }
      return run.gold - gold;
    }
    const base = economyGold(false), slowed = economyGold(true);
    expect(base).toBeGreaterThan(0);
    expect(slowed).toBe(base);
  });
});

describe('U5 pull', () => {
  /** Casts w_singularity at the origin, then puts the hero 100px right of its centre. */
  function pulled(): Run {
    const run = makeRun(['w_singularity']);
    startFight(run); pinBoss(run, -400);
    // Step aside only after the warning has stopped following the hero.
    for (let i = 0; i < Math.round(6 / STEP); i++) {
      const w = run.boss.warnings.find(x => x.track === 'cut');
      if (w && w.move.warning - w.t < 0.3) break;
      advance(run, STEP);
    }
    run.player.x += 100;
    advance(run, 1.2);
    expect(run.debuffs.some(d => d.kind === 'pull')).toBe(true);
    return run;
  }

  it('drags a standing hero toward the centre without crossing it', () => {
    const run = pulled();
    const before = run.player.x;
    expect(before).toBeGreaterThan(800);
    advance(run, 0.3);
    expect(run.player.x).toBeLessThan(before);
    advance(run, 4);
    expect(run.player.x).toBeGreaterThanOrEqual(800 - 1e-9);
    expect(Math.hypot(run.player.x - 800, run.player.y - 450)).toBeLessThan(5);
  });

  it('still lets a full-speed hero walk outward, even with every debuff stacked', () => {
    const run = makeRun([]);
    startFight(run); pinBoss(run, -400);
    applyDebuff(run, 'slow', 0.5, 5);
    applyDebuff(run, 'vulnerable', 0.5, 5);
    applyDebuff(run, 'attackSlow', 0.5, 5);
    applyDebuff(run, 'pull', 45, 5, 0, 0, 260);
    run.player.x = 200;
    const before = Math.hypot(run.player.x, run.player.y);
    for (let i = 0; i < Math.round(1 / STEP); i++) {
      run.enemies.enemies = run.enemies.enemies.filter(e => e.boss);
      stepRun(run, { x: 1, y: 0 }, STEP);
    }
    expect(Math.hypot(run.player.x, run.player.y)).toBeGreaterThan(before);
  });

  it('expires after maxSeconds and is cleared by a floor change', () => {
    const run = makeRun([]);
    startFight(run); pinBoss(run, -400);
    applyDebuff(run, 'slow', 0.25, 99);
    applyDebuff(run, 'vulnerable', 0.2, 99);
    applyDebuff(run, 'attackSlow', 0.2, 99);
    applyDebuff(run, 'pull', 35, 99, 0, 0, 200);
    advance(run, DEBUFF_TUNING.maxSeconds + 0.2);
    expect(run.debuffs).toHaveLength(0);

    applyDebuff(run, 'slow', 0.25, 5);
    advanceLayer(run, DEF);
    expect(run.debuffs).toHaveLength(0);
  });

  it('never applies when the hero stands outside the circle at resolution', () => {
    const run = makeRun(['p_duration']);
    startFight(run); pinBoss(run, -400);
    advance(run, 0.1); // the warning is already centred on the old spot
    run.player.x += 300; // outside the 200px circle when the warning expires
    advance(run, 1.2);
    expect(run.debuffs).toHaveLength(0);
  });
});
