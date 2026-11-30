// ============================================================
// Microbe Patrol glue tests — a fake frame clock and world staging.
// requestAnimationFrame / cancelAnimationFrame are replaced by a queue
// the test runs by hand (each callback is handed the frame timestamp,
// as the browser does), and performance.now() by a clock it moves, so
// a test decides exactly when a frame happens and how long it took.
// The staging helpers put the REAL simulation one step away from an
// event (a capsule on the ship, a bomb on the ship, an empty formation).
// Test-only by location (__tests__/), see test-kit-boundary.test.ts.
// ============================================================

import { act } from '@testing-library/react';
import { vi, type Mock } from 'vitest';
import { STEP_MS, type CapsuleKind, type World } from '../types';
import { capsuleKindOf } from '../upgradePath';
import { rungSpec } from '../levels';
import type { Renderer } from '../render/renderer';

export interface FrameClock {
    /** Frame callbacks waiting to run. */
    pending(): number;
    /**
     * Moves the clock by `ms`, then runs every waiting frame once (inside act), handing each
     * the frame's timestamp. `lateBy`: performance.now() reads that much later while they run
     * (a callback that started late), though the frame's timestamp does not move.
     */
    frame(ms?: number, lateBy?: number): void;
    frames(count: number, ms?: number): void;
    /** Moves the clock only: time passing with no frame (a stall, a hidden window). */
    advance(ms: number): void;
    restore(): void;
}

export function installFrameClock(): FrameClock {
    let now = 1000;
    let nextId = 1;
    const queue = new Map<number, FrameRequestCallback>();
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback): number => {
        const id = nextId++;
        queue.set(id, callback);
        return id;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number): void => {
        queue.delete(id);
    });
    let late = 0;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => now + late);
    const frame = (ms: number = STEP_MS, lateBy = 0) => {
        now += ms;
        const due = [...queue.values()];
        queue.clear();
        late = lateBy;
        try {
            act(() => {
                for (const callback of due) callback(now);
            });
        } finally {
            late = 0;
        }
    };
    return {
        pending: () => queue.size,
        frame,
        frames(count, ms = STEP_MS) {
            for (let i = 0; i < count; i++) frame(ms);
        },
        advance(ms) {
            now += ms;
        },
        restore() {
            clock.mockRestore();
            vi.unstubAllGlobals();
        },
    };
}

export interface FakeRenderer extends Renderer {
    readonly resize: Mock<(cssW: number, cssH: number, dpr: number) => void>;
    readonly render: Mock<(world: World) => void>;
    readonly dispose: Mock<() => void>;
}

/** A renderer that only records: the loop and the canvas draw through it. */
export function fakeRenderer(): FakeRenderer {
    return { resize: vi.fn(), render: vi.fn(), dispose: vi.fn() };
}

/** A capsule right on the ship: the next step catches it. It holds what the sim would drop (v4), unless told otherwise. */
export function capsuleOnShip(world: World, kind: CapsuleKind = capsuleKindOf(world.weapons)): void {
    const p = world.pickups[0];
    p.active = true;
    p.capsule = kind;
    p.x = world.ship.x;
    p.y = world.ship.y;
}

/** A bomb right on an unprotected ship: the next step costs a life. */
export function bombOnShip(world: World): void {
    world.ship.invulnerable = 0;
    const b = world.bombs[0];
    b.active = true;
    b.kind = 'toxin';
    b.x = world.ship.x;
    b.y = world.ship.y;
    b.vy = 0;
}

/** Every invader gone and the rung's last wave on screen: the next step reports the level clear. */
export function clearFormation(world: World): void {
    for (const e of world.enemies) e.active = false;
    world.wave = rungSpec(world.rung).waves.length - 1;
    world.waveDelay = 0;
}

/** Hides or shows the document, and tells it (as a tab switch or a minimise would). */
export function setVisibility(state: DocumentVisibilityState): void {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
    act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
    });
}

/** Back to jsdom's own visibilityState (call in afterEach after setVisibility). */
export function resetVisibility(): void {
    Reflect.deleteProperty(document, 'visibilityState');
}
