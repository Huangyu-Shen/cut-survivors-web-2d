// The BOSS fight: a portal appears after the hero has built up, stepping into it starts the
// fight, the BOSS attacks through warned hazards, and its death ends the run in victory.
// The BOSS is an enemy in the crowd (so cards hit it like any enemy) flagged as the boss.
import type { BossDef, Card, CutMoveTuning } from '../../content';
import { hurtHero } from '../combat/hero';
import { isInside, type HazardShapeData } from '../combat/hazard';
import { bossKickMerchant } from '../loot/merchant';
import { addXp, currentLayer, layerTime, type Run } from '../world/run';
import { cutMoves } from './cutmoves';
import { advanceLayer, hasNextLayer } from '../layers/transition';
import { ownMoves } from './moves';
import { bossBounty, levelCorrection, type BossMove } from './boss1';

/** One attack the BOSS has announced: it lands when time reaches the move's warning. */
export interface ActiveWarning {
  move: BossMove;
  hazards: HazardShapeData[];
  /** Seconds since it was announced. */
  t: number;
}

/** Everything about the BOSS and portal of the current floor. */
export interface BossState {
  defs: readonly BossDef[];
  portal: { x: number; y: number } | null;
  warnings: ActiveWarning[];
  /** Seconds until the next attack may be announced. */
  wait: number;
  /** Next scheduled move. */
  next: number;
  /** One-shot moves already used. */
  used: Set<string>;
  maxHp: number;
  /** The most enemies the crowd may hold during this fight. */
  cap: number;
  /** The BOSS's moves this fight: its own plus one per cut card. */
  moves: BossMove[];
  /** Card table and cut-card tuning, injected so this module reads no content values. */
  cards: readonly Card[];
  tuning: CutMoveTuning | null;
}

export function createBossState(defs: readonly BossDef[], cards: readonly Card[] = [], tuning: CutMoveTuning | null = null): BossState {
  return { defs, portal: null, warnings: [], wait: 0, next: 0, used: new Set(), maxHp: 0, cap: 0, moves: [], cards, tuning };
}

/** The BOSS of the current floor, if it has one. */
export function bossDef(run: Run): BossDef | undefined {
  const layer = currentLayer(run);
  return run.boss.defs.find(def => def.layer === layer.id);
}

/** The BOSS while it is alive. */
export function bossEnemy(run: Run) {
  return run.enemies.enemies.find(enemy => enemy.boss === true && enemy.hp > 0);
}

/** Spawn phase: the portal appears on time; stepping into it starts the fight. */
export function stepPortal(run: Run): void {
  const def = bossDef(run), boss = run.boss;
  if (!def || run.phase !== 'field') return;
  if (!boss.portal && layerTime(run) >= def.portal.appearAt) {
    const angle = run.rng() * Math.PI * 2;
    boss.portal = { x: run.player.x + Math.cos(angle) * def.portal.distance, y: run.player.y + Math.sin(angle) * def.portal.distance };
  }
  if (boss.portal && Math.hypot(boss.portal.x - run.player.x, boss.portal.y - run.player.y) <= def.portal.radius) {
    boss.portal = null;
    startFight(run, def);
  }
}

function startFight(run: Run, def: BossDef): void {
  const layer = currentLayer(run), boss = run.boss;
  run.phase = 'boss';
  bossKickMerchant(run, run.merchant);
  // The crowd shrinks to its share, keeping the nearest.
  boss.cap = Math.max(1, Math.min(def.enemyCapMax, Math.floor(run.enemies.cap * def.enemyCapFactor)));
  run.enemies.cap = boss.cap;
  const { x, y } = run.player;
  run.enemies.enemies.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
  run.enemies.enemies.length = Math.min(run.enemies.enemies.length, run.enemies.cap - 1);
  const angle = run.rng() * Math.PI * 2;
  // The table gives each BOSS's own health; the floor's crowd multiplier does not apply (numbers doc §4).
  const hp = def.hp * levelCorrection(run.level, def.level);
  boss.maxHp = hp;
  boss.warnings = [];
  boss.wait = layer.bossCastGap;
  boss.next = 0;
  boss.used.clear();
  // Cuts cannot happen mid-fight, so the moves are fixed here: its own plus the cut cards.
  boss.moves = [...ownMoves(def.moves), ...(boss.tuning ? cutMoves(run.cards.sealed, boss.cards, boss.tuning) : [])];
  run.enemies.enemies.push({
    kind: def.id, boss: true, ai: 'chase',
    x: x + Math.cos(angle) * def.spawnDistance, y: y + Math.sin(angle) * def.spawnDistance,
    hp, radius: def.radius, speed: def.speed, damage: def.contactDamage, armor: def.armor, flash: 0, windup: 0, chargeTimer: 0,
  });
}

function pickMove(run: Run, hpShare: number): BossMove {
  const boss = run.boss;
  const trigger = boss.moves.find(m => m.once && !boss.used.has(m.id) && m.hpTriggers?.some(t => hpShare <= t));
  if (trigger) { boss.used.add(trigger.id); return trigger; }
  const scheduled = boss.moves.filter(m => !m.hpTriggers);
  const move = scheduled[boss.next % scheduled.length]!;
  boss.next += 1;
  return move;
}

/** Damage phase: announce attacks, let them land, and end the run when the BOSS is dead. */
export function stepBoss(run: Run, dt: number): void {
  const def = bossDef(run), boss = run.boss;
  if (!def || run.phase !== 'boss') return;
  const enemy = bossEnemy(run);
  if (!enemy) {
    const bounty = bossBounty(layerTime(run));
    run.gold += bounty.gold;
    addXp(run, bounty.xp);
    boss.warnings = [];
    if (hasNextLayer(run)) { advanceLayer(run, def); return; }
    run.phase = 'settlement';
    run.result = 'victory';
    return;
  }
  const layer = currentLayer(run);
  for (const warning of boss.warnings) warning.t += dt;
  for (let i = boss.warnings.length - 1; i >= 0; i--) {
    const warning = boss.warnings[i]!;
    if (warning.t < warning.move.warning) continue;
    if (warning.hazards.some(h => isInside(h, run.player.x, run.player.y))) hurtHero(run.player, (warning.move.damage ?? def.hazardDamage) * layer.damageMultiplier);
    boss.wait = warning.move.cooldown + layer.bossCastGap;
    boss.warnings.splice(i, 1);
  }
  if (boss.warnings.length === 0) {
    boss.wait -= dt;
    if (boss.wait <= 0) {
      const move = pickMove(run, enemy.hp / boss.maxHp);
      boss.warnings.push({ move, hazards: move.hazards(enemy.x, enemy.y, run.rng, run.player), t: 0 });
    }
  }
}
