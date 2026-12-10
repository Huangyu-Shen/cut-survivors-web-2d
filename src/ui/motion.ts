// The interface's movements, so every screen moves the same way. All of them end
// at once when the system asks for reduced motion.
export const EASE = { out: 'cubic-bezier(.22,1,.36,1)', back: 'cubic-bezier(.34,1.56,.64,1)', inOut: 'cubic-bezier(.65,0,.35,1)' };

const still = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Runs keyframes and resolves when they end; the last frame stays. */
export function move(node: Element, frames: Keyframe[], ms: number, easing = EASE.out, delay = 0): Promise<unknown> {
  return node.animate(frames, { duration: still() ? 1 : ms, delay: still() ? 0 : delay, easing, fill: 'both' }).finished;
}

/** A piece laid down on the table from a little above. */
export const lay = (node: Element, delay = 0) => move(node, [{ opacity: 0, transform: 'translateY(46px) rotate(2.5deg) scale(1.04)' }, { opacity: 1, transform: 'none' }], 420, EASE.back, delay);
/** A strip that drops in from the top edge. */
export const dropIn = (node: Element, delay = 0) => move(node, [{ transform: 'translateY(-260px)' }, { transform: 'none' }], 520, EASE.back, delay);
/** Something slapped onto the table: large, then flat. */
export const slap = (node: Element, delay = 0) => move(node, [{ opacity: 0, transform: 'scale(1.9) rotate(-7deg)' }, { opacity: 1, transform: 'none' }], 260, EASE.inOut, delay);
/** A short jolt. */
export const jolt = (node: Element, by = 10) => move(node, [0, 1, -0.8, 0.6, -0.3, 0].map(k => ({ translate: `${k * by}px ${-k * by * 0.6}px` })), 300, 'linear');
/** A whole screen slid up over the battle, and back down. */
export const slideUp = (node: Element) => move(node, [{ transform: 'translateY(1370px)' }, { transform: 'none' }], 460);

/** The paper currently leaving; the next sheet may only arrive once it is gone,
 *  so two screens are never in the DOM at once (P2-2 keeps exits resolving early). */
let leaving: Promise<unknown> = Promise.resolve();

export function slideDown(node: Element): Promise<unknown> {
  const end = move(node, [{ transform: 'none' }, { transform: 'translateY(1370px)' }], 380, EASE.inOut);
  leaving = end.then(() => undefined, () => undefined);
  return end;
}

/** Resolves once no paper is still leaving, so the next screen can arrive. */
export function whenPapersClear(): Promise<void> {
  return leaving.then(() => undefined);
}
