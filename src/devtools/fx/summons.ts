// The summon preview (Area D plan KTD15): eleven rows by three kinds of column on one
// sheet of paper, drawn by the same figures the battle uses and driven only by
// synthetic SummonInstance values. Open /fx.html?view=summons under npm run dev.
// Add &crowd=full to spread the faded horde behind every row.
import { ENEMIES, RENDER_LOOKS } from '../../content';
import type { SummonInstance } from '../../game';
import { FIGURES, makeBatch, makeFigurePool, makeLabel, makeSummonBaker, paintBatchAtlas, type FxStage } from '../../render';

/** Where the sheet's columns and rows sit, in logical pixels of the 1600×900 canvas. */
const LAYOUT = { labelX: 16, staticX: 250, stateX: 400, stateStep: 150, enemyX: 760, top: 70, rowStep: 66, headY: 24, captionDrop: 30, crowdTop: 790, crowdCount: 320, crowdMargin: 24 } as const;
/** 1 / p and 1 / p² for the plastic number p, the steps that scatter the faded horde evenly. */
const PLASTIC_X = 0.7548776662466927, PLASTIC_Y = 0.5698402909980532;

/** A state column: its caption and the fields it changes on top of a plain summon, given the preview clock. */
interface Shown {
  label: string;
  state: (t: number) => Partial<SummonInstance>;
}

/** A cooldown that counts down and starts over every `period` seconds, so every restart reads as a fresh kick. */
const saw = (t: number, period: number): number => period - (t % period);
/** The hop of a rabbit as the rules make it: the height of a sine and the cooldown restarting each landing. */
const HOP = 60, HOP_PERIOD = Math.PI / 2;

/** Which states each card shows; the first column of every row is its plain ally figure. */
const STATES: Readonly<Record<string, readonly Shown[]>> = {
  w_drone: [{ label: '移动', state: () => ({ speed: 200 }) }],
  w_turret: [{ label: '开火', state: t => ({ cooldownLeft: saw(t, 1.2) }) }],
  s_bull: [
    { label: '下蹲', state: () => ({ row: { chargeInterval: 2.5 }, cooldownLeft: 0.5, speed: 120 }) },
    { label: '冲锋', state: () => ({ phase: 'charge', speed: 420 }) },
  ],
  s_duck: [{ label: '啄击', state: t => ({ cooldownLeft: saw(t, 1), speed: 200 }) }],
  s_firefly: [{ label: '子体', state: () => ({ splitDone: true, speed: 220 }) }],
  s_mistletoe: [{ label: '抽打', state: t => ({ cooldownLeft: saw(t, 1.4) }) }],
  s_imp: [{ label: '低剩余', state: t => ({ timeLeft: 1.2 * (1 - ((t % 3) / 3)), maxTime: 4, speed: 180 }) }],
  s_hopper: [
    { label: '升空', state: t => ({ phase: 'hop', hopZ: HOP * Math.abs(Math.sin(t * 2)), cooldownLeft: saw(t, HOP_PERIOD), row: { hopHeight: HOP }, speed: 160 }) },
  ],
  s_boar: [{ label: '喷霜', state: t => ({ cooldownLeft: saw(t, 1.6) }) }],
  s_hero: [{ label: '挥剑', state: t => ({ cooldownLeft: saw(t, 1.3), speed: 240 }) }],
  s_cerberus: [
    { label: '吐火', state: t => ({ cooldownLeft: saw(t, 1.1) }) },
    { label: '四首', state: () => ({ row: { headCount: 4 } }) },
  ],
};

/** A synthetic summon standing still at (x, y), facing the way the figures face (+x), with the fields a pose reads. */
export function previewSummon(kind: string, id: number, x: number, y: number, over: Partial<SummonInstance> = {}): SummonInstance {
  return {
    id, kind, cardId: kind, source: 0, x, y, facing: 0, hp: 1, maxHp: 1, radius: 12,
    timeLeft: 1, maxTime: 1, cooldownLeft: 0, damage: 0, ...over,
  };
}

/** What the end-to-end check reads from the page. */
export interface PreviewReport {
  /** Card ids in row order. */
  rows: readonly string[];
  /** Figures drawn per column kind. */
  ally: number;
  states: number;
  enemy: number;
  /** Crowd particles behind the sheet. */
  crowd: number;
}

declare global {
  interface Window {
    summonPreview?: PreviewReport;
  }
}

/** Lays out the eleven rows and starts animating them on the stage's frame loop. */
export function runSummonPreview(stage: FxStage): PreviewReport {
  const ids = Object.keys(FIGURES), pool = makeFigurePool(makeSummonBaker(stage.bake), stage.layers.actors);
  const text = (value: string, x: number, y: number, size = 14): void => {
    stage.layers.actors.addChild(makeLabel(value, x, y, size));
  };
  text('我方静态', LAYOUT.staticX - 28, LAYOUT.headY);
  text('我方状态', LAYOUT.stateX - 28, LAYOUT.headY);
  text('敌方静态（红纸）', LAYOUT.enemyX - 40, LAYOUT.headY);

  const placed: { summon: SummonInstance; shown?: Shown }[] = [];
  let next = 1, ally = 0, states = 0, enemy = 0;
  ids.forEach((kind, row) => {
    const y = LAYOUT.top + row * LAYOUT.rowStep;
    text(kind, LAYOUT.labelX, y - 8);
    placed.push({ summon: previewSummon(kind, next++, LAYOUT.staticX, y) });
    ally++;
    (STATES[kind] ?? []).forEach((shown, col) => {
      const x = LAYOUT.stateX + col * LAYOUT.stateStep;
      text(shown.label, x - 18, y + LAYOUT.captionDrop, 11);
      placed.push({ summon: previewSummon(kind, next++, x, y), shown });
      states++;
    });
    if (FIGURES[kind]!.hostile) {
      placed.push({ summon: previewSummon(kind, next++, LAYOUT.enemyX, y, { fromCut: true }) });
      enemy++;
    }
  });

  // The faded horde: a strip under the sheet, or the whole page with &crowd=full.
  const full = new URLSearchParams(location.search).get('crowd') === 'full';
  const atlas = paintBatchAtlas(Math.max(1, Math.min(stage.resolution(), RENDER_LOOKS.crowd.atlas_max_scale)), RENDER_LOOKS, ENEMIES.filter(def => def.eliteKind === undefined));
  const batch = makeBatch(atlas, { crowd: LAYOUT.crowdCount, loot: 1, foeShots: 1 }, stage.layers, stage.layers.actors);
  batch.loot.parkFrom(0);
  batch.foeShots.parkFrom(0);
  const kinds = [...atlas.crowd.values()], width = 1600 - LAYOUT.crowdMargin * 2, top = full ? 0 : LAYOUT.crowdTop, height = 900 - top;
  for (let i = 0; i < LAYOUT.crowdCount; i++) {
    const frames = kinds[i % kinds.length]!, particle = batch.crowd.all[i]!;
    particle.texture = frames.normal[i % frames.normal.length]!;
    // Two irrational steps (the plastic number's reciprocal powers) spread the points evenly with no lattice lines.
    particle.x = LAYOUT.crowdMargin + ((i * PLASTIC_X) % 1) * width;
    particle.y = top + ((i * PLASTIC_Y) % 1) * height;
  }
  batch.crowd.parkFrom(LAYOUT.crowdCount);

  let t = 0;
  stage.onFrame(dt => {
    t += dt;
    pool.begin();
    for (const { summon, shown } of placed) {
      if (shown) Object.assign(summon, { cooldownLeft: 0, phase: undefined, hopZ: undefined, splitDone: undefined, speed: undefined, row: undefined, timeLeft: 1, maxTime: 1 }, shown.state(t));
      const figure = pool.acquire(summon);
      figure.view.position.set(summon.x, summon.y);
      figure.update(summon, t);
    }
    pool.end();
  });
  const report: PreviewReport = { rows: ids, ally, states, enemy, crowd: LAYOUT.crowdCount };
  window.summonPreview = report;
  stage.start();
  return report;
}
