import { entityLook } from './looks.mjs';

const SCRAPS_PER_DEATH = 5;
const SCRAP_CAP = 240;
const BLAST_SEC = 0.45;

/**
 * Create transient visual effects state (cut presentation, paper scraps, blasts, sparks, shake).
 */
export function createVfxState() {
  return {
    cutAnim: null,
    hitSparks: [],
    scraps: [],
    blasts: [],
    heading: null,
    firstSeen: new WeakMap(),
    shakeTimeLeft: 0,
    shakeIntensity: 0,
  };
}

/**
 * Trigger radial hit sparks at world coordinates.
 */
export function triggerHitSpark(vfx, x, y, color = '#201B17') {
  if (vfx.hitSparks.length > 80) return;
  vfx.hitSparks.push({ x, y, color, elapsed: 0, duration: 0.18 });
}

/**
 * Drain the simulation's effect events: kills scatter paper scraps, explosions flash a cut-out blast star.
 */
export function consumeFxEvents(vfx, queue, random = Math.random) {
  if (!queue) return;
  const between = (a, b) => a + random() * (b - a);
  for (const ev of queue) {
    if (ev.kind === 'blast') {
      vfx.blasts.push({ x: ev.x, y: ev.y, radius: ev.radius, age: 0, life: BLAST_SEC });
      continue;
    }
    const color = entityLook('enemy', ev).layers[0].color;
    for (let i = 0; i < SCRAPS_PER_DEATH && vfx.scraps.length < SCRAP_CAP; i++) {
      const dir = between(0, Math.PI * 2);
      const speed = between(70, 250);
      vfx.scraps.push({
        x: ev.x, y: ev.y, vx: Math.cos(dir) * speed, vy: Math.sin(dir) * speed,
        angle: between(0, Math.PI * 2), spin: between(-9, 9), size: between(4, 10),
        age: 0, life: between(0.4, 0.75), color,
      });
    }
  }
  queue.length = 0;
}

/**
 * Add camera shake pulse if screen shake and reduced-motion settings allow it.
 */
export function triggerScreenShake(vfx, intensity = 5, duration = 0.15, { shakeEnabled = true, reducedMotion = false } = {}) {
  if (!shakeEnabled || reducedMotion) return;
  vfx.shakeIntensity = Math.max(vfx.shakeIntensity, intensity);
  vfx.shakeTimeLeft = Math.max(vfx.shakeTimeLeft, duration);
}

/**
 * Advance all unscaled visual effects and prune finished items.
 */
export function stepVfx(vfx, unscaledDt) {
  if (!(unscaledDt > 0)) return;
  const dt = Math.min(unscaledDt, 0.05);

  if (vfx.cutAnim) {
    vfx.cutAnim.elapsedSec += dt;
    if (vfx.cutAnim.elapsedSec >= vfx.cutAnim.durationSec) {
      vfx.cutAnim = null;
    }
  }

  vfx.hitSparks = vfx.hitSparks.filter((sp) => {
    sp.elapsed += dt;
    return sp.elapsed < sp.duration;
  });

  const drag = Math.pow(0.93, dt * 60);
  vfx.scraps = vfx.scraps.filter((f) => {
    f.age += dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.vx *= drag;
    f.vy *= drag;
    f.angle += f.spin * dt;
    return f.age < f.life;
  });
  vfx.blasts = vfx.blasts.filter((q) => {
    q.age += dt;
    return q.age < q.life;
  });

  if (vfx.shakeTimeLeft > 0) {
    vfx.shakeTimeLeft = Math.max(0, vfx.shakeTimeLeft - dt);
    if (vfx.shakeTimeLeft === 0) vfx.shakeIntensity = 0;
  }
}
