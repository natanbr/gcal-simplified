// ============================================================
// Microbe Patrol — 3 or 4 right: the +1 is in, pick one more.
// Owner's rule, 2026-12-01 (upgradeRules.ts): the 1-2 cards of the
// upgrade path's window, side by side in path order, large for a
// finger. It opens after the +1 was applied, so every card shows the
// levels as they are now. A card: the weapon's badge, the name, the
// next step's tile text (or the NEW ribbon and "New! Level 1"), and
// the pip row with the next pip highlighted. A maxed weapon never gets
// a card. "No thanks" keeps the +1 alone; a card not chosen stays
// first in line.
// Taps are ignored for a moment after it appears (useTapGuard): the
// finger that answered the last question is still on the glass. No
// timer and no auto-pick. Left/right arrows move the focus.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import { useRef, type KeyboardEvent } from 'react';
import type { WeaponId, WeaponLevels } from './types';
import { weaponMax } from './weaponTree';
import { WEAPON_BADGE_URL } from './hudArt';
import { WEAPON_INFO, ownedLevel, stepText } from './weaponInfo';
import { ScreenCard } from './InvadersScreens';
import { Pips } from './InvadersHud';
import { useTapGuard } from './useTapGuard';

const CARD = 'w-[200px] min-h-[200px]';
const NO_THANKS = 'min-h-[56px] min-w-[160px] rounded-2xl px-8 text-[20px] font-black text-white transition-colors '
    + 'bg-slate-600 hover:bg-slate-500';

interface UpgradePickProps {
    /** The weapon the base step raised; it already has its +1 and is never a card. */
    weapon: WeaponId;
    /** The cards, in path order (upgradeRules.scoreUpgradeQuiz): one or two. */
    choices: readonly WeaponId[];
    /** The levels now, the +1 included. */
    weapons: Readonly<WeaponLevels>;
    /** A card's weapon, or null for "No thanks". */
    onPick: (pick: WeaponId | null) => void;
}

interface CardProps {
    id: WeaponId;
    level: number;
    first: boolean;
    onPick: () => void;
    onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
    cardRef: (el: HTMLButtonElement | null) => void;
}

function PickCard({ id, level, first, onPick, onKeyDown, cardRef }: CardProps) {
    const info = WEAPON_INFO[id];
    const isNew = level === 0;
    const detail = isNew ? 'New! Level 1' : stepText(id, level + 1);
    return (
        <button
            ref={cardRef}
            type="button"
            data-weapon={id}
            aria-label={`${info.name}: ${detail}`}
            autoFocus={first}
            onClick={onPick}
            onKeyDown={onKeyDown}
            className={`relative ${CARD} flex flex-col items-center justify-center gap-2 rounded-3xl border-2 border-teal-300/40 bg-slate-900/80 px-3 py-4 text-center transition-colors hover:border-teal-300 hover:bg-slate-900 focus-visible:border-amber-300 focus-visible:outline-none`}
        >
            {isNew && (
                <span className="absolute -right-2 -top-2 rounded-full bg-amber-300 px-3 py-0.5 text-[15px] font-black tracking-[0.06em] text-slate-900">
                    NEW
                </span>
            )}
            <img src={WEAPON_BADGE_URL[id]} alt="" width={72} height={72} draggable={false} />
            <span className="text-[22px] font-black leading-tight text-slate-50">{info.name}</span>
            <span className="text-[18px] font-extrabold leading-tight text-amber-300">{detail}</span>
            <Pips weapon={id} level={level} next big />
        </button>
    );
}

export function UpgradePickScreen({ weapon, choices, weapons, onPick }: UpgradePickProps) {
    const guard = useTapGuard();
    const cards = useRef<(HTMLButtonElement | null)[]>([]);
    const shown = choices.filter(id => id !== weapon && ownedLevel(weapons, id) < weaponMax(id)).slice(0, 2);

    const onKeyDown = (from: number) => (event: KeyboardEvent<HTMLButtonElement>) => {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
        event.preventDefault();
        cards.current[from + (event.key === 'ArrowRight' ? 1 : -1)]?.focus();
    };

    return (
        <ScreenCard label="Pick one more">
            <h2 className="m-0 text-[30px] font-black text-slate-50">Great job!</h2>
            <p className="m-0 text-[22px] font-extrabold text-slate-200">{WEAPON_INFO[weapon].name} +1. Pick one more:</p>
            <div className="flex gap-4">
                {shown.map((id, i) => (
                    <PickCard
                        key={id}
                        id={id}
                        level={ownedLevel(weapons, id)}
                        first={i === 0}
                        onPick={guard(() => onPick(id))}
                        onKeyDown={onKeyDown(i)}
                        cardRef={el => { cards.current[i] = el; }}
                    />
                ))}
            </div>
            <button type="button" className={NO_THANKS} onClick={guard(() => onPick(null))}>No thanks</button>
        </ScreenCard>
    );
}
