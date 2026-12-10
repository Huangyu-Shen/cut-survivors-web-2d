// The table-paper curtain behind the sheets (Area F U3). One sheet sliding off
// while the next slides on used to flash the battle canvas through the gap; the
// curtain fades in behind the first sheet and stays up until the modal chain is
// over, so every swap happens over plain table paper. On the way out it fades in
// the same 380ms window as the last paper's slide-down (P2-2): the sheets resolve
// their picks as that slide starts, so the caller's setHeld(false) lands on the
// paper's exit and the battle is revealed with it, never covered after it.
import { TABLE, at, el, grain } from './paper';

export interface Curtain {
  /** Held: the battle is covered. Not held: the curtain fades away and clicks pass. */
  setHeld(held: boolean): void;
}

/** Makes the curtain for one UI stage; put it between the battle and the sheets. */
export function createCurtain(stage: HTMLElement): Curtain {
  // Sized like a sheet (3400×2250 around the 1600×900 stage), so it covers the
  // window even where the scaled stage letterboxes.
  const node = at(el('curtain', stage), -900, -450, 3400, 2250);
  node.style.background = `${grain()}, ${TABLE}`;
  return {
    setHeld(held) {
      node.classList.toggle('held', held);
    },
  };
}
