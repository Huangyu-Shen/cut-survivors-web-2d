// Card and pickup icons: a static subset extracted from GameIcons.net icons
// (CC BY 3.0) by tools/icons.mjs. Only the paths the game draws are bundled —
// this module must never import the full `@iconify-json/game-icons` package.
// Attribution: GameIcons.net (https://game-icons.net), CC BY 3.0.
import iconMap from '../../data/icon_map.json';
import subset from '../../assets/icons/game-icons.subset.json';
import { ROSTER, type School } from './cards';

/** The CC BY 3.0 credit shown in the about sheet and the friend docs. */
export const ICON_ATTRIBUTION = 'GameIcons.net（Lorc, Delapouite & contributors；github.com/game-icons/icons），CC BY 3.0';

const ICONS: Record<string, { d: string }> = subset.icons;

/** The SVG path data of one icon; throws when the name was never extracted. */
export function iconPath(name: string): string {
  const entry = ICONS[name];
  if (!entry) throw new Error(`icons: unknown icon "${name}" — run tools/icons.mjs and map it in data/icon_map.json`);
  return entry.d;
}

/**
 * The icon as an inline SVG string for DOM draws (same icon the batch atlas
 * bakes through canvas Path2D). `color` is any paint the caller owns; `rotate`
 * turns the glyph around its viewBox centre in degrees.
 */
export function iconSvg(name: string, size: number, color: string, rotate = 0): string {
  const turn = rotate ? ` transform="rotate(${rotate} ${subset.width / 2} ${subset.height / 2})"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${subset.width} ${subset.height}" width="${size}" height="${size}" aria-hidden="true" style="color:${color}"><path fill="currentColor"${turn} d="${iconPath(name)}"/></svg>`;
}

/** The icon mapped for one card id; throws when the card has no icon. */
export function cardIcon(cardId: string): string {
  const name = (iconMap.cards as Record<string, string>)[cardId];
  if (!name) throw new Error(`icons: card "${cardId}" has no icon in data/icon_map.json`);
  return name;
}

/** The icons drawn for the three pickup kinds (plan U12). */
export function pickupIcon(kind: 'bomb' | 'heal' | 'magnet'): string {
  return iconMap.pickups[kind];
}

/** Misc marks like the scissors cursor (plan U4). */
export const MISC_ICONS: { readonly scissors: string } = iconMap.misc;

/** One BOSS cut-card sticker: the card's own icon plus school and name (plan U11). */
export interface CutMark {
  id: string;
  icon: string;
  school: School;
  name: string;
}

/** The full mark of one roster card: icon, school bottom and name (plan U11). */
export function cutMark(cardId: string): CutMark {
  const entry = ROSTER.find(card => card.id === cardId);
  if (!entry) throw new Error(`icons: "${cardId}" is not in the roster`);
  return { id: entry.id, icon: cardIcon(cardId), school: entry.school, name: entry.name };
}
