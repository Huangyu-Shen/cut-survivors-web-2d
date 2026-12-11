// The codex's view model: turns the collection and the content tables into the
// tabs the interface draws. Pure, so the collection rules are testable without a DOM.
import {
  SCHOOLS, UI_TEXT, cutMark, type BossDef, type Card, type Layer, type UiText,
} from '../content';
import { READOUT_FIELD_COVERAGE, READOUT_METRIC_UNITS, bossDef, type Run } from '../game';
import type { CodexEntry, CodexTab } from '../ui';
import { SCHOOL, bossLine } from './offers';

/** The eighth tab; the seven card schools come first (plan KTD12). */
export const BOSS_TAB = 'BOSS 机制';

/** How many level-row numbers one codex card shows; two keep every level on one line. */
const LEVEL_METRICS = 2;

/** Which cards and BOSSES a run has met: held or cut cards, and the BOSS once the door opens. */
export function seenFromRun(run: Run): { cards: string[]; bosses: string[] } {
  const cards = [...new Set([...run.cardStates.map(state => state.card.id), ...run.cards.sealed])];
  const def = run.phase === 'boss' ? bossDef(run) : undefined;
  return { cards, bosses: def ? [def.id] : [] };
}

/** Row fields whose shared readout key differs; a codex level row shows the card's own wait. */
const ROW_UNITS: Readonly<Record<string, string>> = { cooldown: 'seconds' };

/** "伤害 10 · 冷却 1.1 秒", reading both labels and units from the word table. */
function metricText(key: string, value: number, labels: UiText): string {
  const name = labels.metrics[key] ?? key;
  const unit = ROW_UNITS[key] ?? READOUT_METRIC_UNITS[key] ?? 'count';
  if (unit === 'flag') return name;
  const shown = unit === 'percent' ? Math.round(value * 10000) / 100 : Math.round(value * 100) / 100;
  return `${name} ${shown}${labels.units[unit] ?? ''}`;
}

/** The two headline metric keys of a card, in the order its template reads them. */
function levelKeys(card: Card, labels: UiText): string[] {
  return READOUT_FIELD_COVERAGE[card.template]
    .filter(key => (labels.metrics[key] ?? '') !== '' && card.levels.some(row => typeof row[key] === 'number'))
    .slice(0, LEVEL_METRICS);
}

/** One row per authored level, e.g. Lv1 / 伤害 10 · 冷却 1.1 秒. */
function levelRows(card: Card, labels: UiText): (readonly [string, string])[] {
  const keys = levelKeys(card, labels);
  return card.levels.map((row, i) => {
    const text = keys.map(key => metricText(key, row[key]!, labels)).join(' · ');
    return [`Lv${i + 1}`, text] as const;
  });
}

function cardEntry(card: Card, seen: boolean, labels: UiText): CodexEntry {
  const kind = `${card.slot === 'attack' ? '攻击' : '辅助'} · ${SCHOOL[card.school] ?? card.school}`
    + ` · ${labels.templates[card.template] ?? card.template}`;
  return {
    name: seen ? card.name : '',
    // A locked card keeps a plain paper face: no icon, no name in the DOM (plan U11).
    face: seen ? ({ kind: 'card', mark: cutMark(card.id) } as const) : ({ kind: 'shape', shape: 'diamond' } as const),
    seen,
    kind: seen ? kind : '',
    core: seen ? card.text : '',
    rows: seen ? levelRows(card, labels) : [],
    note: seen ? bossLine(card) : '',
    noteTitle: '若剪掉 · BOSS 会',
  };
}

/** Every move id any of the BOSS's lists can fire, in list order and without repeats. */
function moveIds(def: BossDef): string[] {
  return [...new Set([
    ...def.moves.map(move => move.id),
    ...def.critical.entry.map(move => move.id),
    ...def.critical.moves.map(move => move.id),
  ])];
}

/** The short name a move carries in the data. */
function moveName(def: BossDef, id: string): string {
  return [...def.moves, ...def.critical.entry, ...def.critical.moves].find(move => move.id === id)?.name ?? id;
}

function bossEntry(def: BossDef, layers: readonly Layer[], seen: boolean): CodexEntry {
  const layer = layers.find(item => item.id === def.layer)?.name ?? def.layer;
  return {
    name: seen ? def.name : '',
    face: { kind: 'shape', shape: 'boss' },
    seen,
    kind: seen ? `所属层 · ${layer}` : '',
    core: seen ? def.codex.summary : '',
    rows: seen ? moveIds(def).map(id => [moveName(def, id), def.codex.moves[id]!] as const) : [],
    stacked: true,
    note: seen ? `${Math.round(def.critical.threshold * 100)}%：${def.codex.critical}` : '',
    noteTitle: '临界变化',
  };
}

/** Everything the codex screen needs to build its eight tabs. */
export interface CodexData {
  cards: readonly Card[];
  bosses: readonly BossDef[];
  layers: readonly Layer[];
  seenCards: readonly string[];
  seenBosses: readonly string[];
  labels?: UiText;
}

/** The seven schools plus the BOSS tab; locked entries carry no name or detail. */
export function codexTabs(data: CodexData): CodexTab[] {
  const labels = data.labels ?? UI_TEXT;
  const seenCards = new Set(data.seenCards);
  const seenBosses = new Set(data.seenBosses);
  const tabs: CodexTab[] = SCHOOLS
    .map(school => ({
      name: SCHOOL[school] ?? school,
      entries: data.cards.filter(card => card.school === school).map(card => cardEntry(card, seenCards.has(card.id), labels)),
    }))
    .filter(tab => tab.entries.length > 0);
  tabs.push({
    name: BOSS_TAB,
    entries: data.bosses.map(def => bossEntry(def, data.layers, seenBosses.has(def.id))),
  });
  return tabs;
}
