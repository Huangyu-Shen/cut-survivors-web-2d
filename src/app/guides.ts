// The low-interruption guide queue: one paper strip at a time, priority-ordered,
// shown only while the battle runs, and remembered once it has actually appeared.
import type { GuideId } from '../content';
import { bossDef, type Run } from '../game';

/** One configured guide line. */
export interface GuideNode {
  id: GuideId;
  /** Seconds the strip stays up. */
  seconds: number;
  text: string;
}

/** The guide nodes a run currently earns, plus the layer the caller should remember. */
export interface GuideBatch {
  readonly nodes: readonly GuideId[];
  readonly observedLayer: number;
}

/**
 * Which guide nodes the current run state earns. Pure: the caller owns the
 * once-per-run set and the strip. Layer hints are reported only on entry.
 */
export function guideNodesFor(run: Run, observedLayer: number, portalDistanceFactor: number): GuideBatch {
  const nodes: GuideId[] = [];
  let layer = observedLayer;
  if (run.layerIndex > observedLayer) {
    layer = run.layerIndex;
    if (run.layerIndex === 1) nodes.push('layer2');
    else if (run.layerIndex === 2) nodes.push('layer3');
  }
  if (run.telemetry.layerStats.find(stats => stats.layerIndex === run.layerIndex)?.frenzied) nodes.push('frenzy');
  const def = bossDef(run), gate = run.boss.portal;
  if (def && gate && run.phase === 'field') {
    const reach = def.portal.distance * portalDistanceFactor;
    if (Math.hypot(gate.x - run.player.x, gate.y - run.player.y) <= reach) nodes.push('portal');
  }
  if (run.merchant.phase === 'announcing' || run.merchant.phase === 'present') nodes.push('merchant');
  return { nodes, observedLayer: layer };
}

/** Lower shows first when several nodes are waiting (plan KTD13). */
export const GUIDE_PRIORITY: Readonly<Record<GuideId, number>> = {
  move: 1,
  upgrade: 2,
  cut: 2,
  frenzy: 2,
  layer3: 3,
  layer2: 3,
  portal: 4,
  merchant: 5,
};

export interface GuidesOptions {
  nodes: readonly GuideNode[];
  /** The ids already read; read fresh on every trigger, so a reset takes effect at once. */
  seen: () => readonly string[];
  /** Called only when a strip actually appears; queued nodes are not marked. */
  markSeen: (id: GuideId) => void;
  /** Seconds between two strips. */
  gapSeconds: number;
}

export interface Guides {
  /** Queues one node once; a seen, showing or already queued id is ignored. */
  trigger(id: GuideId): void;
  /** Advances by dt seconds; the app calls it only while the battle is running. */
  tick(dt: number): void;
  /** The node on screen, or null. */
  current(): GuideNode | null;
  /** Drops the queue and the strip (title, new run, reset). */
  clear(): void;
}

/**
 * @example
 * const guides = createGuides({ nodes, seen: () => prefs.seenGuides, markSeen, gapSeconds: 1.5 });
 * guides.trigger('move');
 */
export function createGuides(options: GuidesOptions): Guides {
  const nodes = new Map(options.nodes.map(node => [node.id, node]));
  let queue: GuideNode[] = [];
  let showing: GuideNode | null = null;
  let left = 0;
  let gap = 0;
  let order = 0;
  const ranks = new Map<GuideNode, number>();

  function pump(): void {
    if (showing || gap > 0 || queue.length === 0) return;
    queue.sort((a, b) => GUIDE_PRIORITY[a.id] - GUIDE_PRIORITY[b.id] || (ranks.get(a) ?? 0) - (ranks.get(b) ?? 0));
    showing = queue.shift()!;
    left = showing.seconds;
    options.markSeen(showing.id);
  }

  return {
    trigger(id) {
      if (options.seen().includes(id)) return;
      if (showing?.id === id || queue.some(node => node.id === id)) return;
      const node = nodes.get(id);
      if (!node) return;
      ranks.set(node, order++);
      queue.push(node);
      pump();
    },
    tick(dt) {
      if (!(dt > 0)) return;
      if (showing) {
        left -= dt;
        if (left > 0) return;
        showing = null;
        gap = options.gapSeconds;
        if (gap > 0) return;
      }
      if (gap > 0) {
        gap -= dt;
        if (gap > 0) return;
      }
      pump();
    },
    current: () => showing,
    clear() {
      queue = [];
      showing = null;
      left = 0;
      gap = 0;
      ranks.clear();
    },
  };
}
