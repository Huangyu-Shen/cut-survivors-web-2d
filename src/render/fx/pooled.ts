// Effects are drawn from graphics made once at startup. This counts anything that
// appeared later, so a test can hold a long fight to zero new shapes (R6).
import type { Container } from 'pixi.js';

/** Call after filling the containers; the result is how many children are newer than that. */
export function watchCreated(...containers: Container[]): () => number {
  const born = new Set(containers.flatMap(c => c.children));
  return () => containers.reduce((n, c) => n + c.children.filter(child => !born.has(child)).length, 0);
}
