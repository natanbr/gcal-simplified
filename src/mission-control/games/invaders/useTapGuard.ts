// ============================================================
// Microbe Patrol — taps ignored for a moment after a screen appears.
// A child still mashing the field when the last life went, or when the
// quiz ended, must not answer the screen that pops up under the finger
// ("Done" would end the game). The buttons look ready at once; a tap
// in the first TAP_GUARD_MS after mounting does nothing. One
// setTimeout per mount, cleared on unmount; nothing re-renders.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import { useCallback, useEffect, useRef } from 'react';

export const TAP_GUARD_MS = 500;

/** Wraps a handler so it does nothing until TAP_GUARD_MS after this component mounted. */
export function useTapGuard(): <A extends unknown[]>(handler: (...args: A) => void) => (...args: A) => void {
    const armed = useRef(false);
    useEffect(() => {
        armed.current = false;
        const timer = setTimeout(() => {
            armed.current = true;
        }, TAP_GUARD_MS);
        return () => clearTimeout(timer);
    }, []);
    return useCallback(<A extends unknown[]>(handler: (...args: A) => void) => (...args: A) => {
        if (armed.current) handler(...args);
    }, []);
}
