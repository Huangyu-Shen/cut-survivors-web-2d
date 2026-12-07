// Four capped hero debuffs produced by cut cards (KTD7/R10). Same family never stacks:
// the stronger amplitude and the longer remaining time win, never a sum.
import type { Run } from '../world/run';

export type DebuffKind = 'slow' | 'vulnerable' | 'attackSlow' | 'pull';

/** One live debuff; `cx/cy/radius` are only meaningful for pull. */
export interface ActiveDebuff {
  kind: DebuffKind;
  amount: number;
  timeLeft: number;
  cx?: number;
  cy?: number;
  radius?: number;
  /** The caster whose death purges this debuff. */
  casterId?: number;
}

function capFor(run: Run, kind: DebuffKind): number {
  const tune = run.debuffTuning;
  if (!tune) return 0;
  switch (kind) {
    case 'slow': return tune.slowCap;
    case 'vulnerable': return tune.vulnerableCap;
    case 'attackSlow': return tune.attackSlowCap;
    case 'pull': return tune.pullCap;
  }
}

/** Applies (or refreshes) one debuff, clamped to its cap and the max duration. */
export function applyDebuff(run: Run, kind: DebuffKind, amount: number, duration: number, cx?: number, cy?: number, radius?: number, casterId?: number): void {
  const tune = run.debuffTuning;
  if (!tune || !Number.isFinite(amount) || amount <= 0 || !Number.isFinite(duration) || duration <= 0) return;
  const capped = Math.min(amount, capFor(run, kind));
  const seconds = Math.min(duration, tune.maxSeconds);
  const list = run.debuffs ?? (run.debuffs = []);
  const existing = list.find(d => d.kind === kind);
  if (existing) {
    if (capped >= existing.amount && kind === 'pull') {
      existing.cx = cx; existing.cy = cy; existing.radius = radius;
    }
    existing.amount = Math.max(existing.amount, capped);
    existing.timeLeft = Math.max(existing.timeLeft, seconds);
    existing.casterId = casterId ?? existing.casterId;
    return;
  }
  list.push({ kind, amount: capped, timeLeft: seconds, cx, cy, radius, casterId });
}

/** Move phase: ages every debuff and drops expired ones. */
export function tickDebuffs(run: Run, dt: number): void {
  const list = run.debuffs;
  if (!list || list.length === 0) return;
  for (let i = list.length - 1; i >= 0; i--) {
    const d = list[i]!;
    d.timeLeft -= dt;
    if (d.timeLeft <= 1e-9) {
      list[i] = list[list.length - 1]!;
      list.pop();
    }
  }
}

export function clearDebuffs(run: Run): void {
  if (run.debuffs) run.debuffs.length = 0;
}

function amountOf(run: Run, kind: DebuffKind): number {
  let best = 0;
  for (const d of run.debuffs ?? []) if (d.kind === kind) best = Math.max(best, d.amount);
  return best;
}

/** Movement speed after slow, without ever rewriting `player.speed`. */
export function heroMoveSpeed(run: Run): number {
  return Math.max(0, run.player.speed * (1 - amountOf(run, 'slow')));
}

/** The clock-rate multiplier for non-economy weapons (attack slows make it smaller). */
export function heroAttackClockScale(run: Run): number {
  return 1 - amountOf(run, 'attackSlow');
}

/** Incoming-damage multiplier from vulnerability (applied before shield/armor). */
export function heroDamageTakenMultiplier(run: Run): number {
  return 1 + amountOf(run, 'vulnerable');
}

/** Strongest inward pull, or null. */
export function heroPull(run: Run): ActiveDebuff | null {
  let best: ActiveDebuff | null = null;
  for (const d of run.debuffs ?? []) {
    if (d.kind !== 'pull') continue;
    if (!best || d.amount > best.amount) best = d;
  }
  return best;
}

/** Move phase: drags the hero toward the pull centre without ever crossing it. */
export function applyPull(run: Run, dt: number): void {
  const pull = heroPull(run);
  if (!pull || pull.cx === undefined || pull.cy === undefined) return;
  const dx = pull.cx - run.player.x, dy = pull.cy - run.player.y;
  const d = Math.hypot(dx, dy);
  if (d <= 1e-9) return;
  const step = Math.min(pull.amount * dt, d);
  run.player.x += (dx / d) * step;
  run.player.y += (dy / d) * step;
}

/**
 * Move phase: every warned collapse drags the hero inward while its warning is up.
 * Reuses the same "never cross the centre" rule as debuff pulls; a hero standing outside
 * the announced reach is not touched.
 */
export function applyWarningPulls(run: Run, dt: number): void {
  for (const w of run.boss.warnings) {
    const pull = w.pull;
    if (!pull || pull.strength <= 0) continue;
    const dx = pull.cx - run.player.x, dy = pull.cy - run.player.y;
    const d = Math.hypot(dx, dy);
    if (d <= 1e-9 || d > pull.radius) continue;
    const step = Math.min(pull.strength * dt, d);
    run.player.x += (dx / d) * step;
    run.player.y += (dy / d) * step;
  }
}
