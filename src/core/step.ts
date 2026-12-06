/** Simulation step in seconds: motion is per second, never per frame. */
export const STEP = 1 / 60;

/** The longest frame that is caught up on, in seconds: a stall never fast-forwards the game. */
const MAX_FRAME = 0.25;

/**
 * Turns uneven frame times into a whole number of fixed steps, keeping the rest
 * for the next frame.
 *
 * @example
 * const advance = makeFixedStep(() => world.update(STEP));
 * advance(frameSeconds); // runs the update 0 or more times
 */
export function makeFixedStep(run: () => void): (seconds: number) => void {
  let left = 0;
  return seconds => {
    left += Math.min(seconds, MAX_FRAME);
    while (left >= STEP) { run(); left -= STEP; }
  };
}
