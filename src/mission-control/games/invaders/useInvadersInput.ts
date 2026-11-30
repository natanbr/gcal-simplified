// ============================================================
// Microbe Patrol — the two controls: left and right, held.
// Keyboard: ArrowLeft / ArrowRight and A / D, held; keyup releases.
// Touch (the child's Windows touch display) or mouse: hold the LEFT
// or RIGHT half of the pointer zone. Each pointer is tracked by id and
// the most recent one held decides, so a palm or a second finger can
// neither stick a direction nor block the finger that is still down;
// `pointercancel` (Windows palm rejection) releases like a lift. A long
// touch hold opens no context menu.
// Everything writes into ONE stable `Input` object the simulation
// reads every step; nothing here is React state.
// Disabled (any phase but playing, or paused) the input reads nothing
// held and the keys are let go and not listened to, but a finger still
// down is remembered: it keeps being followed (a slide, a lift), and
// steers again the moment play resumes. A new press is not taken while
// disabled. While the game is open a window blur lets go of everything;
// closed, nothing is listened to on the window.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import { useCallback, useEffect, useMemo, useRef, type PointerEvent as ReactPointerEvent, type MouseEvent as ReactMouseEvent } from 'react';
import type { Input } from './types';

type Side = 'left' | 'right';

/** Spread on the element that is the pointer zone (it should also have `touch-action: none`). */
export interface InvadersPointerHandlers {
    onPointerDown(event: ReactPointerEvent<HTMLElement>): void;
    onPointerMove(event: ReactPointerEvent<HTMLElement>): void;
    onPointerUp(event: ReactPointerEvent<HTMLElement>): void;
    onPointerCancel(event: ReactPointerEvent<HTMLElement>): void;
    onPointerLeave(event: ReactPointerEvent<HTMLElement>): void;
    onLostPointerCapture(event: ReactPointerEvent<HTMLElement>): void;
    onContextMenu(event: ReactMouseEvent<HTMLElement>): void;
}

export interface InvadersInput {
    /** The object the simulation reads. Its identity never changes. */
    readonly input: Input;
    readonly pointer: InvadersPointerHandlers;
}

function keySide(key: string): Side | null {
    if (key === 'ArrowLeft' || key === 'a' || key === 'A') return 'left';
    if (key === 'ArrowRight' || key === 'd' || key === 'D') return 'right';
    return null;
}

/** Which half of the zone the pointer is over; the split is the zone's horizontal centre. */
function pointerSide(event: ReactPointerEvent<HTMLElement>): Side {
    const rect = event.currentTarget.getBoundingClientRect();
    return event.clientX < rect.left + rect.width / 2 ? 'left' : 'right';
}

interface HeldState {
    keyLeft: boolean;
    keyRight: boolean;
    /** Pointers held down on the zone, oldest first: the last one decides. */
    pointers: Map<number, Side>;
}

/**
 * `enabled`: play is running (the input steers, the keys are listened to).
 * `open`: the game is open (a window blur lets go of everything); defaults to `enabled`.
 */
export function useInvadersInput(enabled: boolean, open: boolean = enabled): InvadersInput {
    const inputRef = useRef<Input>({ left: false, right: false });
    const heldRef = useRef<HeldState>({ keyLeft: false, keyRight: false, pointers: new Map() });
    const enabledRef = useRef(enabled);
    enabledRef.current = enabled;

    const sync = useCallback(() => {
        const input = inputRef.current;
        if (!enabledRef.current) {
            input.left = false;
            input.right = false;
            return;
        }
        const held = heldRef.current;
        let side: Side | null = null;
        for (const s of held.pointers.values()) side = s;
        input.left = held.keyLeft || side === 'left';
        input.right = held.keyRight || side === 'right';
    }, []);

    const releaseKeys = useCallback(() => {
        heldRef.current.keyLeft = false;
        heldRef.current.keyRight = false;
        sync();
    }, [sync]);

    // Blur lets go of every finger too: a lift that happened elsewhere would otherwise stick.
    useEffect(() => {
        if (!open) return;
        const releaseAll = () => {
            heldRef.current.pointers.clear();
            releaseKeys();
        };
        window.addEventListener('blur', releaseAll);
        return () => window.removeEventListener('blur', releaseAll);
    }, [open, releaseKeys]);

    useEffect(() => {
        if (!enabled) {
            releaseKeys(); // and the input reads nothing held; the fingers are kept
            return;
        }
        sync(); // a finger held through the pause steers again at once
        const setKey = (event: KeyboardEvent, down: boolean) => {
            const side = keySide(event.key);
            if (side === null) return;
            event.preventDefault();
            if (side === 'left') heldRef.current.keyLeft = down;
            else heldRef.current.keyRight = down;
            sync();
        };
        const onKeyDown = (event: KeyboardEvent) => setKey(event, true);
        const onKeyUp = (event: KeyboardEvent) => setKey(event, false);
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        return () => {
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('keyup', onKeyUp);
            releaseKeys();
        };
    }, [enabled, releaseKeys, sync]);

    const pointer = useMemo<InvadersPointerHandlers>(() => {
        const release = (event: ReactPointerEvent<HTMLElement>) => {
            if (heldRef.current.pointers.delete(event.pointerId)) sync();
        };
        return {
            onPointerDown(event) {
                if (!enabledRef.current) return;
                if (event.pointerType === 'mouse' && event.button !== 0) return;
                const pointers = heldRef.current.pointers;
                // Re-inserted, so the newest finger is last and decides.
                pointers.delete(event.pointerId);
                pointers.set(event.pointerId, pointerSide(event));
                try {
                    // Keeps move/up coming here when the finger slides off the zone, or a screen covers it.
                    event.currentTarget.setPointerCapture(event.pointerId);
                } catch {
                    // Not capturable (a synthetic pointer, or an engine without capture): up/leave still release.
                }
                sync();
            },
            onPointerMove(event) {
                const pointers = heldRef.current.pointers;
                if (!pointers.has(event.pointerId)) return;
                const side = pointerSide(event);
                if (pointers.get(event.pointerId) === side) return;
                pointers.set(event.pointerId, side);
                sync();
            },
            onPointerUp: release,
            onPointerCancel: release,
            onPointerLeave: release,
            onLostPointerCapture: release,
            onContextMenu(event) {
                event.preventDefault();
            },
        };
    }, [sync]);

    return useMemo(() => ({ input: inputRef.current, pointer }), [pointer]);
}
