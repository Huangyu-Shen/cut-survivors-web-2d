// The affix table (plan U2): small behaviour changes a card can carry after the player
// cuts a candidate card for it. data/affixes.json says what each one does; this file
// checks the table when the game starts and names the file and field when it is wrong.
import affixFile from '../../data/affixes.json';
import { allCards, readBossBlock, TEMPLATES, type BossBlock, type Card, type Template } from './cards';

/** How one row field changes: set it, add to it, or add a share of the row's own damage. */
export interface RowPatch {
  set?: number;
  add?: number;
  /** The field becomes this share of the row's damage. */
  ofDamage?: number;
}

export interface Affix {
  id: string;
  name: string;
  /** One character for the badge on a card's icon. */
  short: string;
  /** One affix per category on a card: two of the same category are refused. */
  category: string;
  /** The card templates this affix can be pasted onto. */
  templates: readonly Template[];
  /** Affix ids that cannot share a card with this one. */
  excludes: readonly string[];
  /** What the player reads. */
  text: string;
  row: Readonly<Record<string, RowPatch>>;
  /** The BOSS and elites learn this affix once the player takes it. */
  boss: BossBlock;
  /** What the BOSS's paper-cut move is called. */
  move: string;
}

const FILE = 'data/affixes.json';

function patch(value: unknown, where: string): RowPatch {
  if (typeof value !== 'object' || value === null) throw new Error(`${FILE}: ${where} must give set, add or ofDamage`);
  const out: RowPatch = {};
  const keys = Object.keys(value);
  if (keys.length !== 1) throw new Error(`${FILE}: ${where} needs exactly one of set, add, ofDamage`);
  const key = keys[0]!;
  const n = (value as Record<string, unknown>)[key];
  if (key !== 'set' && key !== 'add' && key !== 'ofDamage') throw new Error(`${FILE}: ${where}.${key} is not set, add or ofDamage`);
  if (typeof n !== 'number' || !Number.isFinite(n)) throw new Error(`${FILE}: ${where}.${key} is not a number`);
  out[key] = n;
  return out;
}

/** Checks the affix file; throws naming the affix and the field. */
export function readAffixes(raw: unknown): Affix[] {
  const list = (raw as { affixes?: unknown }).affixes;
  if (!Array.isArray(list) || list.length === 0) throw new Error(`${FILE} needs an "affixes" list`);
  const ids = new Set<string>();
  const affixes = list.map((a: Record<string, unknown>) => {
    const id = String(a.id);
    if (ids.has(id)) throw new Error(`${FILE}: affix ${id} appears twice`);
    ids.add(id);
    if (typeof a.name !== 'string' || !a.name) throw new Error(`${FILE}: affix ${id}: name is missing`);
    if (typeof a.short !== 'string' || [...a.short].length !== 1) throw new Error(`${FILE}: affix ${id}: short must be one character`);
    if (typeof a.text !== 'string' || !a.text) throw new Error(`${FILE}: affix ${id}: text is missing`);
    if (typeof a.category !== 'string' || !a.category) throw new Error(`${FILE}: affix ${id}: category is missing`);
    const templates = a.templates;
    if (!Array.isArray(templates) || templates.length === 0) throw new Error(`${FILE}: affix ${id}: templates needs at least one`);
    for (const t of templates) {
      if (!TEMPLATES.includes(t as Template)) throw new Error(`${FILE}: affix ${id}: template ${String(t)} does not exist (use ${TEMPLATES.join(', ')})`);
    }
    if (typeof a.move !== 'string' || !a.move) throw new Error(`${FILE}: affix ${id}: move (the BOSS move name) is missing`);
    const boss = readBossBlock(a.boss, `${FILE}: affix ${id}`);
    const rowRaw = a.row;
    if (typeof rowRaw !== 'object' || rowRaw === null || Object.keys(rowRaw).length === 0) {
      throw new Error(`${FILE}: affix ${id}: row needs at least one field`);
    }
    const row: Record<string, RowPatch> = {};
    for (const [field, value] of Object.entries(rowRaw)) row[field] = patch(value, `affix ${id}: row.${field}`);
    const excludes = (a.excludes ?? []) as unknown[];
    if (!Array.isArray(excludes)) throw new Error(`${FILE}: affix ${id}: excludes must be a list`);
    return { id, name: a.name, short: a.short, category: a.category, templates: templates as Template[], excludes: excludes.map(String), text: a.text, row, boss, move: a.move };
  });
  for (const affix of affixes) {
    for (const other of affix.excludes) {
      if (other === affix.id) throw new Error(`${FILE}: affix ${affix.id} excludes itself`);
      if (!ids.has(other)) throw new Error(`${FILE}: affix ${affix.id} excludes ${other}, which does not exist`);
    }
  }
  return affixes;
}

/** Every affix the game knows. */
export const AFFIXES: readonly Affix[] = readAffixes(affixFile);

/** Checks that every affix a card carries exists; throws naming the card and the affix. */
export function checkCardAffixes(cards: readonly Card[], affixes: readonly Affix[]): void {
  const ids = new Set(affixes.map(a => a.id));
  for (const card of cards) {
    for (const id of card.affixes) {
      if (!ids.has(id)) throw new Error(`card ${card.id}: affix ${id} is not in ${FILE}`);
    }
  }
}

checkCardAffixes(allCards(), AFFIXES);
