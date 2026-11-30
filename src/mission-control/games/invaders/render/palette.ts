// ============================================================
// Microbe Patrol — the renderer's own colours
// What the per-frame path paints with fillRect / stroke (the health
// bar, laser beams, electric arcs, letterbox bars, the hook's danger
// strip and safe lane) and the hit-flash
// and ice tints the atlas bakes once. Values from the mockup's palette.
// A canvas draw palette (CLAUDE.md → Styling): ctx.fillStyle cannot
// resolve var(--mc-*), so this constant IS the token source here.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

export const PALETTE = {
    /** Ink outline; also the health bar's track. */
    ink: '#21092B',
    hpFull: '#FF5470',
    hpEmpty: '#3A1A48',
    /** Laser beam: soft glow, mint body, white core. */
    beamBody: '#62F5D2',
    beamCore: '#F4FFFB',
    /** Electric arc: gold glow, pearl core. */
    arcGlow: '#FFC93C',
    arcCore: '#FFF4F8',
    /** Bars beside the play field when the canvas is not 3:4 (the HUD panel colour). */
    letterbox: '#12061A',
    /** Hit flash, baked over each enemy sprite in the atlas. */
    flash: '#FFFFFF',
    /** Ice (a Freeze missile stopped its bombs), baked over each enemy sprite in the atlas. */
    ice: '#A8E6FF',
    /** A hook is coming (drawPaths.ts): the ship's band it sweeps (the health bar's red), and the free lane (the beam's mint). */
    danger: '#FF5470',
    safe: '#62F5D2',
} as const;

/** How white the hit-flash variant is: 1 = a flat white silhouette. */
export const FLASH_STRENGTH = 0.85;
/** How icy the iced variant is: half, so the germ stays recognisable under the ice. */
export const ICE_STRENGTH = 0.5;
