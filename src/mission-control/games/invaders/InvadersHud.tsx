// ============================================================
// Microbe Patrol — the HUD (React; the canvas draws none of it)
// Mockup order (theme-microbe-patrol.svg, group "hud"): lives as
// life icons, SCORE as six digits, LEVEL n; then the weapons owned,
// each as its capsule badge with one pip per level of its track (a dot
// for a main step, a diamond for a sub step). Re-renders only when
// useInvadersGame pushes new numbers (at most every 6th frame).
// Colours: the dark game-overlay Tailwind classes the other games use.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import { memo } from 'react';
import { WEAPON_IDS, WEAPON_TRACK, type TrackStep, type WeaponId, type WeaponLevels } from './types';
import type { InvadersHud as HudNumbers } from './invadersSession';
import { LIFE_ICON_URL, WEAPON_BADGE_URL } from './hudArt';
import { WEAPON_INFO, ownedLevel } from './weaponInfo';
import { stageOf } from './weaponTree';

const SCORE_DIGITS = 6;

/** Lives, score and level: one row, big enough to read from across the room. */
export const InvadersHud = memo(function InvadersHud({ hud }: { hud: HudNumbers }) {
    const score = String(Math.max(0, Math.floor(hud.score))).padStart(SCORE_DIGITS, '0');
    const lives = Math.max(0, hud.lives);
    return (
        <div className="flex items-center gap-6 font-black tracking-[0.06em]" data-testid="invaders-hud">
            <div className="flex items-center gap-1.5" role="img" aria-label={`${lives} ${lives === 1 ? 'life' : 'lives'} left`}>
                {Array.from({ length: lives }, (_, i) => (
                    <img key={i} src={LIFE_ICON_URL} alt="" width={32} height={30} draggable={false} />
                ))}
            </div>
            <div className="text-[24px] leading-none tabular-nums" aria-label={`Score ${hud.score}`}>
                <span className="text-teal-300">SCORE</span> <span className="text-slate-50">{score}</span>
            </div>
            <div className="text-[24px] leading-none tabular-nums" aria-label={`Level ${hud.level}`}>
                <span className="text-teal-300">LEVEL</span> <span className="text-amber-300">{hud.level}</span>
            </div>
        </div>
    );
});

type PipState = 'on' | 'next' | 'off';

const PIP_SHAPE: Readonly<Record<TrackStep, { small: string; big: string }>> = {
    /** A main step: a round dot. */
    main: { small: 'w-[7px] h-[7px] rounded-full', big: 'w-[10px] h-[10px] rounded-full' },
    /** A sub step: a small diamond, about as wide across as the dot. */
    sub: { small: 'w-[5px] h-[5px] rotate-45', big: 'w-[7px] h-[7px] rotate-45' },
};

const PIP_FILL: Readonly<Record<PipState, string>> = {
    on: 'bg-teal-300 border-teal-300',
    next: 'bg-amber-300/50 border-amber-300',
    off: 'bg-transparent border-teal-300/60',
};

/**
 * A weapon's level as one pip per level of its track (WEAPON_TRACK: 3, 5, 7 or 10): a dot for a main
 * step, a diamond for a sub step; reached = filled, not reached = outlined. `next` highlights the pip
 * the next +1 fills (none at the max); `big` for the pick screen's tiles. The level is clamped to the track.
 */
export function Pips({ weapon, level, next = false, big = false }: { weapon: WeaponId; level: number; next?: boolean; big?: boolean }) {
    const track: readonly TrackStep[] = WEAPON_TRACK[weapon];
    const { main, sub } = stageOf(weapon, level);
    const reached = main + sub;
    const stateOf = (i: number): PipState => (i < reached ? 'on' : next && i === reached ? 'next' : 'off');
    return (
        <div className="flex items-center gap-[3px]" aria-hidden="true">
            {track.map((step, i) => (
                <span
                    key={i}
                    data-step={step}
                    data-state={stateOf(i)}
                    className={`block shrink-0 border-[1.5px] ${big ? PIP_SHAPE[step].big : PIP_SHAPE[step].small} ${PIP_FILL[stateOf(i)]}`}
                />
            ))}
        </div>
    );
}

/** The weapons owned (the cannon always), in WEAPON_IDS order, each with its badge, name and level pips. */
export const WeaponStrip = memo(function WeaponStrip({ weapons }: { weapons: Readonly<WeaponLevels> }) {
    const owned = WEAPON_IDS.filter(id => ownedLevel(weapons, id) > 0);
    return (
        <ul
            aria-label="Weapons"
            className="absolute right-5 top-5 z-10 flex flex-col gap-3 m-0 p-0 list-none pointer-events-none"
        >
            {owned.map(id => {
                const level = ownedLevel(weapons, id);
                return (
                    <li
                        key={id}
                        data-weapon={id}
                        aria-label={`${WEAPON_INFO[id].name} level ${level}`}
                        className="flex items-center gap-3 rounded-2xl bg-slate-900/70 border border-teal-300/30 py-1.5 pl-1.5 pr-4"
                    >
                        <img src={WEAPON_BADGE_URL[id]} alt="" width={44} height={44} draggable={false} />
                        <div className="flex flex-col gap-1">
                            <span className="text-[15px] font-extrabold leading-none text-slate-50">{WEAPON_INFO[id].name}</span>
                            <Pips weapon={id} level={level} />
                        </div>
                    </li>
                );
            })}
        </ul>
    );
});
