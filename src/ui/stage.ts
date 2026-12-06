import { el } from './paper';

/** The 1600×900 layer over the battle canvas, scaled to fit the window. */
export function makeStage(parent: HTMLElement): { root: HTMLDivElement; destroy(): void } {
  const frame = el('ui-frame', parent), root = el('ui-stage', frame);
  const fit = () => { root.style.scale = String(Math.min(frame.clientWidth / 1600, frame.clientHeight / 900)); };
  const watcher = new ResizeObserver(fit);
  watcher.observe(frame);
  fit();
  return { root, destroy() { watcher.disconnect(); frame.remove(); } };
}
