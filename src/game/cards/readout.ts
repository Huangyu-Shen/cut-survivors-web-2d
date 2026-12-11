// Live numeric readout for one held (or sealed) card (plan U2/KTD1–KTD2).
// Pure: it reads the same bonus/row/essence chain the settlement uses and never
// advances the RNG, mutates a CardState or pushes an event. Words are not here:
// metrics carry keys + numbers only, and the UI resolves labels from UI_TEXT.
import type { Row, Template } from '../../content';
import { heroAttackClockScale } from '../combat/debuffs';
import { essenceStatModifiers } from '../player/stats';
import { summonDamage } from '../summons/engine';
import type { Run } from '../world/run';
import { isPersistentArea } from './area';
import { currentBonuses, shotDamage, PASSIVE_ROW_BONUS, type Bonuses } from './bonuses';
import type { CardState } from './behaviour';
import { resolveRow, resonanceStacks } from './runtime';

/** Unit key resolved through `UI_TEXT.units`; `flag` means "show the label only". */
export type ReadoutUnit = 'damage' | 'seconds' | 'percent' | 'times' | 'count' | 'pixels' | 'gold' | 'degrees' | 'flag';

/** One displayed number: a data key, its live value and the unit word key. */
export interface ReadoutMetric {
  key: string;
  value: number;
  unit: ReadoutUnit;
}

/** Everything the HUD needs from one card, with no interface words inside. */
export interface CardReadout {
  cardId: string;
  template: Template;
  metrics: ReadoutMetric[];
  /** Summon cards only: real seconds until redeploy and the share still to wait. */
  cooldown?: { left: number; ratio: number };
}

/** Unit for every metric key the readout can emit (active templates + passive rows). */
export const READOUT_METRIC_UNITS: Readonly<Record<string, ReadoutUnit>> = {
  damage: 'damage',
  interval: 'seconds',
  count: 'count',
  range: 'pixels',
  speed: 'pixels',
  pierce: 'count',
  width: 'pixels',
  armorPen: 'percent',
  radius: 'pixels',
  duration: 'seconds',
  tick: 'seconds',
  arc: 'degrees',
  knockback: 'pixels',
  pull: 'pixels',
  slow: 'percent',
  slowDuration: 'seconds',
  shield: 'count',
  shieldCap: 'count',
  goldPerHit: 'gold',
  goldCap: 'gold',
  clearMax: 'count',
  blockCount: 'count',
  critChance: 'percent',
  critFactor: 'times',
  stackDamage: 'damage',
  stackMax: 'count',
  goldPercentDamage: 'percent',
  goldCost: 'gold',
  hitsPerCooldown: 'count',
  distance: 'pixels',
  inner: 'percent',
  hit_interval: 'seconds',
  period: 'seconds',
  burstFactor: 'times',
  redeploy: 'seconds',
  attackInterval: 'seconds',
  fireRate: 'seconds',
  chargeInterval: 'seconds',
  chargeSpeed: 'pixels',
  hopInterval: 'seconds',
  hopHeight: 'pixels',
  bulletSpeed: 'pixels',
  bulletCount: 'count',
  headCount: 'count',
  explosionRadius: 'pixels',
  slowPercent: 'percent',
  splitCount: 'count',
  moveSpeed: 'pixels',
  goldAmount: 'gold',
  goldInterval: 'seconds',
  goldPerSec: 'gold',
  killInterval: 'count',
  minGold: 'gold',
  maxGold: 'gold',
  moveThreshold: 'pixels',
  whenMoving: 'flag',
  whenStill: 'flag',
  inheritHp: 'count',
  inheritArmor: 'count',
  inheritSpeed: 'pixels',
  damageBonus: 'percent',
  cooldownReduction: 'percent',
  countBonus: 'count',
  radiusBonus: 'percent',
  projSpeedBonus: 'percent',
  critFactorBonus: 'percent',
  maxHpBonus: 'percent',
  armorBonus: 'count',
  maxShield: 'count',
  dodgeBonus: 'percent',
  speedBonus: 'percent',
  regenPerSec: 'percent',
  reviveCount: 'count',
  reviveHpPercent: 'percent',
  reviveInvulnSeconds: 'seconds',
  lifestealPercent: 'percent',
  invulnPeriod: 'seconds',
  invulnDuration: 'seconds',
  armorPenBonus: 'percent',
  resonanceBonus: 'percent',
  maxStacks: 'count',
  rangeBonus: 'percent',
  slowRadius: 'pixels',
  slowAmount: 'percent',
  summonDamageBonus: 'percent',
  durationBonus: 'percent',
  xpBonus: 'percent',
  goldBonus: 'percent',
  autoLevelUpChance: 'percent',
  enemiesPerSummon: 'count',
  summonCount: 'count',
  offerBonus: 'count',
};

/**
 * Row fields the HUD deliberately does not show, per template. The 87×5 guard
 * accepts a field when it is either displayed by the template's builder below
 * or listed here — so a new data field fails the guard until it is shown or
 * explicitly classified (plan U2/KTD2).
 */
export const READOUT_INTERNAL_FIELDS: Readonly<Record<Template, readonly string[]>> = {
  projectile: [
    'backward', 'homing', 'spread',
    // The return flight and the burst are mechanics the picture explains better
    // than a stat row: the card text names them (U16/U17).
    'returning', 'returnDamageScale', 'burstRadius', 'burstDamage', 'burnDamage', 'burnDuration', 'burnTick',
  ],
  area: ['shieldBreakThreshold', 'needsTarget'],
  melee: [],
  orbit: ['spin'],
  summon: ['pulse'],
  passive: [],
  trigger: [],
  economy: [],
};

/** Row fields each template reads into a metric (guard halves). */
export const READOUT_FIELD_COVERAGE: Readonly<Record<Template, readonly string[]>> = {
  projectile: ['damage', 'cooldown', 'count', 'speed', 'range', 'pierce', 'width', 'armorPen', 'critChance', 'critFactor'],
  area: ['damage', 'cooldown', 'radius', 'range', 'duration', 'tick', 'count', 'arc', 'knockback', 'pull', 'slow', 'slowDuration', 'shield', 'shieldCap', 'goldPerHit', 'goldCap', 'clearMax', 'blockCount'],
  melee: ['damage', 'cooldown', 'radius', 'arc', 'knockback', 'stackDamage', 'stackMax', 'goldPercentDamage', 'goldCost', 'hitsPerCooldown'],
  orbit: ['damage', 'count', 'radius', 'distance', 'hit_interval', 'period', 'inner', 'burstFactor'],
  summon: ['damage', 'count', 'duration', 'cooldown', 'attackInterval', 'fireRate', 'chargeInterval', 'chargeSpeed', 'bulletSpeed', 'bulletCount', 'headCount', 'explosionRadius', 'hopHeight', 'hopInterval', 'inheritPercent', 'moveSpeed', 'range', 'slowDuration', 'slowPercent', 'speed', 'splitCount'],
  passive: Object.keys(PASSIVE_ROW_BONUS),
  trigger: ['damage', 'cooldown', 'radius'],
  economy: ['goldAmount', 'goldInterval', 'goldPerSec', 'killInterval', 'minGold', 'maxGold', 'moveThreshold', 'whenMoving', 'whenStill'],
};

function metric(key: string, value: number): ReadoutMetric {
  return { key, value, unit: READOUT_METRIC_UNITS[key] ?? 'count' };
}

function push(out: ReadoutMetric[], row: Row, key: string, value: number | undefined = row[key]): void {
  if (value !== undefined) out.push(metric(key, value));
}

/** Real seconds a card-clock interval takes: wait × (1 − cooldown) ÷ attack clock. */
function seconds(run: Run, bonus: Bonuses, wait: number): number {
  const rate = (1 - bonus.cooldown) / Math.max(1e-6, heroAttackClockScale(run));
  return wait * rate;
}

/**
 * Live numbers for one card. `run.cardStates` supplies the shared bonuses and
 * resonance context; `state` is the card itself (sealed cards read the same way).
 */
export function cardReadout(run: Run, state: CardState): CardReadout {
  const bonus = currentBonuses(run);
  const row = resolveRow(state, bonus);
  const stacks = resonanceStacks(run.cardStates, bonus, state.card.school);
  const critBase = run.bulletTuning?.critBase ?? 1;
  const metrics: ReadoutMetric[] = [];
  switch (state.card.template) {
    case 'projectile': {
      push(metrics, row, 'damage', shotDamage(row.damage!, 'projectile', bonus, stacks, false, critBase));
      push(metrics, row, 'interval', seconds(run, bonus, row.cooldown!));
      push(metrics, row, 'count', (row.count ?? 0) + (state.extraNext ? 1 : 0));
      push(metrics, row, 'speed', (row.speed ?? 0) * (1 + bonus.projSpeed));
      push(metrics, row, 'range');
      push(metrics, row, 'pierce');
      push(metrics, row, 'width');
      // The row's own penetration stacks with p_focus exactly as routing.ts sums it,
      // under the same global cap, so the shown share is the one settlement uses.
      if (row.armorPen !== undefined) {
        const cap = run.combat?.armorPenCap ?? run.bulletTuning?.armorPenCap ?? 1;
        metrics.push(metric('armorPen', Math.min(cap, bonus.armorPen + row.armorPen)));
      }
      if (bonus.critChance > 0) metrics.push(metric('critChance', bonus.critChance));
      metrics.push(metric('critFactor', critBase + bonus.critFactor));
      break;
    }
    case 'area': {
      push(metrics, row, 'damage', shotDamage(row.damage!, 'area', bonus, stacks, false, critBase));
      push(metrics, row, 'interval', seconds(run, bonus, row.cooldown!));
      push(metrics, row, 'radius');
      push(metrics, row, 'range');
      if (row.shieldBreakThreshold === undefined) {
        // Only zones live long enough to have a duration or a tick; an instant burst
        // has neither, even when its data row carries duration/tick placeholders.
        if (isPersistentArea(row)) {
          if (row.duration !== undefined) push(metrics, row, 'duration', row.duration * (1 + bonus.durationBonus));
          if (row.arc !== undefined) {
            push(metrics, row, 'arc', row.arc * (180 / Math.PI));
            if ((row.count ?? 0) > 0 && row.duration !== undefined) {
              // A fan pulses count times across its duration (area.ts uses the same quotient).
              push(metrics, row, 'count');
              metrics.push(metric('tick', row.duration / row.count!));
            }
          } else {
            push(metrics, row, 'tick');
          }
        }
        push(metrics, row, 'knockback');
        push(metrics, row, 'pull');
        push(metrics, row, 'slow');
        push(metrics, row, 'slowDuration');
        push(metrics, row, 'shield');
        push(metrics, row, 'shieldCap');
        push(metrics, row, 'goldPerHit');
        push(metrics, row, 'goldCap');
        push(metrics, row, 'clearMax');
        push(metrics, row, 'blockCount');
      }
      break;
    }
    case 'melee': {
      push(metrics, row, 'damage', shotDamage(row.damage!, 'melee', bonus, stacks, false, critBase));
      push(metrics, row, 'interval', seconds(run, bonus, row.cooldown!));
      push(metrics, row, 'radius');
      if (row.arc !== undefined) push(metrics, row, 'arc', row.arc * (180 / Math.PI));
      push(metrics, row, 'knockback');
      if (row.stackDamage !== undefined) push(metrics, row, 'stackDamage', shotDamage(row.stackDamage, 'melee', bonus, stacks, false, critBase));
      push(metrics, row, 'stackMax');
      push(metrics, row, 'goldPercentDamage');
      push(metrics, row, 'goldCost');
      push(metrics, row, 'hitsPerCooldown');
      break;
    }
    case 'orbit': {
      push(metrics, row, 'damage', shotDamage(row.damage!, 'orbit', bonus, stacks, false, critBase));
      push(metrics, row, 'count');
      push(metrics, row, 'radius');
      push(metrics, row, 'distance');
      push(metrics, row, 'hit_interval', seconds(run, bonus, row.hit_interval!));
      if (row.period !== undefined) push(metrics, row, 'period', seconds(run, bonus, row.period));
      push(metrics, row, 'inner');
      push(metrics, row, 'burstFactor');
      break;
    }
    case 'trigger': {
      push(metrics, row, 'damage', shotDamage(row.damage ?? 0, 'trigger', bonus, stacks, false, critBase));
      push(metrics, row, 'interval', seconds(run, bonus, row.cooldown!));
      push(metrics, row, 'radius');
      break;
    }
    case 'economy': {
      const gold = 1 + bonus.goldBonus;
      if (row.goldPerSec !== undefined) push(metrics, row, 'goldPerSec', row.goldPerSec * gold);
      if (row.goldAmount !== undefined) push(metrics, row, 'goldAmount', row.goldAmount * gold);
      push(metrics, row, 'goldInterval');
      push(metrics, row, 'killInterval');
      if (row.minGold !== undefined) push(metrics, row, 'minGold', row.minGold * gold);
      if (row.maxGold !== undefined) push(metrics, row, 'maxGold', row.maxGold * gold);
      push(metrics, row, 'moveThreshold');
      if ((row.whenMoving ?? 0) > 0) metrics.push(metric('whenMoving', 1));
      if ((row.whenStill ?? 0) > 0) metrics.push(metric('whenStill', 1));
      break;
    }
    case 'summon': {
      push(metrics, row, 'damage', summonDamage(run, row.damage!, bonus));
      push(metrics, row, 'count');
      push(metrics, row, 'duration', row.duration! * (1 + bonus.durationBonus));
      push(metrics, row, 'redeploy', seconds(run, bonus, row.cooldown!));
      // Unit clocks run on raw step time: cooldown reduction never speeds them up.
      push(metrics, row, 'attackInterval');
      push(metrics, row, 'fireRate');
      push(metrics, row, 'chargeInterval');
      push(metrics, row, 'chargeSpeed');
      push(metrics, row, 'bulletSpeed');
      push(metrics, row, 'bulletCount');
      push(metrics, row, 'headCount');
      push(metrics, row, 'explosionRadius');
      push(metrics, row, 'hopHeight');
      push(metrics, row, 'hopInterval');
      push(metrics, row, 'range');
      // deploy.ts reads moveSpeed first, then speed, as the unit's ground speed;
      // both must read as 移速, never as projectile speed.
      if (row.moveSpeed !== undefined) push(metrics, row, 'moveSpeed');
      else if (row.speed !== undefined) metrics.push(metric('moveSpeed', row.speed));
      push(metrics, row, 'slowPercent');
      push(metrics, row, 'slowDuration');
      push(metrics, row, 'splitCount');
      if (row.inheritPercent !== undefined) {
        const share = row.inheritPercent;
        metrics.push(metric('inheritHp', run.player.maxHp * share));
        metrics.push(metric('inheritArmor', run.player.armor * share));
        metrics.push(metric('inheritSpeed', run.player.speed * share));
      }
      break;
    }
    case 'passive': {
      // Guard essence adds flat armour outside Bonuses; the total must match compileStats.
      const essenceArmor = essenceStatModifiers(run.essence, run.essenceTuning)
        .reduce((sum, mod) => sum + (mod.armor ?? 0), 0);
      for (const key of Object.keys(row)) {
        const field = PASSIVE_ROW_BONUS[key];
        if (!field) continue;
        metrics.push(metric(key, row[key]!));
        metrics.push(metric(`${key}#total`, bonus[field] + (field === 'armorBonus' ? essenceArmor : 0)));
      }
      break;
    }
  }
  const readout: CardReadout = { cardId: state.card.id, template: state.card.template, metrics };
  if (state.card.template === 'summon') {
    const total = state.redeployTotal ?? row.cooldown ?? 0;
    const left = state.redeployLeft ?? state.wait ?? 0;
    readout.cooldown = {
      left: left > 0 ? seconds(run, bonus, left) : 0,
      ratio: total > 0 ? Math.min(1, Math.max(0, left / total)) : 0,
    };
  }
  return readout;
}
