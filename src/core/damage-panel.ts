/** The in-battle damage ranking's styles, in the order Tab walks through them. */
export const DAMAGE_PANEL_MODES = ['icons', 'names', 'values', 'hidden'] as const;
export type DamagePanelMode = (typeof DAMAGE_PANEL_MODES)[number];
