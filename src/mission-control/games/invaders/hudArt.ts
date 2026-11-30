// ============================================================
// Microbe Patrol — sprite art for the DOM (HUD, screens)
// The same SVG art the atlas rasterises, as <img> data: URLs: the
// life icon and one capsule badge per weapon. Built once, at module
// load; an SVG image stays crisp at any size it is shown.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { WeaponId } from './types';
import { spriteDataUrl } from './render/spriteSvg';
import { LIFE_ICON } from './render/spritesPlayer';
import { PICKUP_ART } from './render/spritesItems';
import { PICKUP_SPRITE } from './render/spriteIds';

export const LIFE_ICON_URL = spriteDataUrl(LIFE_ICON);

const badge = (id: WeaponId): string => spriteDataUrl(PICKUP_ART[PICKUP_SPRITE[id]]);

/** Each weapon's capsule badge, the same art the falling capsule wears (spriteIds.ts PICKUP_SPRITE). */
export const WEAPON_BADGE_URL: Readonly<Record<WeaponId, string>> = {
    cannon: badge('cannon'),
    split: badge('split'),
    pierce: badge('pierce'),
    missile: badge('missile'),
    electric: badge('electric'),
    laser: badge('laser'),
};
