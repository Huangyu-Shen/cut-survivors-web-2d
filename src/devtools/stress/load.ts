// Fills the real run with the stress page's load (Area D plan U6/KTD6): ordinary
// enemies, elites, enemy shots, ground pickups and BOSS warnings, all through the
// game's own exported entry points, so the measurement drives the shipped rules
// rather than a stand-in horde.
import { applyOffer, isAttachment, placeEnemy, spawnElite, spawnPickup, timeAtTargetCap, type ActiveWarning, type Run } from '../../game';
import type { Card } from '../../content';

/** How much of each thing the measured field holds. */
export interface LoadCounts {
  normals: number;
  elites: number;
  foe_shots: number;
  xp: number;
  warnings: number;
}

/** The hero's post-hit shield in a measured run, so a full field can never wipe it. */
const SAFE_FOR = 1e9;
/** Ring the field is spread over, in world units. */
const RING_INNER = 140, RING_STEP = 22, RING_ROWS = 40;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const TAU = Math.PI * 2;

/** A point on a ring around the hero, spread without an rng so a run is repeatable. */
function ringPoint(run: Run, i: number): { x: number; y: number } {
  const angle = (i * GOLDEN) % TAU, radius = RING_INNER + (i % RING_ROWS) * RING_STEP;
  return { x: run.player.x + Math.cos(angle) * radius, y: run.player.y + Math.sin(angle) * radius };
}

/** An announced circle the warning layer can draw, owned by nobody. */
function warning(run: Run, i: number): ActiveWarning {
  const at = ringPoint(run, i * 7);
  const move: ActiveWarning['move'] = { id: 'stress-warning', warning: 1, cooldown: 1, hazards: () => [] };
  return {
    move,
    hazards: [{ shape: 'circle', cx: at.x, cy: at.y, radius: 90 }],
    t: 0.5,
    track: 'own',
    castId: `stress-${i}`,
    casterId: 0,
  };
}

/** Applies the build's cards to a fresh run. */
export function applyBuild(run: Run, book: readonly Card[], build: readonly string[]): void {
  for (const id of build) {
    const card = book.find(c => c.id === id);
    if (card) applyOffer(run, { kind: 'card', card, isUpgrade: false }, book);
  }
}

/**
 * Sets a fresh run to the moment its first floor's count target reaches the cap,
 * applies the build, and fills the field.
 *
 * @example
 * const run = createRun({ character, ...buildRunConfig(1) });
 * loadRun(run, config.cards, settings.load, settings.build);
 */
export function loadRun(run: Run, book: readonly Card[], load: LoadCounts, build: readonly string[]): void {
  const layer = run.layers[run.layerIndex]!;
  run.clock.elapsed = run.layerStart + timeAtTargetCap(layer);
  run.player.safeFor = SAFE_FOR;
  applyBuild(run, book, build);
  keepLoad(run, load);
}

/**
 * Tops the field back up to the load each step: the game's own spawning keeps
 * pacing the crowd, and this only replaces what the hero has cleared.
 */
export function keepLoad(run: Run, load: LoadCounts): void {
  run.player.safeFor = SAFE_FOR;
  // One pass over the field: the stress shell must not add GC noise of its own.
  let normals = 0, elites = 0;
  for (const e of run.enemies.enemies) {
    if (isAttachment(e) || e.boss === true) continue;
    if (e.elite !== undefined) elites++;
    else normals++;
  }
  const def = run.enemyDefs.find(d => d.eliteKind === undefined && d.ai === 'chase') ?? run.enemyDefs[0];
  if (def) {
    for (let i = normals; i < load.normals; i++) {
      const at = ringPoint(run, i);
      placeEnemy(run.enemies, def, at.x, at.y);
    }
  }
  for (let i = 0; elites < load.elites; i++, elites++) {
    const at = ringPoint(run, i * 3 + 1);
    spawnElite(run, i % 2 === 0 ? 'hunter' : 'warden', at.x, at.y);
  }
  const shooter = run.enemyDefs.find(d => d.ai === 'ranged');
  const speed = shooter?.shotSpeed ?? 260, radius = shooter?.shotRadius ?? 6, damage = shooter?.damage ?? 6;
  while (run.enemyShots.length < load.foe_shots) {
    const i = run.enemyShots.length, angle = (i / Math.max(1, load.foe_shots)) * TAU;
    const at = ringPoint(run, i);
    run.enemyShots.push({ x: at.x, y: at.y, dx: Math.cos(angle), dy: Math.sin(angle), speed, left: 1200, radius, damage });
  }
  let xp = run.pickups.filter(p => p.kind === 'xp').length;
  const cap = run.pickupTuning?.poolCapacity ?? Number.POSITIVE_INFINITY;
  // A full pickup pool merges xp into an existing shard instead of adding one, so stop asking there.
  if (run.pickups.length < cap) {
    for (let i = 0; xp < load.xp; i++, xp++) {
      const at = ringPoint(run, i * 11 + 5);
      spawnPickup(run, 'xp', at.x, at.y, 1);
    }
  }
  for (let i = run.boss.warnings.length; i < load.warnings; i++) run.boss.warnings.push(warning(run, i));
}
