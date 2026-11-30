// ============================================================
// Microbe Patrol — the player's sprites
// Source: docs/tasks/space-invaders/mockups/theme-microbe-patrol.svg
// (sprite-ship, ship-wing, sprite-shot, icon-life; the missile is the
// rocket of sprite-pickup-missile). Same shapes and colours, origin =
// the entity's position, 1 unit = 1 world px. New: the second flame
// frame and the projectile missile's longer exhaust.
// A canvas draw palette (CLAUDE.md → Styling): these colours reach the
// screen only through atlas.ts, which rasterises them into a canvas.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import { art, box, type SpriteArt } from './spriteSvg';

const INK = 'stroke="#21092B" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';

const SHIP_WING = `<g id="wg" ${INK}>
<rect x="-31" y="-4" width="6" height="14" rx="2.5" fill="#8FB5CC" stroke-width="2.5"/>
<rect x="-30" y="-3.5" width="4" height="3.5" fill="#FF8A8A" stroke="none"/>
<path d="M -13 -4 L -41 18 Q -44 25 -39 30 L -13 24 Z" fill="#29C6B7"/>
<path d="M -13 13 L -41 22.5 Q -42 27 -39 30 L -13 24 Z" fill="#14808C" stroke="none"/>
<path d="M -13 -4 L -41 18 Q -44 25 -39 30 L -13 24 Z" fill="none"/>
<circle cx="-38" cy="25" r="3" fill="#FF8A8A" stroke-width="2"/>
</g>`;

/** Nano-ship with the white-blood-cell pilot, nose up, origin = hull centre. No flame: see FLAME_FRAMES. */
export const SHIP_HULL: SpriteArt = art(box(-44, -49, 44, 39), `<g ${INK}>
<rect x="-3.5" y="-47" width="7" height="11" rx="2.5" fill="#8FB5CC" stroke-width="2.5"/>
<rect x="-2.5" y="-46.5" width="5" height="3" fill="#FF8A8A" stroke="none"/>
<use href="#wg"/>
<use href="#wg" transform="scale(-1 1)"/>
<ellipse cx="0" cy="-2" rx="20" ry="35" fill="#A8C8DC" stroke="none"/>
<ellipse cx="-2.5" cy="-3" rx="17" ry="34" fill="#F7FAFC" stroke="none"/>
<path d="M -18.07 13 Q 0 19 18.07 13 L 14.56 22 Q 0 28 -14.56 22 Z" fill="#29C6B7" stroke-width="2.5"/>
<path d="M -16 17.5 Q 0 23.5 16 17.5" fill="none" stroke="#62F5D2" stroke-width="1.8"/>
<path d="M -12.7 -29 Q 0 -43 12.7 -29 Q 0 -33 -12.7 -29 Z" fill="#FF8A8A" stroke-width="2.2"/>
<ellipse cx="0" cy="-2" rx="20" ry="35" fill="none"/>
<rect x="-8" y="30" width="16" height="7" rx="2.5" fill="#5E8CA6" stroke-width="2.5"/>
<circle cx="0" cy="-9" r="12.5" fill="#4CB9D6" stroke-width="2.8"/>
<circle cx="-0.8" cy="-9.8" r="10.5" fill="#8EEBFF" stroke="none"/>
<circle cx="0" cy="-8.5" r="7.4" fill="#FFF4F8" stroke-width="2"/>
<circle cx="-3" cy="-12.6" r="2.1" fill="#B78CF0" stroke="none"/>
<circle cx="1.5" cy="-13.2" r="2.1" fill="#B78CF0" stroke="none"/>
<circle cx="4.2" cy="-10.8" r="1.7" fill="#B78CF0" stroke="none"/>
<circle cx="-2.7" cy="-8.4" r="1.5" fill="#21092B" stroke="none"/>
<circle cx="2.7" cy="-8.4" r="1.5" fill="#21092B" stroke="none"/>
<circle cx="-5" cy="-6" r="1.2" fill="#FF9BB5" stroke="none"/>
<circle cx="5" cy="-6" r="1.2" fill="#FF9BB5" stroke="none"/>
<path d="M -2.5 -5 Q 0 -3 2.5 -5" fill="none" stroke-width="1.4"/>
<path d="M -9 -12 Q -7.5 -17 -3 -18.5" fill="none" stroke="#FFFFFF" stroke-width="1.8" opacity="0.85"/>
</g>`, SHIP_WING);

/** The engine flame and its bubble trail, two frames: [0] is the mockup's, [1] a shorter flicker. */
export const FLAME_FRAMES: readonly SpriteArt[] = [
    art(box(-10, 34, 8, 91), `<g stroke="none">
<polygon points="-8,35 8,35 5,52 0,64 -5,52" fill="#FFB347"/>
<polygon points="-4.5,35 4.5,35 2.5,46 0,53 -2.5,46" fill="#FFF1A8"/>
<circle cx="-6" cy="71" r="4" fill="#DFF8FF" opacity="0.85"/>
<circle cx="5" cy="80" r="3" fill="#DFF8FF" opacity="0.75"/>
<circle cx="-2" cy="88" r="2.1" fill="#DFF8FF" opacity="0.65"/>
</g>`),
    art(box(-8, 34, 10, 89), `<g stroke="none">
<polygon points="-8,35 8,35 6,49 0,58 -6,49" fill="#FFB347"/>
<polygon points="-4.5,35 4.5,35 3,43 0,49 -3,43" fill="#FFF1A8"/>
<circle cx="5" cy="67" r="3.6" fill="#DFF8FF" opacity="0.85"/>
<circle cx="-5" cy="77" r="3" fill="#DFF8FF" opacity="0.75"/>
<circle cx="2" cy="86" r="2.2" fill="#DFF8FF" opacity="0.65"/>
</g>`),
];

/** The antibody-style bolt, pointing up (sprite-shot). Also the spread badge's icon. */
export const SHOT_MARKUP = `<g stroke="#21092B" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
<rect x="-1.5" y="12" width="3" height="9" rx="1.5" fill="#62F5D2" stroke="none" opacity="0.5"/>
<path d="M 0 -14 C 4 -9 6 -4 6 6 L 6 9 L 0 5 L -6 9 L -6 6 C -6 -4 -4 -9 0 -14 Z" fill="#62F5D2"/>
<path d="M 0 -9 C 2 -5 2.5 -1 2.5 4 L 0 2 L -2.5 4 C -2.5 -1 -2 -5 0 -9 Z" fill="#F4FFFB" stroke="none"/>
</g>`;

export const BULLET: SpriteArt = art(box(-7, -15, 7, 21), SHOT_MARKUP);

/**
 * The drill bolt (every 3rd volley once the ship has Drill Shot): the bolt's shape in the Drill badge's
 * indigo, with a screw thread across it, so the child can tell the bolt that goes through germs.
 */
export const DRILL: SpriteArt = art(box(-7, -15, 7, 21), `<g stroke="#21092B" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
<rect x="-1.5" y="12" width="3" height="9" rx="1.5" fill="#A9B4FF" stroke="none" opacity="0.6"/>
<path d="M 0 -14 C 4 -9 6 -4 6 6 L 6 9 L 0 5 L -6 9 L -6 6 C -6 -4 -4 -9 0 -14 Z" fill="#5B6CE0"/>
<path d="M -3.6 -5 L 3.4 -8.4 M -5.4 1 L 5.4 -3.4 M -5.8 6.6 L 5.8 2.2" fill="none" stroke="#E3E8FF" stroke-width="1.7"/>
</g>`);

/** The rocket of the missile badge, nose up, in its own units (the badge turns and shrinks it). */
export const ROCKET_MARKUP = `<polygon points="-3,13 3,13 0,21" fill="#FFB347" stroke="none"/>
<path d="M -5 4 L -11 12 L -5 11 Z M 5 4 L 11 12 L 5 11 Z" fill="#FF6FA8" stroke-width="2.2"/>
<rect x="-5.5" y="-9" width="11" height="22" rx="3" fill="#F7FAFC" stroke="none"/>
<rect x="-5.5" y="3" width="11" height="4" fill="#FF6FA8" stroke="none"/>
<rect x="-5.5" y="-9" width="11" height="22" rx="3" fill="none" stroke-width="2.4"/>
<path d="M -5.5 -9 Q -5.5 -16 0 -19 Q 5.5 -16 5.5 -9 Z" fill="#FF6FA8" stroke-width="2.4"/>
<circle cx="0" cy="-2" r="2.6" fill="#8EEBFF" stroke-width="1.8"/>`;

/** The homing missile in flight: the badge's rocket with a longer exhaust, nose up. */
export const MISSILE: SpriteArt = art(box(-11, -18, 11, 23), `<g ${INK} transform="scale(0.85)">
<polygon points="-4,12 4,12 0,27" fill="#FFB347" stroke="none"/>
<polygon points="-2,12 2,12 0,21" fill="#FFF1A8" stroke="none"/>
${ROCKET_MARKUP}
</g>`);

/** HUD life icon (icon-life). React draws the HUD; spriteDataUrl(LIFE_ICON) gives it an <img> source. */
export const LIFE_ICON: SpriteArt = art(box(-14, -13, 14, 13), `<g stroke="#21092B" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">
<path d="M -4 -1 L -13 9 L -13 12 L -4 10 Z" fill="#29C6B7"/>
<path d="M 4 -1 L 13 9 L 13 12 L 4 10 Z" fill="#29C6B7"/>
<ellipse cx="0" cy="0" rx="6.5" ry="12" fill="#F7FAFC"/>
<path d="M -5 7 Q 0 9.5 5 7 L 3.4 10.2 Q 0 12.5 -3.4 10.2 Z" fill="#29C6B7" stroke="none"/>
<ellipse cx="0" cy="0" rx="6.5" ry="12" fill="none"/>
<circle cx="0" cy="-2.5" r="3.8" fill="#8EEBFF"/>
</g>`);
