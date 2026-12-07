// Conditional trigger windows opened after a cut warning (KTD8/R11). Every payout and
// punishment is per-window once, and gold from one card is capped per battle.
import type { Run } from '../world/run';
import type { TriggerField } from '../../content';
import type { EnemyInstance } from '../enemies/runtime';
import { queueHeroHit } from '../combat/hero';
import type { CutCast } from './cutmoves';

/** One open trigger window; its circle stays where the warning left it (retaliate follows the caster). */
export interface TriggerWindow {
  castId: string;
  casterId: number;
  cardId: string;
  condition: TriggerField;
  caster: EnemyInstance;
  x: number;
  y: number;
  radius: number;
  timeLeft: number;
  damage: number;
  threshold: number;
  bountyMin: number;
  bountyMax: number;
  chestOffset: number;
  chestRadius: number;
  bountyGold: number;
  accumulated: number;
  openedKills: number;
  lastCasterHp: number;
  fired: boolean;
  /** Wager expiry grace: the expiry frame's own kills land in Cleanup, one step later. */
  expired?: boolean;
  chestX: number;
  chestY: number;
}

/** Opens a trigger window for a resolved trigger cast. The window sits on the frozen warning
 *  origin, so its drawn circle and the settlement area are the same place (KTD8).
 *  `damage` is already scaled by the layer multiplier. */
export function openTriggerWindow(
  run: Run, cast: CutCast, castId: string, casterId: number, caster: EnemyInstance,
  origin: { x: number; y: number }, damage: number,
): void {
  if (cast.action.kind !== 'trigger') return;
  const a = cast.action;
  const toward = Math.atan2(run.player.y - origin.y, run.player.x - origin.x);
  const dirX = Number.isFinite(toward) ? Math.cos(toward) : 1;
  const dirY = Number.isFinite(toward) ? Math.sin(toward) : 0;
  // The world is unbounded; the chest sits relative to the warning, never on a field edge.
  const chestX = origin.x + dirX * a.chestOffset;
  const chestY = origin.y + dirY * a.chestOffset;
  (run.boss.windows ??= []).push({
    castId, casterId, cardId: cast.cardId, condition: a.condition,
    caster, x: origin.x, y: origin.y, radius: a.radius,
    timeLeft: a.duration, damage, threshold: a.threshold,
    bountyMin: a.bountyMin, bountyMax: a.bountyMax,
    chestOffset: a.chestOffset, chestRadius: a.chestRadius, bountyGold: a.bountyGold,
    accumulated: 0, openedKills: run.kills, lastCasterHp: caster.hp, fired: false,
    chestX, chestY,
  });
}

/** Pays at most `maxPayouts` rewards per card across one battle. */
function pay(run: Run, cardId: string, amount: number): void {
  if (amount <= 0) return;
  const cap = run.triggerTuning?.maxPayouts ?? 0;
  const paid = run.triggerPayouts?.[cardId] ?? 0;
  if (paid >= cap) return;
  run.triggerPayouts ??= {};
  run.triggerPayouts[cardId] = paid + 1;
  run.gold += Math.floor(amount);
}

/** Consume phase: evaluates each window once, follows the caster, and drops expired ones. */
export function stepTriggerWindows(run: Run, dt: number): void {
  const list = run.boss.windows;
  if (!list || list.length === 0) return;
  const heroRadius = run.combat?.heroRadius ?? 0;
  const stillSpeed = run.triggerTuning?.stillSpeed ?? 0;
  const movingSpeed = run.triggerTuning?.movingSpeed ?? 0;
  const heroSpeed = Math.hypot(run.player.vx, run.player.vy);
  for (let i = list.length - 1; i >= 0; i--) {
    const w = list[i]!;
    w.timeLeft -= dt;
    if (w.condition === 'counterOnDamage') {
      w.x = w.caster.x; w.y = w.caster.y;
      const inside = Math.hypot(run.player.x - w.x, run.player.y - w.y) <= w.radius + heroRadius;
      if (!w.fired && w.caster.hp < w.lastCasterHp) {
        w.fired = true;
        if (inside) queueHeroHit(run, w.damage, 'boss_retaliate', 0, w.castId);
      }
      w.lastCasterHp = w.caster.hp;
    } else {
      const inside = Math.hypot(run.player.x - w.x, run.player.y - w.y) <= w.radius + heroRadius;
      if (w.condition === 'punishStillFor') {
        if (inside && heroSpeed < stillSpeed) w.accumulated += dt;
        if (!w.fired && w.accumulated >= w.threshold) { w.fired = true; queueHeroHit(run, w.damage, 'boss_trigger', 0, w.castId); }
      } else if (w.condition === 'punishMoveFor') {
        if (inside && heroSpeed > movingSpeed) w.accumulated += dt;
        if (!w.fired && w.accumulated >= w.threshold) { w.fired = true; queueHeroHit(run, w.damage, 'boss_trigger', 0, w.castId); }
      } else if (w.condition === 'wagerKills') {
        if (!w.fired && run.kills - w.openedKills >= w.threshold) {
          w.fired = true;
          const span = Math.max(0, w.bountyMax - w.bountyMin);
          pay(run, w.cardId, w.bountyMin + Math.floor(run.rng() * (span + 1)));
        }
        if (w.timeLeft <= 1e-9 && !w.fired) {
          // Kills settle in Cleanup after this Consume pass, so the expiry frame's own kill
          // must still count: wait one step before judging the wager a failure (KTD8).
          if (!w.expired) { w.expired = true; continue; }
          if (inside) queueHeroHit(run, w.damage, 'boss_trigger', 0, w.castId);
        }
      } else if (w.condition === 'chestOffset') {
        if (!w.fired && Math.hypot(run.player.x - w.chestX, run.player.y - w.chestY) <= w.chestRadius + heroRadius) {
          w.fired = true;
          pay(run, w.cardId, w.bountyGold);
        }
      }
    }
    if (w.timeLeft <= 1e-9) {
      list[i] = list[list.length - 1]!;
      list.pop();
    }
  }
}

/** Drops every window, or only those owned by one caster. */
export function clearTriggerWindows(run: Run, casterId?: number): void {
  const list = run.boss.windows;
  if (!list) return;
  if (casterId === undefined) { list.length = 0; return; }
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i]!.casterId !== casterId) continue;
    list[i] = list[list.length - 1]!;
    list.pop();
  }
}
