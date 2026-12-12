// The single settlement point for compiled cut actions (KTD6/KTD10). It never reads a card
// id: the tagged action plus the cast-time snapshot decides what happens.
import type { HazardShapeData } from '../combat/hazard';
import type { Run } from '../world/run';
import type { EnemyInstance } from '../enemies/runtime';
import { currentLayer } from '../world/run';
import { moveDamageScale } from '../difficulty';
import { enqueueEnemyShot } from '../enemies/ai';
import { enqueueSpawn } from '../combat/spawns';
import { applyDebuff, type DebuffKind } from '../combat/debuffs';
import { isInside } from '../combat/hazard';
import { EVT_HAZARD_IMPACT } from '../combat/events';
import { queueHeroHit } from '../combat/hero';
import { startDash } from './dash';
import { openTriggerWindow } from './windows';
import { settledDamage, settledDashWidth, settledSummonHp } from './cut-math';
import { fanOffset, type CutCast } from './cutmoves';

/** Everything a cast froze when its warning began. */
export interface CutContext {
  castId: string;
  casterId: number;
  caster: EnemyInstance;
  origin: { x: number; y: number };
  /** The hero position captured when the warning started. */
  target: { x: number; y: number };
  /** The warning's preview geometry (circles/lines), reused for settlement. */
  hazards: readonly HazardShapeData[];
  /** Remaining dash segments for a chained dash. */
  dashLeft?: number;
}

const DEBUFF_KIND: Record<'slowDebuff' | 'vulnerableDebuff' | 'attackSlowDebuff' | 'pullDebuff', DebuffKind> = {
  slowDebuff: 'slow',
  vulnerableDebuff: 'vulnerable',
  attackSlowDebuff: 'attackSlow',
  pullDebuff: 'pull',
};

function heroInsideAny(run: Run, hazards: readonly HazardShapeData[]): boolean {
  return hazards.some(h => isInside(h, run.player.x, run.player.y));
}

function layerDamage(run: Run): number {
  return moveDamageScale(run);
}

/** Settles one compiled cut when its warning expires. */
export function resolveCutAction(run: Run, cast: CutCast, ctx: CutContext): void {
  const a = cast.action;
  switch (a.kind) {
    case 'projectile': {
      const base = Math.atan2(ctx.target.y - ctx.origin.y, ctx.target.x - ctx.origin.x);
      for (let i = 0; i < a.count; i++) {
        const angle = base + fanOffset(i, a.count) * a.fanStep;
        enqueueEnemyShot(run, {
          x: ctx.origin.x, y: ctx.origin.y,
          dx: Math.cos(angle), dy: Math.sin(angle),
          speed: a.speed, range: a.range, radius: a.radius,
          damage: settledDamage(a.damage, layerDamage(run)),
          castId: ctx.castId, casterId: ctx.casterId, fromCut: true,
        });
      }
      return;
    }
    case 'dash': {
      startDash(run, {
        castId: ctx.castId, casterId: ctx.casterId, body: ctx.caster,
        dirX: ctx.target.x - ctx.origin.x, dirY: ctx.target.y - ctx.origin.y,
        distance: a.distance, speed: a.speed,
        // The corridor is drawn and judged with the caster's body edge included (KTD11).
        halfWidth: settledDashWidth(a.halfWidth, ctx.caster.radius).halfWidth,
        damage: settledDamage(a.damage, layerDamage(run)),
        segments: ctx.dashLeft ?? a.count, warning: cast.warning, cast,
      });
      return;
    }
    case 'burst': {
      if (heroInsideAny(run, ctx.hazards)) {
        const dmg = settledDamage(a.damage, layerDamage(run));
        queueHeroHit(run, dmg, 'boss_cut', 0, ctx.castId);
        run.events.push(EVT_HAZARD_IMPACT, run.player.x, run.player.y, Math.round(dmg));
      }
      return;
    }
    case 'zone': {
      for (const h of ctx.hazards) {
        if (h.shape !== 'circle') continue;
        enqueueSpawn(run, {
          kind: 'zone', owner: 'boss', cardId: cast.cardId, source: 0,
          x: h.cx, y: h.cy, radius: h.radius,
          damage: settledDamage(a.damage, layerDamage(run)),
          tickInterval: a.tickInterval,
          duration: a.duration,
          castId: ctx.castId, casterId: ctx.casterId,
        });
      }
      return;
    }
    case 'debuff': {
      // The wide circle carries the debuff; a scratch the card never had has its own small
      // strike (the second shape), and a card with real damage hits the whole circle (KTD7).
      const [area, strike] = ctx.hazards;
      if (!area || area.shape !== 'circle') return;
      const struck = a.chip ? strike : area;
      if (a.damage > 0 && struck && isInside(struck, run.player.x, run.player.y)) {
        const dmg = settledDamage(a.damage, layerDamage(run));
        queueHeroHit(run, dmg, 'boss_cut', 0, ctx.castId);
        run.events.push(EVT_HAZARD_IMPACT, run.player.x, run.player.y, Math.round(dmg));
      }
      if (isInside(area, run.player.x, run.player.y)) applyDebuff(run, DEBUFF_KIND[a.field], a.amount, a.duration, area.cx, area.cy, area.radius, ctx.casterId);
      return;
    }
    case 'trigger': {
      const strike = ctx.hazards[1];
      if (strike && a.strike > 0 && isInside(strike, run.player.x, run.player.y)) {
        const dmg = settledDamage(a.strike, layerDamage(run));
        queueHeroHit(run, dmg, 'boss_cut', 0, ctx.castId);
        run.events.push(EVT_HAZARD_IMPACT, run.player.x, run.player.y, Math.round(dmg));
      }
      openTriggerWindow(run, cast, ctx.castId, ctx.casterId, ctx.caster, ctx.origin, settledDamage(a.damage, layerDamage(run)));
      return;
    }
    case 'summon': {
      const tune = run.bossSummonTuning;
      const radius = run.summonTuning?.defaultRadius ?? 0;
      for (const h of ctx.hazards) {
        if (h.shape !== 'circle') continue;
        enqueueSpawn(run, {
          kind: 'summon', owner: 'boss', cardId: cast.cardId, source: 0,
          x: h.cx, y: h.cy, facing: Math.atan2(run.player.y - h.cy, run.player.x - h.cx),
          hp: settledSummonHp(a.hp, tune?.hpByLayer ?? [], run.layerIndex), radius, maxTime: a.life,
          damage: settledDamage(a.damage, layerDamage(run)), speed: a.speed, armor: 0,
          row: {}, archetype: a.archetype, fireRate: a.fireRate, range: a.range,
          castId: ctx.castId, casterId: ctx.casterId,
        });
      }
    }
  }
}
