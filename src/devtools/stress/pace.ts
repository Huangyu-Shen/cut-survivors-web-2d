// Caps drawing at a number of frames a second on screens that refresh faster.

/** How early a refresh may come and still be taken: under half a 240 Hz refresh. */
const EARLY_MS = 1.8;

/**
 * A function that says, for each screen refresh at time now (milliseconds),
 * whether a frame should be drawn.
 *
 * @example
 * const due = makePacer(60);
 * requestAnimationFrame(function loop(now) { if (due(now)) frame(); requestAnimationFrame(loop); });
 */
export function makePacer(perSecond: number): (now: number) => boolean {
  const gap = 1000 / perSecond;
  let next = -Infinity;
  return now => {
    if (now < next - EARLY_MS) return false;
    // After a stall, count on from now instead of drawing the missed frames.
    next = now - next > gap ? now + gap : next + gap;
    return true;
  };
}
