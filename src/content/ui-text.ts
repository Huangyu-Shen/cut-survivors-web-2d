// Every word the interface can show comes from data/ui_text.json (plan U1/KTD4).
// The reader throws on a missing section or a malformed entry, so a typo in the
// data file fails at boot instead of silently rendering a raw key.
import raw from '../../data/ui_text.json';

/** The guide nodes the first run may show (plan KTD13). */
export const GUIDE_IDS = ['move', 'upgrade', 'cut', 'frenzy', 'layer3', 'layer2', 'portal', 'merchant'] as const;
export type GuideId = (typeof GUIDE_IDS)[number];

/** Guide words and timings; every number here is data, never a code literal. */
export interface GuideText {
  /** Seconds one banner stays up. */
  readonly displaySeconds: number;
  /** Seconds between two banners. */
  readonly gapSeconds: number;
  /** The share of a BOSS portal's spawn distance that triggers the portal hint. */
  readonly portalDistanceFactor: number;
  /** One short line per node. */
  readonly nodes: Readonly<Record<GuideId, string>>;
}

/** The merchant's stall words, including the paid card removal flow (KTD2). */
export interface ShopText {
  /** Third stall button, filled with the current removal price. */
  readonly deleteButton: string;
  readonly deleteTitle: string;
  /** Filled with the purse; keeps the price list honest while the page is open. */
  readonly deleteSubtitle: string;
  /** One candidate card's level line. */
  readonly candidateLevel: string;
  /** One candidate card's price tag. */
  readonly candidatePrice: string;
  readonly prev: string;
  readonly next: string;
  readonly back: string;
  readonly confirmTitle: string;
  readonly confirmPrice: string;
  readonly confirmEffect: string;
  readonly confirmConsequence: string;
  readonly confirm: string;
  readonly cancel: string;
}

/** The settlement page words for the carried gold and its score (KTD4). */
export interface SettlementText {
  readonly gold: string;
  /** Filled with the score-per-gold ratio, so a score never appears without its source. */
  readonly score: string;
}

/** The typed shape of the interface word table. */
export interface UiText {
  /** Metric label by readout key (e.g. `damage` → 伤害). */
  readonly metrics: Readonly<Record<string, string>>;
  /** Unit suffix by unit key (e.g. `seconds` → " 秒"). Empty strings are legal. */
  readonly units: Readonly<Record<string, string>>;
  /** Suffix words such as the passive "合计" marker. */
  readonly suffixes: { readonly total: string };
  /** Essence attribute label by stat key (e.g. `damage` → 全部伤害). */
  readonly essence: Readonly<Record<string, string>>;
  /** Behaviour-family label by template key. */
  readonly templates: Readonly<Record<string, string>>;
  /** Death-source name by hit kind: the 11 death kinds plus the elite cut wording. */
  readonly deaths: Readonly<Record<string, string>>;
  /** Non-card damage source names (the bomb pickup and unbound slots). */
  readonly sources: Readonly<Record<string, string>>;
  /** Credits lines for the title sheet, starting with the CC BY 3.0 icon credit (plan U9). */
  readonly credits: { readonly icons: string };
  /** Headlines the app swaps in for special sheets. */
  readonly titles: { readonly eliteReward: string };
  /** The stall's words, including the paid card removal flow. */
  readonly shop: ShopText;
  /** The settlement page's carried-gold words. */
  readonly settlement: SettlementText;
  /** The low-interruption guide lines and their timings. */
  readonly guides: GuideText;
}

function words(value: unknown, where: string, allowEmpty = false): Readonly<Record<string, string>> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`ui_text: ${where} must be an object`);
  }
  const out: Record<string, string> = {};
  for (const [key, text] of Object.entries(value)) {
    if (typeof text !== 'string') throw new Error(`ui_text: ${where}.${key} must be a string`);
    if (!allowEmpty && text.length === 0) throw new Error(`ui_text: ${where}.${key} must not be empty`);
    out[key] = text;
  }
  if (Object.keys(out).length === 0) throw new Error(`ui_text: ${where} must not be empty`);
  return out;
}

/** Every death kind the report must be able to name (plan U9/KTD10). */
const REQUIRED_DEATHS = [
  'enemy_contact', 'enemy_shot', 'enemy_zone', 'bomber',
  'boss_contact', 'boss_hazard', 'boss_dash', 'boss_cut', 'boss_trigger', 'boss_retaliate', 'boss_summon',
  'elite_move',
] as const;

/** The non-card damage sources the damage panel must be able to name. */
const REQUIRED_SOURCES = ['bomb', 'other'] as const;

function positive(value: unknown, where: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) throw new Error(`ui_text: ${where} must be a positive number`);
  return value;
}

/** Validates the guide block: timings, the portal factor and all eight node lines. */
function readGuides(value: unknown): GuideText {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('ui_text: guides must be an object');
  const root = value as Record<string, unknown>;
  const gapSeconds = root.gapSeconds;
  if (typeof gapSeconds !== 'number' || !Number.isFinite(gapSeconds) || gapSeconds < 0) {
    throw new Error('ui_text: guides.gapSeconds must be zero or a positive number');
  }
  const nodes = words(root.nodes, 'guides.nodes');
  for (const key of Object.keys(nodes)) {
    if (!(GUIDE_IDS as readonly string[]).includes(key)) throw new Error(`ui_text: guides.nodes.${key} is not a guide id`);
  }
  for (const id of GUIDE_IDS) {
    if (!nodes[id]) throw new Error(`ui_text: guides.nodes.${id} is missing`);
  }
  return {
    displaySeconds: positive(root.displaySeconds, 'guides.displaySeconds'),
    gapSeconds,
    portalDistanceFactor: positive(root.portalDistanceFactor, 'guides.portalDistanceFactor'),
    nodes: nodes as Record<GuideId, string>,
  };
}

function readTitles(value: unknown): UiText['titles'] {
  const titles = words(value, 'titles');
  if (!titles.eliteReward) throw new Error('ui_text: titles.eliteReward is missing');
  return { eliteReward: titles.eliteReward };
}

/** Every word the paid card removal flow needs (KTD2). */
const REQUIRED_SHOP = [
  'deleteButton', 'deleteTitle', 'deleteSubtitle', 'candidateLevel', 'candidatePrice',
  'prev', 'next', 'back', 'confirmTitle', 'confirmPrice', 'confirmEffect',
  'confirmConsequence', 'confirm', 'cancel',
] as const;

function readShop(value: unknown): ShopText {
  const shop = words(value, 'shop');
  for (const key of REQUIRED_SHOP) {
    if (!shop[key]) throw new Error(`ui_text: shop.${key} is missing`);
  }
  return shop as unknown as ShopText;
}

function readSettlement(value: unknown): SettlementText {
  const settlement = words(value, 'settlement');
  for (const key of ['gold', 'score'] as const) {
    if (!settlement[key]) throw new Error(`ui_text: settlement.${key} is missing`);
  }
  return { gold: settlement.gold!, score: settlement.score! };
}

/**
 * Validates one raw word table. Exported so tests can prove that a missing key
 * or a wrong value type throws; the app itself uses the module-level `UI_TEXT`.
 */
export function readUiText(value: unknown): UiText {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('ui_text: root must be an object');
  }
  const root = value as Record<string, unknown>;
  const suffixes = words(root.suffixes, 'suffixes');
  if (!suffixes.total) throw new Error('ui_text: suffixes.total is missing');
  const deaths = words(root.deaths, 'deaths');
  for (const kind of REQUIRED_DEATHS) {
    if (!deaths[kind]) throw new Error(`ui_text: deaths.${kind} is missing`);
  }
  const sources = words(root.sources, 'sources');
  for (const key of REQUIRED_SOURCES) {
    if (!sources[key]) throw new Error(`ui_text: sources.${key} is missing`);
  }
  const credits = words(root.credits, 'credits');
  if (!credits.icons) throw new Error('ui_text: credits.icons is missing');
  return {
    metrics: words(root.metrics, 'metrics'),
    units: words(root.units, 'units', true),
    suffixes: { total: suffixes.total },
    essence: words(root.essence, 'essence'),
    templates: words(root.templates, 'templates'),
    deaths,
    sources,
    credits: { icons: credits.icons },
    guides: readGuides(root.guides),
    titles: readTitles(root.titles),
    shop: readShop(root.shop),
    settlement: readSettlement(root.settlement),
  };
}

/** The single source of interface words, validated once at module load. */
export const UI_TEXT: UiText = readUiText(raw);
