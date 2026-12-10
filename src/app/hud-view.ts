// Pure HUD mapping: reads the authoritative run and hands the DOM layer plain values.
// It never writes gameplay state, so tests can feed a real stepRun result straight in.
import type { Card, UiText } from '../content';
import { damageBreakdown, bossDef, bossEnemy, type CardReadout, type DamageBreakdown, type DebuffKind, type MerchantState, type ReadoutMetric, type Run } from '../game';
import { debuffShape } from '../render';
import type { ShapeName } from '../core';
import type { HudView } from '../ui';
import { mmss } from './report';

/** Stable chip order, so a debuff keeps its HUD slot while it lives. */
const DEBUFF_ORDER: readonly DebuffKind[] = ['slow', 'vulnerable', 'attackSlow', 'pull'];

/** How many entries one pause-summary line shows before it wraps to a second. */
const SUMMARY_PER_LINE = 3;
/** Beyond two lines the summary collapses to "等 N 张" so it stays above the buttons. */
const SUMMARY_LIMIT = SUMMARY_PER_LINE * 2;

function formatValue(value: number, unit: ReadoutMetric['unit']): string {
  const shown = unit === 'percent' ? value * 100 : value;
  return String(Math.round(shown * 100) / 100);
}

function metricText(metric: ReadoutMetric, labels: UiText): string {
  const total = metric.key.endsWith('#total');
  const base = total ? metric.key.slice(0, -'#total'.length) : metric.key;
  const name = labels.metrics[base] ?? base;
  const title = total ? `${name}（${labels.suffixes.total}）` : name;
  if (metric.unit === 'flag') return title;
  return `${title} ${formatValue(metric.value, metric.unit)}${labels.units[metric.unit] ?? ''}`;
}

/** The merchant edge arrow's label (P2-1): the countdown only reads meaningfully while
 *  he is stalling, so the walk-in says so instead of showing a dead 00:00. */
export function merchantPointerText(phase: MerchantState['phase'], countdown: number): string {
  return phase === 'arriving' ? '商人赶来中' : `商人 ${mmss(countdown)}`;
}

/**
 * The tooltip body for one held card: live metric lines, two per row, with every
 * word resolved from `data/ui_text.json` (plan U3/KTD3).
 */
export function slotLines(readout: CardReadout, labels: UiText): string[] {
  const parts = readout.metrics.map(metric => metricText(metric, labels));
  const lines: string[] = [];
  for (let i = 0; i < parts.length; i += 2) lines.push(parts.slice(i, i + 2).join(' · '));
  return lines;
}

/** The BOSS plate: name, health share, cut strip and the critical banner countdown. */
export function bossPlate(run: Run, cuts: readonly ShapeName[]): HudView['boss'] {
  const foe = bossEnemy(run), def = bossDef(run);
  if (!foe || !def) return undefined;
  const active = run.boss.tracks.cut.activeCastId;
  const warning = active ? run.boss.warnings.find(w => w.castId === active && w.track === 'cut') : undefined;
  const cardId = warning?.move.cast?.cardId;
  const castIndex = cardId ? run.cards.sealed.indexOf(cardId) : -1;
  return {
    name: def.name,
    hp: Math.max(0, foe.hp / run.boss.maxHp),
    note: run.cards.sealed.length ? `带着你剪掉的 ${run.cards.sealed.length} 张卡` : '',
    cuts,
    castIndex,
    noticeLeft: run.boss.noticeLeft,
  };
}

/** The four debuff chips shown above the life card: kind, shape and exact time left. */
export function hudDebuffs(run: Run): HudView['debuffs'] {
  const maxTime = run.debuffTuning?.maxSeconds ?? 0;
  const live = run.debuffs ?? [];
  return DEBUFF_ORDER
    .map(kind => live.find(d => d.kind === kind))
    .filter((d): d is NonNullable<typeof d> => d !== undefined)
    .map(d => ({ kind: d.kind, shape: debuffShape(d.kind), timeLeft: d.timeLeft, maxTime }));
}

/** The pause sheet's build summary, one line per row (plan U5). */
export interface PauseSummary {
  attack: string;
  support: string;
  sealed: string;
  topDamage: string;
}

function clip(entries: readonly string[]): string {
  if (entries.length === 0) return '暂无';
  if (entries.length <= SUMMARY_LIMIT) {
    const lines: string[] = [];
    for (let i = 0; i < entries.length; i += SUMMARY_PER_LINE) lines.push(entries.slice(i, i + SUMMARY_PER_LINE).join('、'));
    return lines.join('\n');
  }
  return `${entries.slice(0, SUMMARY_PER_LINE).join('、')} 等 ${entries.length} 张`;
}

/**
 * Attack cards, support cards, cut cards and the run's top damage card, clipped
 * so a full loadout plus many seals still fits above the sheet buttons.
 */
export function pauseSummary(run: Run, cards: readonly Card[], breakdown: DamageBreakdown = damageBreakdown(run)): PauseSummary {
  const held = (slot: 'attack' | 'support'): string[] => run.cardStates
    .filter(s => s.card.slot === slot && !run.cards.sealed.includes(s.card.id))
    .map(s => `${s.card.name} Lv${s.level + 1}`);
  const sealed = run.cards.sealed.map(id => cards.find(c => c.id === id)?.name ?? id);
  const top = breakdown.rows.find(row => row.cardId);
  const topName = top?.cardId ? cards.find(c => c.id === top.cardId)?.name ?? top.cardId : null;
  return {
    attack: clip(held('attack')),
    support: clip(held('support')),
    sealed: clip(sealed),
    topDamage: top && topName ? `${topName} · ${Math.round(top.share * 100)}%` : '暂无',
  };
}
