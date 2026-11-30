// ============================================================
// Microbe Patrol — 4 of 4 right: the +1 is in, pick one more.
// design-v2-weapons.md section 8. Opens after the capsule's +1 was
// applied, so every tile shows the levels as they are now. A 3 x 2
// grid of fixed slots in WEAPON_IDS order (a weapon always sits in
// the same place); only the choices get a tile, and a maxed weapon
// never does. A tile: the capsule badge, the name, the next step's
// tile text (or the NEW ribbon and "New! Level 1"), and the pip row
// with the next pip highlighted. "No thanks" keeps the +1 alone.
// Taps are ignored for a moment after it appears (useTapGuard): the
// finger that answered the last question is still on the glass. No
// timer and no auto-pick. Arrow keys move the focus (Enter picks).
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import { useRef, type KeyboardEvent } from 'react';
import { WEAPON_IDS, type WeaponId, type WeaponLevels } from './types';
import { weaponMax } from './weaponTree';
import { WEAPON_BADGE_URL } from './hudArt';
import { WEAPON_INFO, ownedLevel, stepText } from './weaponInfo';
import { ScreenCard } from './InvadersScreens';
import { Pips } from './InvadersHud';
import { useTapGuard } from './useTapGuard';

/** Tiles per row of the grid. */
const COLUMNS = 3;
const SLOT = 'w-[150px] min-h-[136px]';
const NO_THANKS = 'min-h-[56px] min-w-[160px] rounded-2xl px-8 text-[20px] font-black text-white transition-colors '
    + 'bg-slate-600 hover:bg-slate-500';

interface UpgradePickProps {
    /** The capsule's weapon, which already got its +1. */
    weapon: WeaponId;
    /** The weapons that may take one more +1 (upgradeRules.scoreUpgradeQuiz). */
    choices: readonly WeaponId[];
    /** The levels now, the +1 included. */
    weapons: Readonly<WeaponLevels>;
    /** A tile's weapon, or null for "No thanks". */
    onPick: (pick: WeaponId | null) => void;
}

interface TileProps {
    id: WeaponId;
    level: number;
    first: boolean;
    onPick: () => void;
    onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
    tileRef: (el: HTMLButtonElement | null) => void;
}

function PickTile({ id, level, first, onPick, onKeyDown, tileRef }: TileProps) {
    const info = WEAPON_INFO[id];
    const isNew = level === 0;
    const detail = isNew ? 'New! Level 1' : stepText(id, level + 1);
    return (
        <button
            ref={tileRef}
            type="button"
            data-weapon={id}
            aria-label={`${info.name}: ${detail}`}
            autoFocus={first}
            onClick={onPick}
            onKeyDown={onKeyDown}
            className={`relative ${SLOT} flex flex-col items-center gap-1.5 rounded-3xl border-2 border-teal-300/40 bg-slate-900/80 px-2 py-2.5 text-center transition-colors hover:border-teal-300 hover:bg-slate-900 focus-visible:border-amber-300 focus-visible:outline-none`}
        >
            {isNew && (
                <span className="absolute -right-2 -top-2 rounded-full bg-amber-300 px-2.5 py-0.5 text-[13px] font-black tracking-[0.06em] text-slate-900">
                    NEW
                </span>
            )}
            <img src={WEAPON_BADGE_URL[id]} alt="" width={48} height={48} draggable={false} />
            <span className="text-[17px] font-black leading-tight text-slate-50">{info.name}</span>
            <span className="text-[15px] font-extrabold leading-tight text-amber-300">{detail}</span>
            <Pips weapon={id} level={level} next big />
        </button>
    );
}

/** The slot a key moves the focus to, or -1 to stay. `open[i]` says whether slot i holds a tile. */
function nextSlot(key: string, from: number, open: readonly boolean[]): number {
    if (key === 'ArrowRight' || key === 'ArrowLeft') {
        const dir = key === 'ArrowRight' ? 1 : -1;
        for (let i = from + dir; i >= 0 && i < open.length; i += dir) if (open[i]) return i;
        return -1;
    }
    if (key === 'ArrowDown' || key === 'ArrowUp') {
        const to = from + (key === 'ArrowDown' ? COLUMNS : -COLUMNS);
        return to >= 0 && to < open.length && open[to] ? to : -1;
    }
    return -1;
}

export function UpgradePickScreen({ weapon, choices, weapons, onPick }: UpgradePickProps) {
    const guard = useTapGuard();
    const tiles = useRef<(HTMLButtonElement | null)[]>([]);
    const levels = WEAPON_IDS.map(id => ownedLevel(weapons, id));
    const open = WEAPON_IDS.map((id, i) => choices.includes(id) && levels[i] < weaponMax(id));
    const firstOpen = open.indexOf(true);

    const onKeyDown = (from: number) => (event: KeyboardEvent<HTMLButtonElement>) => {
        const to = nextSlot(event.key, from, open);
        if (event.key.startsWith('Arrow')) event.preventDefault();
        if (to >= 0) tiles.current[to]?.focus();
    };

    return (
        <ScreenCard label="Pick one more">
            <h2 className="m-0 text-[30px] font-black text-slate-50">All 4 right!</h2>
            <p className="m-0 text-[22px] font-extrabold text-slate-200">{WEAPON_INFO[weapon].name} +1. Pick one more:</p>
            <div className="grid grid-cols-3 gap-3">
                {WEAPON_IDS.map((id, i) => (open[i] ? (
                    <PickTile
                        key={id}
                        id={id}
                        level={levels[i]}
                        first={i === firstOpen}
                        onPick={guard(() => onPick(id))}
                        onKeyDown={onKeyDown(i)}
                        tileRef={el => { tiles.current[i] = el; }}
                    />
                ) : (
                    <div key={id} aria-hidden="true" className={SLOT} />
                )))}
            </div>
            <button type="button" className={NO_THANKS} onClick={guard(() => onPick(null))}>No thanks</button>
        </ScreenCard>
    );
}
