// Turns one step's events (run.events) and kills (run.killEvents) into the looks:
// numbers, slashes, bolts, blasts, blocks, impacts and collapses. It only calls
// the effects it is given, so it runs without a canvas.
import { BLUE, CARD, GOLD, INK, ORANGE, RED, type Events } from '../../core';
import {
  EVT_BLOCK, EVT_BOSS_DEATH, EVT_BURST, EVT_CRIT, EVT_CUT, EVT_DODGE, EVT_EXPLOSION, EVT_HAZARD_IMPACT, EVT_HERO_HURT, EVT_HIT, EVT_KILL,
  EVT_MARK_BURST, EVT_PICKUP, EVT_SHIELD_BREAK, type KillEvent,
} from '../../game';
import { ENEMY, RENDER_LOOKS, type EffectLooks } from '../../content';
import type { Attacks } from './attacks';
import type { Bursts, ImpactTones } from './bursts';
import type { Camera } from './camera';
import type { Numbers } from './numbers';

/** The effects the events drive. */
export interface EventSinks {
  attacks: Pick<Attacks, 'slash' | 'pulse' | 'bolt' | 'blast' | 'block' | 'markBurst'>;
  /** Scraps the player causes, drawn below the hero and the enemy warnings. */
  scraps: Pick<Bursts, 'shred' | 'impact'>;
  /** Enemy impacts and the big moments (elite or BOSS coming apart), drawn above the hero. */
  bursts: Pick<Bursts, 'shred' | 'impact' | 'collapse'>;
  camera: Pick<Camera, 'shake'>;
  numbers: Pick<Numbers, 'add'>;
}

/** What the events need to know about the table. */
export interface EventContext {
  hero: { x: number; y: number };
  /** Living elites and the BOSS, to tell a hit on them from a hit on the crowd. */
  elites: readonly { x: number; y: number; radius: number }[];
  /** Radius of an enemy kind (or of the BOSS) for its collapse. */
  radiusOf(kind: string, boss: boolean): number;
  /** Paper colour of an enemy kind. */
  colorOf(kind: string): string;
  looks: Pick<EffectLooks, 'crit_slashes' | 'impact_min_radius'>;
}

/** Looks sizes: how big the hero's block ring, a hazard strike and a bomb pickup's blast are drawn. */
export const EVENT_LOOK = { blockRing: 46, impact: 112, blast: 420, cutPulse: 180, critReach: 70, markBurst: 64 } as const;

/** The enemy's impact papers: danger colours only the enemy side may wear. */
export const ENEMY_IMPACT: ImpactTones = { edge: ENEMY.warning, core: CARD, scraps: [ENEMY.warning, ENEMY.shot_core, CARD] };

/** The same star in the player's own colour. */
export const friendlyImpact = (color: string): ImpactTones => ({ edge: color, core: CARD, scraps: [color, CARD, RED] });

/** Draws everything the step's events and kills call for. */
export function dispatchEvents(events: Events, kills: readonly KillEvent[], sinks: EventSinks, ctx: EventContext): void {
  const { attacks, scraps, bursts, camera, numbers } = sinks, { hero } = ctx;
  const onElite = (x: number, y: number): { x: number; y: number } | undefined => ctx.elites.find(e => Math.hypot(e.x - x, e.y - y) <= e.radius + 16);
  let slashes = 0, bossDown = false;
  for (let i = 0; i < events.length; i++) {
    const x = events.x[i]!, y = events.y[i]!, value = events.value[i]!;
    switch (events.kind[i]) {
      case EVT_HIT:
        numbers.add(x, y, value, onElite(x, y) ? 'elite' : 'hit');
        break;
      case EVT_CRIT: {
        const target = onElite(x, y);
        numbers.add(x, y, value, 'crit');
        if (slashes++ < ctx.looks.crit_slashes) attacks.slash(x, y, Math.atan2(y - hero.y, x - hero.x), 1.3, EVENT_LOOK.critReach, GOLD);
        if (target && slashes <= ctx.looks.crit_slashes) attacks.bolt([[hero.x, hero.y], [x, y]], GOLD);
        break;
      }
      case EVT_KILL:
        break; // each kill's scraps come from the kill list below, which knows the kind
      case EVT_BOSS_DEATH:
        bossDown = true;
        bursts.collapse(x, y, ctx.radiusOf('', true));
        bursts.shred(x, y, ctx.colorOf(''), 60);
        camera.shake(1);
        break;
      case EVT_BLOCK:
        attacks.block(hero.x, hero.y, EVENT_LOOK.blockRing);
        break;
      case EVT_SHIELD_BREAK:
        attacks.block(hero.x, hero.y, EVENT_LOOK.blockRing * 1.5);
        scraps.shred(hero.x, hero.y, BLUE, 16);
        camera.shake(0.3);
        break;
      case EVT_DODGE:
        numbers.add(x, y - RENDER_LOOKS.hero.number_lift, 0, 'dodge');
        break;
      case EVT_HERO_HURT:
        if (value > 0) numbers.add(x, y - RENDER_LOOKS.hero.number_lift, value, 'hurt');
        break;
      case EVT_HAZARD_IMPACT:
        bursts.impact(x, y, EVENT_LOOK.impact, ENEMY_IMPACT);
        camera.shake(0.35);
        break;
      case EVT_EXPLOSION:
        attacks.blast(x, y, EVENT_LOOK.blast);
        camera.shake(0.4);
        break;
      case EVT_BURST:
        // A fireball's own burst: value is the real radius the rules used.
        attacks.blast(x, y, value, ORANGE);
        scraps.impact(x, y, Math.max(ctx.looks.impact_min_radius, value), friendlyImpact(ORANGE));
        break;
      case EVT_MARK_BURST:
        attacks.markBurst(x, y, EVENT_LOOK.markBurst, RED);
        scraps.shred(x, y, RED, 12);
        camera.shake(0.2);
        break;
      case EVT_PICKUP:
        scraps.shred(x, y, GOLD, 5);
        break;
      case EVT_CUT:
        attacks.pulse(x, y, EVENT_LOOK.cutPulse, BLUE);
        scraps.shred(x, y, CARD, 20);
        scraps.shred(x, y, INK, 8);
        break;
      default:
        break;
    }
  }
  for (const kill of kills) {
    if (kill.isBoss) {
      // The BOSS-death event has already drawn this; a kill list without one still shatters.
      if (!bossDown) {
        bursts.collapse(kill.x, kill.y, ctx.radiusOf(kill.kind, true));
        bursts.shred(kill.x, kill.y, ctx.colorOf(kill.kind), 60);
        camera.shake(1);
      }
    } else if (kill.isElite) {
      bursts.collapse(kill.x, kill.y, ctx.radiusOf(kill.kind, false));
      bursts.shred(kill.x, kill.y, ctx.colorOf(kill.kind), 24);
      camera.shake(0.3);
    } else {
      scraps.shred(kill.x, kill.y, ctx.colorOf(kill.kind), 6);
    }
  }
}
