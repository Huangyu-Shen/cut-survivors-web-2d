// Cut cards become BOSS attacks (rules: a cut card goes to the BOSS). Each card's BOSS
// version (prototype + numbers) is drawn as warned hazards, so the player sees and dodges it.
// A second card of the same behaviour is weaker (prototype attenuation, KTD6).
import type { Card, CutMoveTuning } from '../../content';
import type { HazardShapeData } from '../combat/hazard';
import type { BossMove } from './boss1';

interface Point { x: number; y: number }

const num = (v: number | undefined, fallback: number): number => (v !== undefined && Number.isFinite(v) && v > 0 ? v : fallback);

/** The hazards one cut card puts down: shapes depend on its behaviour, sizes on its numbers. */
function shapes(card: Card, tune: CutMoveTuning, cx: number, cy: number, target: Point, rng: () => number): HazardShapeData[] {
  const p = card.boss.params, count = Math.max(1, Math.round(num(p.count, 1)));
  const radius = num(p.radius, tune.defaultRadius), toward = Math.atan2(target.y - cy, target.x - cx);
  const scattered = (centre: Point): HazardShapeData[] => Array.from({ length: count }, (_, i): HazardShapeData => {
    const a = rng() * Math.PI * 2, d = i === 0 ? 0 : rng() * tune.scatter;
    return { shape: 'circle', cx: centre.x + Math.cos(a) * d, cy: centre.y + Math.sin(a) * d, radius };
  });
  const line = (angle: number, length: number): HazardShapeData => ({
    shape: 'line', x1: cx, y1: cy, x2: cx + Math.cos(angle) * length, y2: cy + Math.sin(angle) * length, halfWidth: tune.lineHalfWidth,
  });
  switch (card.boss.prototype) {
    case 'projectile': {
      const length = Math.min(tune.lineMax, num((p.speed ?? 0) * (p.life ?? 0), tune.defaultRange));
      return Array.from({ length: count }, (_, i) => line(toward + (i - (count - 1) / 2) * tune.fanStep, length));
    }
    case 'dash': return [line(toward, Math.min(tune.lineMax, num(p.range, tune.defaultRange)))];
    case 'aoe': case 'zone': return scattered(target);
    case 'debuff': return [{ shape: 'circle', cx: target.x, cy: target.y, radius }];
    case 'trigger': return [{ shape: 'circle', cx, cy, radius }];
    case 'summon': return scattered({ x: cx, y: cy });
  }
}

/**
 * The BOSS's moves from the cards the player cut, in cut order and no more than the
 * tuning allows. `damage` is the card's own BOSS-side number, weakened for repeats.
 */
export function cutMoves(sealed: readonly string[], table: readonly Card[], tune: CutMoveTuning): BossMove[] {
  const seen = new Map<string, number>();
  const moves: BossMove[] = [];
  for (const id of sealed.slice(0, tune.maxCuts)) {
    const card = table.find(c => c.id === id);
    if (!card) continue;
    const before = seen.get(card.boss.prototype) ?? 0;
    seen.set(card.boss.prototype, before + 1);
    const weaker = Math.max(tune.decayFloor, tune.decay ** before);
    const damage = card.boss.params.damage;
    moves.push({
      id: `cut:${card.id}`,
      warning: card.boss.params.warning!,
      cooldown: card.boss.params.cooldown!,
      ...(damage === undefined ? {} : { damage: damage * weaker }),
      hazards: (cx, cy, rng, target) => shapes(card, tune, cx, cy, target, rng),
    });
  }
  return moves;
}
