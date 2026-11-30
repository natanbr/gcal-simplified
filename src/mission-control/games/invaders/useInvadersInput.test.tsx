// Left/right input: keys held and released, touch halves with several fingers,
// and everything let go when the game stops listening or the window loses focus.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Input } from './types';
import { useInvadersInput } from './useInvadersInput';

/** The zone is 200 px wide from x=0: left of 100 is the left half. */
const ZONE = { left: 0, width: 200 };
const LEFT_X = 50;
const RIGHT_X = 150;

let latest: Input | null = null;

/** `open`: the game overlay is open (blur is listened to); `enabled`: play is running (keys too). */
function Zone({ enabled, open = true }: { enabled: boolean; open?: boolean }) {
    const { input, pointer } = useInvadersInput(enabled, open);
    latest = input;
    return <div data-testid="zone" {...pointer} />;
}

function setup(enabled = true) {
    const utils = render(<Zone enabled={enabled} />);
    const zone = screen.getByTestId('zone');
    const rect: DOMRect = {
        x: ZONE.left, y: 0, left: ZONE.left, top: 0, width: ZONE.width, height: 300,
        right: ZONE.left + ZONE.width, bottom: 300, toJSON: () => ({}),
    };
    vi.spyOn(zone, 'getBoundingClientRect').mockReturnValue(rect);
    const input = () => {
        if (!latest) throw new Error('not rendered');
        return { left: latest.left, right: latest.right };
    };
    return { ...utils, zone, input, rerenderEnabled: (on: boolean) => utils.rerender(<Zone enabled={on} />) };
}

const key = (type: 'keyDown' | 'keyUp', k: string) => act(() => { fireEvent[type](window, { key: k }); });
const touch = (type: 'pointerDown' | 'pointerMove' | 'pointerUp' | 'pointerCancel', zone: HTMLElement, id: number, x: number) =>
    fireEvent[type](zone, { pointerId: id, pointerType: 'touch', clientX: x, button: 0 });

afterEach(() => {
    latest = null;
    vi.restoreAllMocks();
});

describe('useInvadersInput — keyboard', () => {
    it('arrows and A/D are held until released', () => {
        const { input } = setup();
        key('keyDown', 'ArrowLeft');
        expect(input()).toEqual({ left: true, right: false });
        key('keyUp', 'ArrowLeft');
        expect(input()).toEqual({ left: false, right: false });
        key('keyDown', 'd');
        expect(input()).toEqual({ left: false, right: true });
        key('keyDown', 'A');
        expect(input()).toEqual({ left: true, right: true });
        key('keyUp', 'D');
        key('keyUp', 'a');
        expect(input()).toEqual({ left: false, right: false });
    });

    it('other keys do nothing', () => {
        const { input } = setup();
        key('keyDown', ' ');
        key('keyDown', 'ArrowUp');
        expect(input()).toEqual({ left: false, right: false });
    });

    it('a window blur lets go of held keys', () => {
        const { input } = setup();
        key('keyDown', 'ArrowRight');
        act(() => { window.dispatchEvent(new Event('blur')); });
        expect(input()).toEqual({ left: false, right: false });
    });

    it('disabled: keys are not listened to, and disabling lets go of what was held', () => {
        const { input, rerenderEnabled } = setup(false);
        key('keyDown', 'ArrowLeft');
        expect(input()).toEqual({ left: false, right: false });
        rerenderEnabled(true);
        key('keyDown', 'ArrowLeft');
        expect(input().left).toBe(true);
        rerenderEnabled(false);
        expect(input()).toEqual({ left: false, right: false });
        rerenderEnabled(true); // a key is not held across a pause (its keyup may land elsewhere)
        expect(input()).toEqual({ left: false, right: false });
    });

    it('a closed game listens to nothing on the window', () => {
        const add = vi.spyOn(window, 'addEventListener');
        render(<Zone enabled={false} open={false} />);
        expect(add).not.toHaveBeenCalled();
    });

    it('the Input object the simulation reads keeps its identity', () => {
        const { rerenderEnabled } = setup();
        const first = latest;
        rerenderEnabled(false);
        rerenderEnabled(true);
        expect(latest).toBe(first);
    });
});

describe('useInvadersInput — holding a half of the zone', () => {
    it('holding the left half moves left, sliding to the right half moves right, lifting stops', () => {
        const { zone, input } = setup();
        touch('pointerDown', zone, 1, LEFT_X);
        expect(input()).toEqual({ left: true, right: false });
        touch('pointerMove', zone, 1, RIGHT_X);
        expect(input()).toEqual({ left: false, right: true });
        touch('pointerUp', zone, 1, RIGHT_X);
        expect(input()).toEqual({ left: false, right: false });
    });

    it('a cancelled pointer (palm rejection) and a pointer leaving release too', () => {
        const { zone, input } = setup();
        touch('pointerDown', zone, 1, LEFT_X);
        touch('pointerCancel', zone, 1, LEFT_X);
        expect(input()).toEqual({ left: false, right: false });
        touch('pointerDown', zone, 2, RIGHT_X);
        fireEvent.pointerLeave(zone, { pointerId: 2, pointerType: 'mouse', clientX: RIGHT_X });
        expect(input()).toEqual({ left: false, right: false });
    });

    it('a second finger takes over, and neither finger can stick a direction', () => {
        const { zone, input } = setup();
        touch('pointerDown', zone, 1, LEFT_X);
        touch('pointerDown', zone, 2, RIGHT_X);
        expect(input()).toEqual({ left: false, right: true });
        touch('pointerUp', zone, 2, RIGHT_X);
        expect(input()).toEqual({ left: true, right: false }); // finger 1 is still down
        touch('pointerUp', zone, 1, LEFT_X);
        expect(input()).toEqual({ left: false, right: false });

        touch('pointerDown', zone, 3, LEFT_X);
        touch('pointerDown', zone, 4, RIGHT_X);
        touch('pointerUp', zone, 3, LEFT_X);
        expect(input()).toEqual({ left: false, right: true });
        touch('pointerCancel', zone, 4, RIGHT_X);
        expect(input()).toEqual({ left: false, right: false });
    });

    it('a hovering mouse and a right-click do nothing', () => {
        const { zone, input } = setup();
        fireEvent.pointerMove(zone, { pointerId: 1, pointerType: 'mouse', clientX: LEFT_X });
        expect(input()).toEqual({ left: false, right: false });
        fireEvent.pointerDown(zone, { pointerId: 1, pointerType: 'mouse', clientX: LEFT_X, button: 2 });
        expect(input()).toEqual({ left: false, right: false });
        fireEvent.pointerDown(zone, { pointerId: 1, pointerType: 'mouse', clientX: LEFT_X, button: 0 });
        expect(input()).toEqual({ left: true, right: false });
    });

    it('a press while disabled is ignored', () => {
        const { zone, input, rerenderEnabled } = setup(false);
        touch('pointerDown', zone, 1, LEFT_X);
        expect(input()).toEqual({ left: false, right: false });
        rerenderEnabled(true);
        expect(input()).toEqual({ left: false, right: false });
    });

    // Changed deliberately (review 2026-11-26): disabling used to forget a held finger, so a child
    // holding through the level-clear banner or a quiz had to lift and press again to steer.
    it('a finger held across a pause steers again the moment play resumes, from where it is now', () => {
        const { zone, input, rerenderEnabled } = setup();
        touch('pointerDown', zone, 2, RIGHT_X);
        expect(input()).toEqual({ left: false, right: true });
        rerenderEnabled(false);
        expect(input()).toEqual({ left: false, right: false }); // paused: the sim reads nothing held
        touch('pointerMove', zone, 2, LEFT_X); // slid over during the pause
        expect(input()).toEqual({ left: false, right: false });
        rerenderEnabled(true);
        expect(input()).toEqual({ left: true, right: false });
    });

    it('a finger lifted (or cancelled) during the pause does not stick', () => {
        const { zone, input, rerenderEnabled } = setup();
        touch('pointerDown', zone, 1, LEFT_X);
        touch('pointerDown', zone, 2, RIGHT_X);
        rerenderEnabled(false);
        touch('pointerUp', zone, 2, RIGHT_X);
        touch('pointerCancel', zone, 1, LEFT_X);
        rerenderEnabled(true);
        expect(input()).toEqual({ left: false, right: false });
    });

    it('a window blur during the pause still lets go of every finger', () => {
        const { zone, input, rerenderEnabled } = setup();
        touch('pointerDown', zone, 1, LEFT_X);
        rerenderEnabled(false);
        act(() => { window.dispatchEvent(new Event('blur')); });
        rerenderEnabled(true);
        expect(input()).toEqual({ left: false, right: false });
    });

    it('a long touch hold or a right-click opens no context menu on the zone', () => {
        const { zone } = setup();
        expect(fireEvent.contextMenu(zone)).toBe(false); // false: the default was prevented
    });

    // Review of 0982653 (perf F3): every pointermove asked the zone for its rect (a layout read, up to 120 a
    // second per finger on a touch display). The split is measured at the press and kept.
    it('a held finger\'s moves read the zone\'s position once, at the press, not on every move', () => {
        const { zone, input } = setup();
        const measure = vi.mocked(zone.getBoundingClientRect);
        touch('pointerDown', zone, 1, LEFT_X);
        for (let i = 0; i < 20; i++) touch('pointerMove', zone, 1, i % 2 === 0 ? RIGHT_X : LEFT_X);
        expect(input()).toEqual({ left: true, right: false });
        touch('pointerMove', zone, 1, RIGHT_X);
        expect(input()).toEqual({ left: false, right: true });
        expect(measure).toHaveBeenCalledTimes(1);
    });

    it('after a window resize with a finger held, the next move measures the zone again (it may have moved)', () => {
        const { zone, input } = setup();
        touch('pointerDown', zone, 1, RIGHT_X);
        expect(input()).toEqual({ left: false, right: true });
        // The zone now starts at x 100: its split is 200, so x 150 is the left half.
        vi.mocked(zone.getBoundingClientRect).mockReturnValue({
            x: 100, y: 0, left: 100, top: 0, width: 200, height: 300, right: 300, bottom: 300, toJSON: () => ({}),
        });
        act(() => { window.dispatchEvent(new Event('resize')); });
        touch('pointerMove', zone, 1, 150);
        expect(input()).toEqual({ left: true, right: false });
    });

    it('captures the pointer so a finger sliding off the zone still lifts here', () => {
        const { zone } = setup();
        const capture = vi.fn();
        zone.setPointerCapture = capture;
        touch('pointerDown', zone, 7, LEFT_X);
        expect(capture).toHaveBeenCalledWith(7);
    });
});
