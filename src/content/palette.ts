// The palette by the names data files use (plan KTD12): the eleven style-B
// papers plus the six enemy-family papers, shared by the summon looks and the
// render looks so both sides resolve colour words through one table.
import {
  BLUE, CARD, CHARCOAL, DEEP_INDIGO, GOLD, INK, INK_VIOLET, MAGENTA, MID,
  ORANGE, PAPER, PLUM, RED, SAGE, SLATE, TABLE, WINE,
} from '../core';

/** Every palette colour by the name data files use. */
export const PALETTE: Readonly<Record<string, string>> = {
  ink: INK, paper: PAPER, card: CARD, mid: MID, red: RED, wine: WINE, orange: ORANGE, blue: BLUE, gold: GOLD, sage: SAGE, table: TABLE,
  charcoal: CHARCOAL, 'ink-violet': INK_VIOLET, 'deep-indigo': DEEP_INDIGO, plum: PLUM, magenta: MAGENTA, slate: SLATE,
};
