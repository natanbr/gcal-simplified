// ============================================================
// Microbe Patrol — the invaders, tiers A to G
// Source: docs/tasks/space-invaders/mockups/theme-microbe-patrol.svg
// (sprite-enemy-a … -d with path-flagellum, flagella-set,
// path-virus-stems, path-amoeba). Same shapes and colours, origin =
// the sprite centre the simulation positions. E (spiked phage) and G
// (giant colony) are new for weapons v2, drawn in the same style
// (design-v2-weapons.md section 8). The health bar of C, E and G
// (hp-bar-c) is NOT here: the renderer draws it from hp / maxHp.
// A canvas draw palette (CLAUDE.md → Styling): these colours reach the
// screen only through atlas.ts, which rasterises them into a canvas.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { EnemyTier } from '../types';
import { art, box, type SpriteArt } from './spriteSvg';
import { BOMB_MARKUP, SPARK_DEF } from './spritesItems';

const INK = 'stroke="#21092B" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';

/** Tier A: coccus, small and plain, no armour. */
export const ENEMY_A: SpriteArt = art(box(-23, -23, 23, 23), `<g ${INK}>
<circle r="21" fill="#3FA24E"/>
<circle cx="-1.8" cy="-1.8" r="18.6" fill="#6FD36B" stroke="none"/>
<ellipse cx="-9" cy="-12" rx="5.5" ry="2.8" transform="rotate(-35 -9 -12)" fill="#A6EC9A" stroke="none"/>
<circle r="21" fill="none"/>
<circle cx="10" cy="10" r="2.2" fill="#3FA24E" stroke="none"/>
<circle cx="-13" cy="9" r="1.8" fill="#3FA24E" stroke="none"/>
<circle cx="-8" cy="-2" r="6.2" fill="#FFFFFF" stroke-width="2.4"/>
<circle cx="8" cy="-2" r="6.2" fill="#FFFFFF" stroke-width="2.4"/>
<circle cx="-8" cy="0.2" r="3" fill="#21092B" stroke="none"/>
<circle cx="8" cy="0.2" r="3" fill="#21092B" stroke="none"/>
<circle cx="-9" cy="-1" r="1" fill="#FFFFFF" stroke="none"/>
<circle cx="7" cy="-1" r="1" fill="#FFFFFF" stroke="none"/>
<path d="M -15 -11.5 L -4 -8.5 M 15 -11.5 L 4 -8.5" fill="none" stroke-width="3"/>
<path d="M -5.5 11 Q 0 6.5 5.5 11" fill="none" stroke-width="2.4"/>
</g>`);

const FLAGELLA_DEFS = `<path id="fl" d="M 0 0 q 6 5 0 10 t 0 10"/>
<g id="fs"><use href="#fl" x="-17" y="17"/><use href="#fl" x="0" y="18" transform="scale(-1 1)"/><use href="#fl" x="17" y="17"/></g>`;

/** Tier B: rod bacterium, cracked capsule shell, wiggly flagella. */
export const ENEMY_B: SpriteArt = art(box(-31, -21, 31, 41), `<g ${INK}>
<use href="#fs" fill="none" stroke="#21092B" stroke-width="5"/>
<use href="#fs" fill="none" stroke="#DB8326" stroke-width="2.4"/>
<rect x="-29" y="-19" width="58" height="38" rx="19" fill="#E8C77D"/>
<rect x="-29" y="-19" width="54" height="34" rx="17" fill="#FFF3CF" stroke="none"/>
<rect x="-29" y="-19" width="58" height="38" rx="19" fill="none"/>
<rect x="-23" y="-13" width="46" height="26" rx="13" fill="#DB8326" stroke-width="2.5"/>
<rect x="-23" y="-13" width="42" height="22" rx="11" fill="#FFB547" stroke="none"/>
<rect x="-23" y="-13" width="46" height="26" rx="13" fill="none" stroke-width="2.5"/>
<circle cx="-17" cy="7" r="1.6" fill="#DB8326" stroke="none"/>
<circle cx="17" cy="4" r="1.6" fill="#DB8326" stroke="none"/>
<path d="M 15 -19.5 L 12 -16.5 L 16 -14 L 13 -11.5" fill="none" stroke-width="2"/>
<path d="M -16 19.5 L -18.5 16 L -15 14 L -17 11" fill="none" stroke-width="2"/>
<circle cx="-8" cy="0" r="5" fill="#FFFFFF" stroke-width="2.2"/>
<circle cx="8" cy="0" r="5" fill="#FFFFFF" stroke-width="2.2"/>
<circle cx="-8" cy="1.3" r="2.6" fill="#21092B" stroke="none"/>
<circle cx="8" cy="1.3" r="2.6" fill="#21092B" stroke="none"/>
<circle cx="-8.9" cy="0.3" r="0.9" fill="#FFFFFF" stroke="none"/>
<circle cx="7.1" cy="0.3" r="0.9" fill="#FFFFFF" stroke="none"/>
<path d="M -14 -8.5 L -4 -5.5 M 14 -8.5 L 4 -5.5" fill="none" stroke-width="2.8"/>
<path d="M -4 10.5 Q 0 8 4 10.5" fill="none" stroke-width="2.2"/>
</g>`, FLAGELLA_DEFS);

const VIRUS_STEMS_DEF = '<path id="vs" d="M 16.2 5.3 L 24.7 8 M 10 13.8 L 15.3 21 M 0 17 L 0 26 M -10 13.8 L -15.3 21 M -16.2 5.3 L -24.7 8 M -16.2 -5.3 L -24.7 -8 M 16.2 -5.3 L 24.7 -8"/>';

/** Tier C: spiky virus with an armour crown. Its 3-segment health bar is drawn by the renderer. */
export const ENEMY_C: SpriteArt = art(box(-33, -35, 33, 35), `<g ${INK}>
<polygon points="-5,-15 5,-15 0,-33" fill="#5B38A8"/>
<polygon points="-5.76,-15.55 -13.04,-10.25 -18.2,-25.1" fill="#5B38A8"/>
<polygon points="5.76,-15.55 13.04,-10.25 18.2,-25.1" fill="#5B38A8"/>
<polygon points="-2.5,-18 2.5,-18 0,-27" fill="#8A62D8" stroke="none"/>
<polygon points="-9.05,-16.26 -12.69,-13.61 -15.27,-21.04" fill="#8A62D8" stroke="none"/>
<polygon points="9.05,-16.26 12.69,-13.61 15.27,-21.04" fill="#8A62D8" stroke="none"/>
<use href="#vs" fill="none" stroke="#21092B" stroke-width="5"/>
<use href="#vs" fill="none" stroke="#CDAEFA" stroke-width="2"/>
<g fill="#FF77B0" stroke-width="2.2">
<circle cx="27.6" cy="9" r="4.2"/><circle cx="17.1" cy="23.5" r="4.2"/><circle cx="0" cy="29.5" r="4.2"/>
<circle cx="-17.1" cy="23.5" r="4.2"/><circle cx="-27.6" cy="9" r="4.2"/>
<circle cx="-27.6" cy="-9" r="4.2"/><circle cx="27.6" cy="-9" r="4.2"/>
</g>
<polygon points="19,0 9.5,16.45 -9.5,16.45 -19,0 -9.5,-16.45 9.5,-16.45" fill="#7F55CF"/>
<polygon points="14.84,-1.5 6.67,12.65 -9.67,12.65 -17.84,-1.5 -9.67,-15.65 6.67,-15.65" fill="#AA7CEB" stroke="none"/>
<polygon points="19,0 9.5,16.45 -9.5,16.45 -19,0 -9.5,-16.45 9.5,-16.45" fill="none"/>
<polygon points="13.5,0 6.75,11.7 -6.75,11.7 -13.5,0 -6.75,-11.7 6.75,-11.7" fill="#E3D2FF" stroke-width="2.2"/>
<path d="M 19 0 L 13.5 0 M 9.5 16.45 L 6.75 11.7 M -9.5 16.45 L -6.75 11.7 M -19 0 L -13.5 0 M -9.5 -16.45 L -6.75 -11.7 M 9.5 -16.45 L 6.75 -11.7" fill="none" stroke-width="2" opacity="0.6"/>
<circle cx="-5.8" cy="-1" r="4.2" fill="#FFFFFF" stroke-width="1.8"/>
<circle cx="5.8" cy="-1" r="4.2" fill="#FFFFFF" stroke-width="1.8"/>
<circle cx="-5.8" cy="0.2" r="2.1" fill="#21092B" stroke="none"/>
<circle cx="5.8" cy="0.2" r="2.1" fill="#21092B" stroke="none"/>
<path d="M -9 -6 L -3 -3.6 M 9 -6 L 3 -3.6" fill="none" stroke-width="2.4"/>
<path d="M -5 6.5 L -2.5 9.3 L 0 6.8 L 2.5 9.3 L 5 6.5" fill="none" stroke-width="2"/>
</g>`, VIRUS_STEMS_DEF);

const AMOEBA_DEFS = `<path id="am" d="M 7.07 -21.43 Q 14.14 -16.85 20.86 -10.86 Q 27.57 -4.86 23.31 3.07 Q 19.05 11 14.14 18.19 Q 9.23 25.37 0.17 24.9 Q -8.89 24.43 -13.97 17.72 Q -19.05 11 -23.31 3.07 Q -27.57 -4.86 -20.86 -10.86 Q -14.14 -16.85 -7.07 -21.43 Q 0 -26 7.07 -21.43 Z"/>
<g id="bm">${BOMB_MARKUP}</g>
${SPARK_DEF}`;

/** Tier D: bomb-thrower amoeba holding a toxin bomb on a goo strand (the bomb hangs below the centre). */
export const ENEMY_D: SpriteArt = art(box(-30, -27, 30, 60), `<g ${INK}>
<path d="M -8 16 Q -6 28 -3.5 36 L 3.5 36 Q 6 28 8 16 Z" fill="#A82F7C"/>
<use href="#am" fill="#A82F7C"/>
<use href="#am" transform="translate(-1.8 -1.8) scale(0.9)" fill="#E4509F" stroke="none"/>
<ellipse cx="-4" cy="-19" rx="6" ry="2.2" transform="rotate(-8 -4 -19)" fill="#FF8FCB" stroke="none"/>
<use href="#am" fill="none"/>
<circle cx="-17" cy="10" r="3" fill="#FFB3DC" stroke="none"/>
<circle cx="19" cy="9" r="2.4" fill="#FFB3DC" stroke="none"/>
<circle cx="14" cy="-18" r="2" fill="#FFB3DC" stroke="none"/>
<circle cx="-9" cy="-5" r="6.2" fill="#FFFFFF" stroke-width="2.4"/>
<circle cx="9" cy="-5" r="6.2" fill="#FFFFFF" stroke-width="2.4"/>
<circle cx="-9" cy="-3.2" r="3.2" fill="#21092B" stroke="none"/>
<circle cx="9" cy="-3.2" r="3.2" fill="#21092B" stroke="none"/>
<circle cx="-10" cy="-4.4" r="1.1" fill="#FFFFFF" stroke="none"/>
<circle cx="8" cy="-4.4" r="1.1" fill="#FFFFFF" stroke="none"/>
<path d="M -15 -14 L -3 -9 M 15 -14 L 3 -9" fill="none" stroke-width="3.4"/>
<ellipse cx="0" cy="9.5" rx="8" ry="5" fill="#5A1A44" stroke-width="2.5"/>
<ellipse cx="0" cy="11.8" rx="4.5" ry="2.2" fill="#FF86B8" stroke="none"/>
<polygon points="-5,6 -1.8,5.2 -3.4,8.6" fill="#FFFFFF" stroke="none"/>
<polygon points="5,6 1.8,5.2 3.4,8.6" fill="#FFFFFF" stroke="none"/>
<use href="#bm" transform="translate(0 46) rotate(35) scale(1.1)"/>
</g>`, AMOEBA_DEFS);

const PHAGE_LEGS = 'M -9 24 L -19 29 L -25 37 M 9 24 L 19 29 L 25 37 M -4 26 L -9 32 L -11 37 M 4 26 L 9 32 L 11 37';

/** Tier E: spiked phage, a blue hexagon head on a striped tail with six legs. */
export const ENEMY_E: SpriteArt = art(box(-30, -40, 30, 40), `<g ${INK}>
<path d="${PHAGE_LEGS}" fill="none" stroke-width="5"/>
<path d="${PHAGE_LEGS}" fill="none" stroke="#BFE3FF" stroke-width="2.2"/>
<rect x="-5" y="4" width="10" height="19" rx="2" fill="#2F6FD0"/>
<path d="M -5 10 L 5 10 M -5 15.5 L 5 15.5" fill="none" stroke-width="2"/>
<rect x="-11" y="21" width="22" height="6" rx="2.5" fill="#2F6FD0" stroke-width="2.6"/>
<g fill="#BFE3FF" stroke-width="2.2">
<polygon points="-3.5,-28 3.5,-28 0,-37"/>
<polygon points="12.15,-23.03 15.65,-16.97 21.7,-24.5"/><polygon points="-12.15,-23.03 -15.65,-16.97 -21.7,-24.5"/>
<polygon points="15.65,-7.03 12.15,-0.97 21.7,0.5"/><polygon points="-15.65,-7.03 -12.15,-0.97 -21.7,0.5"/>
</g>
<polygon points="0,-30 15.6,-21 15.6,-3 0,6 -15.6,-3 -15.6,-21" fill="#2F6FD0"/>
<polygon points="-1.6,-27.6 12.4,-19.5 12.4,-4.8 -1.6,3 -14,-4.8 -14,-19.5" fill="#5FA8FF" stroke="none"/>
<polygon points="0,-30 15.6,-21 15.6,-3 0,6 -15.6,-3 -15.6,-21" fill="none"/>
<ellipse cx="-7" cy="-22" rx="4.5" ry="2" transform="rotate(-30 -7 -22)" fill="#BFE3FF" stroke="none"/>
<circle cx="-6" cy="-12" r="4.8" fill="#FFFFFF" stroke-width="2"/>
<circle cx="6" cy="-12" r="4.8" fill="#FFFFFF" stroke-width="2"/>
<circle cx="-6" cy="-10.6" r="2.4" fill="#21092B" stroke="none"/>
<circle cx="6" cy="-10.6" r="2.4" fill="#21092B" stroke="none"/>
<circle cx="-6.8" cy="-11.6" r="0.9" fill="#FFFFFF" stroke="none"/>
<circle cx="5.2" cy="-11.6" r="0.9" fill="#FFFFFF" stroke="none"/>
<path d="M -11 -19 L -3 -15.5 M 11 -19 L 3 -15.5" fill="none" stroke-width="2.6"/>
<path d="M -4.5 -2.5 Q 0 -5.5 4.5 -2.5" fill="none" stroke-width="2.2"/>
</g>`);

/** Lobe centres of the giant colony, around its middle cell. */
const COLONY_LOBES = '<circle cx="20" cy="0" r="14"/><circle cx="10" cy="17.3" r="14"/><circle cx="-10" cy="17.3" r="14"/>'
    + '<circle cx="-20" cy="0" r="14"/><circle cx="-10" cy="-17.3" r="14"/><circle cx="10" cy="-17.3" r="14"/>';

/** Tier G: giant colony, a lobed cluster of red cells round one big grumpy face. The biggest germ. */
export const ENEMY_G: SpriteArt = art(box(-38, -38, 38, 38), `<g ${INK}>
<g fill="#C2364A">${COLONY_LOBES}</g>
<g fill="#FF6B7D" stroke="none" transform="translate(-1.5 -1.5) scale(0.86)">${COLONY_LOBES}</g>
<circle r="21" fill="#C2364A"/>
<circle cx="-1.8" cy="-1.8" r="18" fill="#FF6B7D" stroke="none"/>
<circle r="21" fill="none"/>
<circle cx="22" cy="-3" r="2.6" fill="#FFC2CB" stroke="none"/><circle cx="-12" cy="-22" r="2.2" fill="#FFC2CB" stroke="none"/>
<circle cx="-23" cy="5" r="2.4" fill="#FFC2CB" stroke="none"/><circle cx="12" cy="22" r="2" fill="#FFC2CB" stroke="none"/>
<ellipse cx="-9" cy="-13" rx="5" ry="2.4" transform="rotate(-35 -9 -13)" fill="#FFC2CB" stroke="none"/>
<circle cx="-8" cy="-3" r="6.5" fill="#FFFFFF" stroke-width="2.4"/>
<circle cx="8" cy="-3" r="6.5" fill="#FFFFFF" stroke-width="2.4"/>
<circle cx="-8" cy="-1" r="3.3" fill="#21092B" stroke="none"/>
<circle cx="8" cy="-1" r="3.3" fill="#21092B" stroke="none"/>
<circle cx="-9" cy="-2.2" r="1.1" fill="#FFFFFF" stroke="none"/>
<circle cx="7" cy="-2.2" r="1.1" fill="#FFFFFF" stroke="none"/>
<path d="M -16 -13 L -3 -8 M 16 -13 L 3 -8" fill="none" stroke-width="3.4"/>
<path d="M -8 11 L -5 8.5 L -2.5 11 L 0 8.5 L 2.5 11 L 5 8.5 L 8 11 Z" fill="#FFFFFF" stroke-width="2.2"/>
</g>`);

export const ENEMY_ART: Readonly<Record<EnemyTier, SpriteArt>> = {
    A: ENEMY_A, B: ENEMY_B, C: ENEMY_C, D: ENEMY_D, E: ENEMY_E, G: ENEMY_G,
};
