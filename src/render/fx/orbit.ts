// Where the hero's orbiting blades are, read from the orbit cards' own state so the
// drawn ring is the ring the rules hit with (cards/orbit.ts), breathing included.

/** The part of a held card this reads; game's CardState fits it. */
export interface OrbitState {
  card: { template: string; levels: readonly Readonly<Record<string, number>>[] };
  level: number;
  source: number;
  angle?: number;
  clock?: number;
}

/** One ring of blades around the hero. */
export interface OrbitRing { count: number; radius: number; angle: number; /** The card slot the ring belongs to, for its look colour. */ source: number }

/** The ring of the held orbit card with the most blades, or null when there is none. */
export function orbitRing(states: readonly OrbitState[]): OrbitRing | null {
  let best: OrbitRing | null = null;
  for (const s of states) {
    if (s.card.template !== 'orbit') continue;
    const row = s.card.levels[s.level];
    const count = row?.count, base = row?.distance ?? row?.radius;
    if (!row || !count || !base) continue;
    let radius = base;
    if (row.period) {
      const phase = ((s.clock ?? 0) % row.period) / row.period, half = phase < 0.5 ? phase * 2 : (1 - phase) * 2;
      radius = base * (1 - half * (1 - (row.inner ?? 1)));
    }
    if (!best || count > best.count) best = { count, radius, angle: s.angle ?? 0, source: s.source };
  }
  return best;
}
