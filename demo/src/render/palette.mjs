/**
 * Compute hue angle in degrees [0, 360) for a #RRGGBB hex string.
 */
export function hexHueDeg(hex) {
  const clean = String(hex).replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta === 0) return 0;

  let h = 0;
  if (max === r) h = ((g - b) / delta) % 6;
  else if (max === g) h = (b - r) / delta + 2;
  else h = (r - g) / delta + 4;

  const deg = h * 60;
  return deg < 0 ? deg + 360 : deg;
}

/**
 * Compute shortest angular distance [0, 180] between two hues in degrees.
 */
export function hueDistanceDeg(a, b) {
  const raw = Math.abs(a - b) % 360;
  return raw > 180 ? 360 - raw : raw;
}

/**
 * Verify hostile projectile hue stays >= minDeg away from gold pickup hue at startup.
 */
export function assertHueGuard(palette) {
  const minDeg = palette?.hueGuardMinDeg ?? 45;
  const hostileHue = hexHueDeg(palette.hostileProjectile);
  const goldHue = hexHueDeg(palette.gold);
  const diff = hueDistanceDeg(hostileHue, goldHue);
  if (diff < minDeg) {
    throw new Error(
      `Hostile projectile ${palette.hostileProjectile} hue diff vs gold ${palette.gold} is ${diff.toFixed(2)}deg (< ${minDeg}deg)`
    );
  }
  return diff;
}
