// ============================================================
// Microbe Patrol — bombs, capsules, and the marks over an invader
// Source: docs/tasks/space-invaders/mockups/theme-microbe-patrol.svg
// (fx-spark, sprite-bomb, sprite-drop, sprite-pickup-antibody / -bolt /
// -missile; falling bombs as its enemy-bombs group draws them). Same
// shapes and colours, origin = the entity's position.
// New, in the same pearl-badge style: the laser badge (a beam with a
// flare) and, for weapons v2 (design-v2-weapons.md section 8), the
// split, pierce and gold star badges, the carrier's gold ring and the
// two bubble shields.
// A canvas draw palette (CLAUDE.md → Styling): these colours reach the
// screen only through atlas.ts, which rasterises them into a canvas.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import type { PickupArtId } from './spriteIds';
import { art, box, type SpriteArt } from './spriteSvg';
import { ROCKET_MARKUP, SHOT_MARKUP } from './spritesPlayer';

const INK = 'stroke="#21092B" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';

/** The 8-point starburst every spark and pop is made of (radius 6). Fill comes from the <use>. */
export const SPARK_DEF = '<polygon id="sp" points="6,0 2.22,0.92 4.24,4.24 0.92,2.22 0,6 -0.92,2.22 -4.24,4.24 -2.22,0.92 -6,0 -2.22,-0.92 -4.24,-4.24 -0.92,-2.22 0,-6 0.92,-2.22 4.24,-4.24 2.22,-0.92"/>';

/** The round toxin bomb with its lit fuse. Needs SPARK_DEF. */
export const BOMB_MARKUP = `<g ${INK}>
<circle r="10.5" fill="#A9BC1E"/>
<circle cx="-1.2" cy="-1.2" r="8.5" fill="#E3F23A" stroke="none"/>
<ellipse cx="-4" cy="-5" rx="2.6" ry="1.5" transform="rotate(-35 -4 -5)" fill="#F7FF9C" stroke="none"/>
<circle cx="2.5" cy="0.5" r="2" fill="#5A2A82" stroke="none"/>
<circle cx="-3.5" cy="3.5" r="1.6" fill="#5A2A82" stroke="none"/>
<circle cx="4.5" cy="5" r="1.2" fill="#5A2A82" stroke="none"/>
<circle r="10.5" fill="none"/>
<rect x="-4.5" y="-13.5" width="9" height="5" rx="1.5" fill="#7A4AA6" stroke-width="2"/>
<path d="M 1 -13.5 Q 3 -17.5 9 -19" fill="none" stroke-width="2.5"/>
<g transform="translate(10 -20)" stroke="none">
<use href="#sp" fill="#FFD84A"/>
<use href="#sp" transform="rotate(22.5) scale(0.45)" fill="#FFF4F8"/>
</g>
</g>`;

/** The toxin drop (sprite-drop). */
const DROP_MARKUP = `<g ${INK}>
<path id="dp" d="M 0 -17 C 4 -10 11 -3 11 4 A 11 11 0 0 1 -11 4 C -11 -3 -4 -10 0 -17 Z" fill="#A9BC1E"/>
<use href="#dp" transform="translate(-1.2 -0.6) scale(0.82)" fill="#E3F23A" stroke="none"/>
<ellipse cx="-4.5" cy="1" rx="2.4" ry="1.4" transform="rotate(-50 -4.5 1)" fill="#F7FF9C" stroke="none"/>
<circle cx="3" cy="5" r="1.9" fill="#5A2A82" stroke="none"/>
<circle cx="-2.5" cy="8.5" r="1.4" fill="#5A2A82" stroke="none"/>
<use href="#dp" fill="none"/>
<g transform="translate(9 -13)" stroke="none">
<use href="#sp" transform="scale(0.8)" fill="#FFD84A"/>
</g>
</g>`;

/**
 * A falling bomb as the mockup's scene draws it (enemy-bombs): the sprite at 1.15x under
 * three soft fall streaks. Baked into the sprite, so the trail costs nothing per frame.
 */
function falling(markup: string): string {
    return `<g fill="#E3F23A" opacity="0.35">
<rect x="-1.4" y="-48" width="2.8" height="34" rx="1.4"/>
<rect x="-7" y="-40" width="2" height="20" rx="1"/>
<rect x="6" y="-42" width="2" height="22" rx="1"/>
</g>
<g transform="scale(1.15)">${markup}</g>`;
}

/** Bomb kind 'toxin', falling. Tier D holds the plain BOMB_MARKUP. */
export const BOMB: SpriteArt = art(box(-14, -48, 19, 14), falling(BOMB_MARKUP), SPARK_DEF);

/** Bomb kind 'drop', falling. */
export const DROP: SpriteArt = art(box(-15, -48, 17, 19), falling(DROP_MARKUP), SPARK_DEF);

/** The ring (pearl; gold for the star), the coloured disc and its highlight arc every badge shares. */
function badge(disc: string, highlight: string, icon: string, defs = '', ring = '#FFF4F8'): SpriteArt {
    return art(box(-27, -27, 27, 27), `<g ${INK}>
<circle r="25" fill="${ring}"/>
<circle r="19" fill="${disc}" stroke-width="2.4"/>
<path d="M -15 -6 A 16 16 0 0 1 -6 -15" fill="none" stroke="${highlight}" stroke-width="2.4"/>
${icon}
</g>`, defs);
}

/** cannon / power: the antibody Y (sprite-pickup-antibody). */
const PICKUP_CANNON = badge('#FF6FA8', '#FFB5D2', `<path d="M 0 10 L 0 1 L -7.5 -8.5 M 0 1 L 7.5 -8.5" fill="none" stroke-width="8"/>
<path d="M 0 10 L 0 1 L -7.5 -8.5 M 0 1 L 7.5 -8.5" fill="none" stroke="#FFFFFF" stroke-width="4"/>
<circle cx="-7.5" cy="-8.5" r="3" fill="#FFFFFF" stroke-width="2"/>
<circle cx="7.5" cy="-8.5" r="3" fill="#FFFFFF" stroke-width="2"/>`);

/** split: one bolt forking into three, a stem and three bolts fanned from its top, on a canopy-blue disc. */
const PICKUP_SPLIT = badge('#4CB9D6', '#8EEBFF', `<path d="M 0 16 L 0 9" fill="none" stroke-width="6"/>
<path d="M 0 16 L 0 9" fill="none" stroke="#F4FFFB" stroke-width="2.6"/>
<g transform="translate(0 9)">
<g transform="rotate(-32) translate(0 -13) scale(0.6)">${SHOT_MARKUP}</g>
<g transform="rotate(32) translate(0 -13) scale(0.6)">${SHOT_MARKUP}</g>
<g transform="translate(0 -13) scale(0.6)">${SHOT_MARKUP}</g>
</g>`);

/** pierce: a bolt drilling through a ring (the ring's back half behind it, its front half over it), on an indigo disc. */
const RING_BACK = 'M -11 3 A 11 4.5 0 0 1 11 3';
const RING_FRONT = 'M -11 3 A 11 4.5 0 0 0 11 3';
const PICKUP_PIERCE = badge('#5B6CE0', '#A9B4FF', `<path d="${RING_BACK}" fill="none" stroke-width="5"/>
<path d="${RING_BACK}" fill="none" stroke="#A9B4FF" stroke-width="2.2"/>
<g transform="scale(0.7)">${SHOT_MARKUP}</g>
<path d="${RING_FRONT}" fill="none" stroke-width="5"/>
<path d="${RING_FRONT}" fill="none" stroke="#A9B4FF" stroke-width="2.2"/>`);

/** star: the gold capsule of a fully grown ship (every weapon maxed): a pearl star on amber, in a gold ring. */
const PICKUP_STAR = badge('#FFB547', '#FFE88A',
    '<polygon points="0,-11 2.65,-3.64 10.46,-3.4 4.28,1.39 6.47,8.9 0,4.5 -6.47,8.9 -4.28,1.39 -10.46,-3.4 -2.65,-3.64" '
    + 'transform="translate(0 1)" fill="#FFF4F8" stroke-width="2.4"/>', '', '#FFD84A');

/** laser (new): a mint beam rising from a teal emitter into a gold flare, on a pilot-violet disc. */
const PICKUP_LASER = badge('#B78CF0', '#E3D2FF', `<rect x="-4.5" y="-12" width="9" height="22" rx="4.5" fill="#62F5D2" stroke-width="2.4"/>
<rect x="-1.6" y="-10" width="3.2" height="18" rx="1.6" fill="#F4FFFB" stroke="none"/>
<rect x="-7.5" y="9" width="15" height="6" rx="2.5" fill="#14808C" stroke-width="2.2"/>
<g transform="translate(0 -12)" stroke="none">
<use href="#sp" transform="scale(1.05)" fill="#FFD84A"/>
<use href="#sp" transform="rotate(22.5) scale(0.5)" fill="#FFF4F8"/>
</g>`, SPARK_DEF);

/** electric: the lightning bolt (sprite-pickup-bolt). */
const PICKUP_ELECTRIC = badge('#FFC93C', '#FFE88A',
    '<polygon points="3,-14 -8,2 -1,2 -4,14 9,-4 2,-4" fill="#FFF4F8" stroke-width="2.6"/>');

/** missile: the rocket (sprite-pickup-missile). */
const PICKUP_MISSILE = badge('#25C9B5', '#8FF0E2',
    `<g transform="rotate(40) scale(0.78) translate(0 1)">${ROCKET_MARKUP}</g>`);

/** Keyed by badge id; which capsule wears which badge is spriteIds.ts PICKUP_SPRITE. */
export const PICKUP_ART: Readonly<Record<PickupArtId, SpriteArt>> = {
    'pickup-cannon': PICKUP_CANNON,
    'pickup-split': PICKUP_SPLIT,
    'pickup-pierce': PICKUP_PIERCE,
    'pickup-missile': PICKUP_MISSILE,
    'pickup-electric': PICKUP_ELECTRIC,
    'pickup-laser': PICKUP_LASER,
    'pickup-star': PICKUP_STAR,
};

// ---- drawn over an invader (origin = its centre, the same bob) ----

/** The carrier's mark: a gold ring with four sparkles, wide enough to sit outside the big bubble. */
export const CARRIER_RING: SpriteArt = art(box(-47, -47, 47, 47), `<circle r="44" fill="none" stroke="#21092B" stroke-width="6"/>
<circle r="44" fill="none" stroke="#FFD84A" stroke-width="3"/>
<g stroke="none">
<use href="#sp" transform="translate(31.1 -31.1)" fill="#FFD84A"/><use href="#sp" transform="translate(-31.1 31.1)" fill="#FFD84A"/>
<use href="#sp" transform="translate(-31.1 -31.1) scale(0.7)" fill="#FFF4F8"/><use href="#sp" transform="translate(31.1 31.1) scale(0.7)" fill="#FFF4F8"/>
</g>`, SPARK_DEF);

/** Bubble size 1: a thin light ring with a soft see-through fill and one highlight. */
export const BUBBLE_1: SpriteArt = art(box(-44, -44, 44, 44), `<circle r="42" fill="#BFF4FF" fill-opacity="0.16" stroke="#BFF4FF" stroke-width="2.5"/>
<path d="M -32 -20 A 37 37 0 0 1 -14 -34" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" opacity="0.85"/>`);

/** Bubble size 2: a thick double ring, a denser fill and two highlights. */
export const BUBBLE_2: SpriteArt = art(box(-46, -46, 46, 46), `<circle r="43.5" fill="#BFF4FF" fill-opacity="0.24" stroke="#BFF4FF" stroke-width="4"/>
<circle r="37.5" fill="none" stroke="#8EEBFF" stroke-width="2.5"/>
<path d="M -33 -21 A 39 39 0 0 1 -15 -36" fill="none" stroke="#FFFFFF" stroke-width="3.5" stroke-linecap="round" opacity="0.9"/>
<path d="M 27 26 A 37 37 0 0 1 18 32" fill="none" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round" opacity="0.6"/>`);
