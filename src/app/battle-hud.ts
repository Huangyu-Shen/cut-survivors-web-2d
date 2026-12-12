// Everything drawn over a running battle in the DOM, from the run: the HUD's
// values and the damage ranking down the left. The game and the stress page
// both use it, so the measured screen is the played one.
import { STATS_VIEW, UI_TEXT, allCards, cutMark, type CutMark } from '../content';
import type { DamagePanelMode } from '../core';
import { cardReadout, currentLayer, xpFor, type Run } from '../game';
import { makeDamageFloat, wantsPointer, type FaceMark, type HudView, type SlotView } from '../ui';
import { damageStats, makeDamageSampler, makeSteadyOrder, type SourceStat } from './damage-view';
import { bossPlate, hudDebuffs, merchantPointerText, slotLines } from './hud-view';
import { mmss } from './report';

const NUMBER = new Intl.NumberFormat('en-US');
const CARDS_BY_ID = new Map(allCards().map(card => [card.id, card]));

/** A card's name, or the table's word for the bomb and other unbound sources. */
export function damageSourceName(row: { key: string; cardId?: string }): string {
  if (row.cardId) return CARDS_BY_ID.get(row.cardId)?.name ?? row.cardId;
  if (row.key === 'bomb') return UI_TEXT.sources.bomb ?? 'bomb';
  return UI_TEXT.sources.other ?? row.key;
}

/** A source's icon: its card's cut mark, or a plain shape. */
export function damageSourceFace(row: { cardId?: string }): FaceMark {
  return row.cardId ? { kind: 'card', mark: cutMark(row.cardId) } : { kind: 'shape', shape: 'plus' };
}

/** One mark per affix the BOSS learned: the move's name on the icon of the card it was cut from. */
export function cutMarks(run: Run): CutMark[] {
  return run.taken.map(({ affixId, cardId }) => {
    const mark = cutMark(cardId);
    return { ...mark, id: affixId, name: run.affixTable.find(a => a.id === affixId)?.move ?? mark.name };
  });
}

/** The merchant's announcement countdown, for the fixed note under the clock. */
function merchantNote(run: Run): string | undefined {
  const m = run.merchant;
  return m.phase === 'announcing' ? `商人 ${mmss(m.countdown)}` : undefined;
}

/**
 * An arrow toward the merchant only while he is outside the screen (Area F
 * U5/KTD6): while he is announced he has no spot yet, so the countdown lives
 * on the note under the clock and the arrow never points at a stale one.
 */
function pointers(run: Run): NonNullable<HudView['pointers']> {
  const out: { angle: number; text: string; color: 'blue' | 'gold' }[] = [];
  const toward = (to: { x: number; y: number }) => Math.atan2(to.y - run.player.y, to.x - run.player.x);
  const m = run.merchant;
  if ((m.phase === 'arriving' || m.phase === 'present') && wantsPointer(m, run.player)) {
    out.push({ angle: toward(m), text: merchantPointerText(m.phase, m.countdown), color: 'gold' });
  }
  const gate = run.boss.portal;
  if (gate && wantsPointer(gate, run.player)) out.push({ angle: toward(gate), text: '传送门', color: 'blue' });
  return out;
}

/** The held cards of one kind, as the HUD shows them: face text first, then live numbers. */
function slots(run: Run, kind: 'attack' | 'support'): SlotView[] {
  return run.cardStates.filter(s => s.card.slot === kind).map(s => {
    const readout = cardReadout(run, s);
    return {
      name: s.card.name,
      level: s.level + 1,
      mark: cutMark(s.card.id),
      sealed: run.cards.sealed.includes(s.card.id),
      lines: [s.card.text, ...slotLines(readout, UI_TEXT), ...(s.affixes ?? []).map(a => `＋${a.name}：${a.text}`)],
      affixes: (s.affixes ?? []).map(a => ({ name: a.name, short: a.short })),
      cooldown: readout.cooldown,
    };
  });
}

/** Progress inside the current level, 0 to 1. */
function xpFraction(run: Run): number {
  const from = xpFor(run, run.level), to = xpFor(run, run.level + 1);
  return to > from ? Math.max(0, Math.min(1, (run.xp - from) / (to - from))) : 0;
}

/** The HUD's values for this moment of the run. */
export function battleHudView(run: Run): HudView {
  const p = run.player;
  return {
    clock: mmss(Math.floor(run.t)),
    layerName: currentLayer(run).name,
    level: run.level,
    xp: xpFraction(run),
    hp: p.hp, maxHp: p.maxHp, shield: p.shield,
    gold: run.gold, scraps: run.scraps.length,
    attack: slots(run, 'attack'), support: slots(run, 'support'), pointers: pointers(run),
    boss: bossPlate(run, cutMarks(run)), debuffs: hudDebuffs(run), merchantNote: merchantNote(run),
  };
}

/** The damage ranking: sample after every step, update when drawing. */
export function createDamageHud(parent: Element) {
  const looks = STATS_VIEW.panel;
  const panel = makeDamageFloat(parent, looks);
  const sampler = makeDamageSampler(STATS_VIEW.recent_seconds);
  let order = makeSteadyOrder(looks.swap_share);
  let due = 0, shownMode: DamagePanelMode | undefined, shownOpacity = -1;
  const widths: Record<DamagePanelMode, number> = {
    icons: looks.width_icons, names: looks.width_names, values: looks.width_values, hidden: 0,
  };
  return {
    sample: (run: Run): void => sampler.sample(run),
    /** Everything the detailed page lists, in true order. */
    stats: (run: Run): SourceStat[] => damageStats(run, sampler, CARDS_BY_ID),
    /** Refreshes a few times a game second; a changed style or opacity shows at once. */
    update(run: Run, mode: DamagePanelMode, opacity: number): void {
      if (run.t < due && mode === shownMode && opacity === shownOpacity) return;
      due = run.t + looks.refresh_seconds;
      shownMode = mode;
      shownOpacity = opacity;
      const stats = mode === 'hidden' ? [] : order(damageStats(run, sampler, CARDS_BY_ID));
      const top = Math.max(0, ...stats.map(stat => stat.share));
      const rows = stats.map(stat => ({
        key: stat.key,
        name: damageSourceName(stat),
        face: damageSourceFace(stat),
        share: stat.share,
        length: top > 0 ? stat.share / top : 0,
        value: NUMBER.format(Math.round(stat.effective)),
        sealed: stat.sealed,
        ...(stat.mark ? { mark: stat.mark } : {}),
      }));
      panel.update({ mode, opacity, rows });
    },
    /** How far from the left edge the panel reaches; 0 when it shows nothing. */
    reach: (mode: DamagePanelMode): number => mode === 'hidden' ? 0 : looks.x + widths[mode],
    reset(): void {
      sampler.reset();
      order = makeSteadyOrder(looks.swap_share);
      due = 0;
      shownMode = undefined;
    },
  };
}
