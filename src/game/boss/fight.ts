// The BOSS fight: portal confirmation, warned hazards, and floor transitions.
import type { BossDef, Card, CutMoveTuning } from '../../content';
import { EVT_BOSS_WARN, EVT_HAZARD_IMPACT, EVT_LEVEL_UP, EVT_VICTORY } from '../combat/events';
import { queueHeroHit, resolveHeroStepHit } from '../combat/hero';
import { isInside, type HazardShapeData } from '../combat/hazard';
import { bossKickMerchant } from '../loot/merchant';
import { collectGroundXpForBoss, effectiveLevel } from '../loot/pickups';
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
  /** Optional inward pull applied during warning window (BOSS 3 collapse). */
  pull?: { cx: number; cy: number; radius: number; strength: number };
}

/** Everything about the BOSS and portal of the current floor. */
export interface BossState {
  defs: readonly BossDef[];
  portal: { x: number; y: number } | null;
  /** True while the hero is at the portal awaiting challenge confirmation. */
  portalPrompt: boolean;
  /** Prevents re-opening the confirmation prompt until the hero walks away. */
  portalDismissed: boolean;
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
  return {
    defs,
    portal: null,
    portalPrompt: false,
    portalDismissed: false,
    warnings: [],
    wait: 0,
    next: 0,
    used: new Set(),
    maxHp: 0,
    cap: 0,
    moves: [],
    cards,
    tuning,
  };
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

/** Spawn phase: the portal appears on time; stepping into it opens confirmation instead of ambushing. */
export function stepPortal(run: Run): void {
  const def = bossDef(run), boss = run.boss;
  if (!def || run.phase !== 'field') return;
  if (!boss.portal && layerTime(run) >= def.portal.appearAt) {
    const angle = run.rng() * Math.PI * 2;
    boss.portal = { x: run.player.x + Math.cos(angle) * def.portal.distance, y: run.player.y + Math.sin(angle) * def.portal.distance };
  }
  if (!boss.portal) return;
  const dist = Math.hypot(boss.portal.x - run.player.x, boss.portal.y - run.player.y);
  if (dist <= def.portal.radius) {
    if (!boss.portalDismissed) boss.portalPrompt = true;
  } else if (dist > def.portal.radius * 1.5) {
    boss.portalDismissed = false;
    boss.portalPrompt = false;
  }
}

/** Confirms entering the portal and begins the floor's BOSS encounter. */
export function enterPortal(run: Run): boolean {
  const def = bossDef(run), boss = run.boss;
  if (!def || !boss.portal || run.phase !== 'field') return false;
  boss.portal = null;
  boss.portalPrompt = false;
  boss.portalDismissed = false;
  const stat = run.telemetry.layerStats.find(s => s.layerIndex === run.layerIndex);
  if (stat) stat.bossSummonedAt = run.t;
  startFight(run, def);
  return true;
}

/** Player chose to keep farming; suppresses prompt until stepping away from the portal. */
export function dismissPortal(run: Run): void {
  run.boss.portalPrompt = false;
  run.boss.portalDismissed = true;
}

function startFight(run: Run, def: BossDef): void {
  const layer = currentLayer(run), boss = run.boss;
  run.phase = 'boss';
  run.enemies.elitesCancelled = true;
  run.enemies.eliteWarnings.length = 0;
  bossKickMerchant(run, run.merchant);
  // The crowd shrinks to its share, keeping the nearest.
  boss.cap = Math.max(1, Math.min(def.enemyCapMax, Math.floor(run.enemies.cap * def.enemyCapFactor)));
  run.enemies.cap = boss.cap;
  const { x, y } = run.player;
  run.enemies.enemies.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
  run.enemies.enemies.length = Math.min(run.enemies.enemies.length, run.enemies.cap - 1);
  const angle = run.rng() * Math.PI * 2;
  const effLv = effectiveLevel(run);
  collectGroundXpForBoss(run);
  const mult = run.bossScaling ? levelCorrection(effLv, def.level, run.bossScaling) : 1;
  const hp = def.hp * mult;
  boss.maxHp = hp;
  boss.warnings = [];
  boss.wait = layer.bossCastGap;
  boss.next = 0;
  boss.used.clear();
  const maxCuts = run.cutTuning?.maxCutsInBoss ?? run.cards.sealed.length;
  const sealedForBoss = run.cards.sealed.slice(0, maxCuts);
  boss.moves = [...ownMoves(def.moves), ...(boss.tuning ? cutMoves(sealedForBoss, boss.cards, boss.tuning) : [])];
  run.enemies.enemies.push({
    kind: def.id, boss: true, maxHp: hp, ai: 'chase',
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

/** Produce phase: announces the next BOSS move when no warning is active. */
export function stepBossProduce(run: Run, dt: number): void {
  const def = bossDef(run), boss = run.boss;
  if (!def || run.phase !== 'boss') return;
  const enemy = bossEnemy(run);
  if (!enemy) return;
  const layer = currentLayer(run);
  if (boss.warnings.length === 0) {
    boss.wait -= dt;
    if (boss.wait <= 0) {
      const move = pickMove(run, enemy.hp / boss.maxHp);
      boss.warnings.push({ move, hazards: move.hazards(enemy.x, enemy.y, run.rng, run.player), t: 0 });
      run.events.push(EVT_BOSS_WARN, enemy.x, enemy.y, 0);
    }
  }
  void layer;
}

/** Consume phase: ticks active warnings and queues hero hit on expiry without direct damage. */
export function stepBossConsume(run: Run, dt: number): void {
  const def = bossDef(run), boss = run.boss;
  if (!def || run.phase !== 'boss') return;
  const layer = currentLayer(run);
  for (const warning of boss.warnings) warning.t += dt;
  for (let i = boss.warnings.length - 1; i >= 0; i--) {
    const warning = boss.warnings[i]!;
    if (warning.t < warning.move.warning) continue;
    if (warning.hazards.some(h => isInside(h, run.player.x, run.player.y))) {
      const dmg = (warning.move.damage ?? def.hazardDamage) * layer.damageMultiplier;
      queueHeroHit(run, dmg, 'boss_hazard', 0, warning.move.id);
      run.events.push(EVT_HAZARD_IMPACT, run.player.x, run.player.y, Math.round(dmg));
    }
    boss.wait = warning.move.cooldown + layer.bossCastGap;
    boss.warnings.splice(i, 1);
  }
}

/** Cleanup + Record phase: pays bounty, advances floor or completes run when BOSS falls. */
export function stepBossLifecycle(run: Run): void {
  const def = bossDef(run), boss = run.boss;
  if (!def || run.phase !== 'boss') return;
  if (bossEnemy(run)) return;
  const stat = run.telemetry.layerStats.find(s => s.layerIndex === run.layerIndex);
  if (stat) stat.bossClearedAt = run.t;
  if (run.bossScaling) {
    const bounty = bossBounty(layerTime(run), run.bossScaling);
    run.gold += bounty.gold;
    const ups = addXp(run, bounty.xp);
    if (ups > 0) {
      run.telemetry.levelUps += ups;
      run.events.push(EVT_LEVEL_UP, run.player.x, run.player.y, run.level);
    }
  }
  boss.warnings = [];
  if (hasNextLayer(run)) { advanceLayer(run, def); return; }
  run.phase = 'settlement';
  run.result = 'victory';
  run.events.push(EVT_VICTORY, run.player.x, run.player.y, run.level);
}

/** Standalone helper for tests calling stepBoss directly. */
export function stepBoss(run: Run, dt: number): void {
  stepBossLifecycle(run);
  if (run.phase !== 'boss') return;
  stepBossConsume(run, dt);
  resolveHeroStepHit(run);
  stepBossProduce(run, dt);
}
