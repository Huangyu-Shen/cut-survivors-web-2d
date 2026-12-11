// Destructible hostile attachments from cut summons (KTD9/KTD10). A SummonInstance owns
// behaviour, one EnemyInstance body owns HP, and this module is the only writer that syncs
// them. Attachments are excluded from crowd limits, contact, loot, XP and kill counts.
import type { Run } from '../world/run';
import { isAttachment, type EnemyInstance } from '../enemies/runtime';
import type { SummonInstance } from '../world/contracts';
import { enqueueEnemyShot } from '../enemies/ai';
import { queueHeroHit } from '../combat/hero';
import { clearDashes } from '../boss/dash';
import { clearTriggerWindows } from '../boss/windows';
import { clearOwnActions } from '../boss/actions';
import { clearDebuffs } from '../combat/debuffs';

export { isAttachment };

function proxyOf(run: Run, id: number): EnemyInstance | undefined {
  return run.enemies.enemies.find(e => e.proxyOf === id);
}

function removeSummon(run: Run, summon: SummonInstance): void {
  const i = run.summons.indexOf(summon);
  if (i >= 0) { run.summons[i] = run.summons[run.summons.length - 1]!; run.summons.pop(); }
  for (let k = run.enemies.enemies.length - 1; k >= 0; k--) {
    if (run.enemies.enemies[k]!.proxyOf === summon.id) {
      run.enemies.enemies[k] = run.enemies.enemies[run.enemies.enemies.length - 1]!;
      run.enemies.enemies.pop();
    }
  }
}

/** Move phase: hostile attachments chase/shoot the hero and copy their position to the body. */
export function stepHostileSummonsMove(run: Run, dt: number): void {
  const list = run.summons;
  const heroRadius = run.combat?.heroRadius ?? 0;
  const bulletRadius = run.bulletTuning?.radius ?? 0;
  const shotSpeed = run.bossSummonTuning?.shotSpeed ?? 0;
  for (let i = list.length - 1; i >= 0; i--) {
    const s = list[i]!;
    if (!s.fromCut) continue;
    s.timeLeft -= dt;
    const body = proxyOf(run, s.id);
    if (s.timeLeft <= 1e-9 || !body || body.hp <= 0) { removeSummon(run, s); continue; }
    const dx = run.player.x - s.x, dy = run.player.y - s.y;
    const d = Math.hypot(dx, dy);
    const nx = d > 1e-9 ? dx / d : 1, ny = d > 1e-9 ? dy / d : 0;
    const archetype = s.archetype ?? 'melee';
    if (archetype === 'ranged') {
      const range = s.range ?? 0;
      const desired = Math.max(0, range - 1);
      const speed = s.speed ?? 0;
      if (d > desired + 1) { s.x += nx * speed * dt; s.y += ny * speed * dt; }
      else if (d < desired - 1) { s.x -= nx * speed * dt; s.y -= ny * speed * dt; }
      s.cooldownLeft -= dt;
      if (d <= range && s.cooldownLeft <= 0 && (s.fireRate ?? 0) > 0) {
        s.cooldownLeft = s.fireRate!;
        enqueueEnemyShot(run, {
          x: s.x, y: s.y, dx: nx, dy: ny,
          speed: shotSpeed, range, radius: bulletRadius,
          damage: s.damage, castId: s.castId, casterId: s.casterId, fromCut: true,
        });
      }
    } else if (archetype === 'melee') {
      const contact = s.radius + heroRadius;
      const desired = Math.max(0, contact - 1);
      const speed = s.speed ?? 0;
      if (d > desired) { s.x += nx * speed * dt; s.y += ny * speed * dt; }
      s.contactLeft = (s.contactLeft ?? 0) - dt;
      if (d <= contact && s.contactLeft <= 0) {
        s.contactLeft = run.bossSummonTuning?.contactInterval ?? 0;
        queueHeroHit(run, s.damage, 'boss_summon', 0, s.castId);
      }
    } else if ((s.fireRate ?? 0) > 0) {
      // A turret with a weapon fires from where it stands; cut turrets without one stay silent.
      s.cooldownLeft -= dt;
      const range = s.range ?? 0;
      if (d <= range && s.cooldownLeft <= 0) {
        s.cooldownLeft = s.fireRate!;
        enqueueEnemyShot(run, {
          x: s.x, y: s.y, dx: nx, dy: ny,
          speed: shotSpeed, range, radius: bulletRadius,
          // A turret's shots carry their own cast tag, so they never hold the BOSS's own track.
          damage: s.damage, castId: s.ownMove ? `${s.castId}:turret` : s.castId, casterId: s.casterId, fromCut: !s.ownMove,
        });
      }
    }
    // Immobile turrets keep their landing spot. The world is unbounded, so no absolute clamp.
    body.x = s.x;
    body.y = s.y;
  }
}

/** Cleanup: HP only flows body → summon; a dead body removes its summon without rewards. */
export function syncHostileSummons(run: Run): void {
  for (let i = run.summons.length - 1; i >= 0; i--) {
    const s = run.summons[i]!;
    if (!s.fromCut) continue;
    const body = proxyOf(run, s.id);
    if (!body) { run.summons.splice(i, 1); continue; }
    s.hp = body.hp;
    if (body.hp <= 0) removeSummon(run, s);
  }
  // Orphan bodies (summon already gone) never linger in the crowd.
  for (let i = run.enemies.enemies.length - 1; i >= 0; i--) {
    const e = run.enemies.enemies[i]!;
    if (!isAttachment(e)) continue;
    if (!run.summons.some(s => s.id === e.proxyOf)) {
      run.enemies.enemies[i] = run.enemies.enemies[run.enemies.enemies.length - 1]!;
      run.enemies.enemies.pop();
    }
  }
}

/** Same-step removal of everything a dead caster owns (KTD10). */
export function purgeCasterArtifacts(run: Run, casterId: number): void {
  run.boss.warnings = run.boss.warnings.filter(w => w.casterId !== casterId);
  run.enemies.eliteWarnings = run.enemies.eliteWarnings.filter(w => w.casterId !== casterId);
  if (run.pendingSpawns) run.pendingSpawns = run.pendingSpawns.filter(req => req.casterId !== casterId);
  run.pendingEnemyShots = run.pendingEnemyShots.filter(req => req.casterId !== casterId);
  run.enemyShots = run.enemyShots.filter(shot => shot.casterId !== casterId);
  run.zones = run.zones.filter(zone => zone.casterId !== casterId);
  for (let i = run.summons.length - 1; i >= 0; i--) if (run.summons[i]!.casterId === casterId) removeSummon(run, run.summons[i]!);
  clearDashes(run, casterId);
  if (run.boss.dashRewarns) run.boss.dashRewarns = run.boss.dashRewarns.filter(r => r.casterId !== casterId);
  clearTriggerWindows(run, casterId);
  clearOwnActions(run, casterId);
  if (run.debuffs) run.debuffs = run.debuffs.filter(d => d.casterId !== casterId);
}

/** Floor transition and victory: no hostile artifact may cross the boundary. */
export function clearHostileArtifacts(run: Run): void {
  run.enemyShots.length = 0;
  run.pendingEnemyShots.length = 0;
  run.bullets.length = 0;
  run.pendingShots.length = 0;
  if (run.pendingSpawns) run.pendingSpawns = run.pendingSpawns.filter(req => req.owner === 'hero');
  run.zones.length = 0;
  for (let i = run.summons.length - 1; i >= 0; i--) if (run.summons[i]!.fromCut) removeSummon(run, run.summons[i]!);
  run.boss.warnings = [];
  clearDashes(run);
  if (run.boss.dashRewarns) run.boss.dashRewarns = [];
  clearTriggerWindows(run);
  clearOwnActions(run);
  clearDebuffs(run);
  run.enemies.eliteWarnings.length = 0;
}
