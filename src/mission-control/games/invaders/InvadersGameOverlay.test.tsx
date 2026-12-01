// The overlay shell end to end, with the real hook, canvas wiring and sim;
// only the render module (jsdom has no canvas), rAF and the clock are fake.
import { Profiler } from 'react';
import { MotionGlobalConfig } from 'framer-motion';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubEngine } from '../quiz/quizTestKit';
import type { Atlas } from './render/atlas';
import { forgetGameAssets } from './render/assets';
import type { Background } from './render/background';
import type { World } from './types';
import { HUD_EVERY_FRAMES } from './invadersSession';
import { InvadersGameOverlay } from './InvadersGameOverlay';
import { TAP_GUARD_MS } from './useTapGuard';
import {
    bombOnShip, capsuleOnShip, fakeRenderer, installFrameClock, type FakeRenderer, type FrameClock,
} from './__tests__/gameHarness';

const mocks = vi.hoisted(() => ({ loadAtlas: vi.fn(), createBackground: vi.fn(), createRenderer: vi.fn() }));
vi.mock('./render/atlas', async importOriginal => ({
    ...(await importOriginal<typeof import('./render/atlas')>()),
    loadAtlas: mocks.loadAtlas,
}));
vi.mock('./render/background', () => ({ createBackground: mocks.createBackground }));
vi.mock('./render/renderer', () => ({ createRenderer: mocks.createRenderer }));
vi.mock('../quiz/Fireworks', () => ({ Fireworks: () => null }));

let clock: FrameClock;
let renderer: FakeRenderer;

beforeEach(() => {
    forgetGameAssets();
    clock = installFrameClock();
    renderer = fakeRenderer();
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(900);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
    const atlas = (scale: number): Atlas => ({ image: document.createElement('canvas'), scale, frames: new Map() });
    const background: Background = { base: { image: document.createElement('canvas'), sw: 2, sh: 800, speed: 0 }, layers: [] };
    mocks.loadAtlas.mockImplementation((scale: number) => Promise.resolve(atlas(scale)));
    mocks.createBackground.mockReturnValue(background);
    mocks.createRenderer.mockReturnValue(renderer);
});
afterEach(() => {
    vi.useRealTimers();
    clock.restore();
    vi.restoreAllMocks();
});

/** The world the overlay is drawing (every draw is handed the live world). */
function drawnWorld(): World {
    const calls = renderer.render.mock.calls;
    if (calls.length === 0) throw new Error('nothing drawn yet');
    return calls[calls.length - 1][0];
}

async function openOverlay() {
    const engine = stubEngine();
    const onClose = vi.fn<(score: number) => void>();
    let commits = 0;
    const view = (open: boolean) => (
        <Profiler id="invaders" onRender={() => { commits += 1; }}>
            <InvadersGameOverlay open={open} onClose={onClose} engine={engine} />
        </Profiler>
    );
    const utils = render(view(true));
    await waitFor(() => expect(screen.getByRole('button', { name: '▶ Play' })).toBeEnabled());
    return { ...utils, engine, onClose, commits: () => commits, reopen: (open: boolean) => utils.rerender(view(open)) };
}

async function play() {
    const opened = await openOverlay();
    fireEvent.click(screen.getByRole('button', { name: '▶ Play' }));
    clock.frame();
    return opened;
}

describe('InvadersGameOverlay', () => {
    it('renders nothing while closed', () => {
        const { container } = render(<InvadersGameOverlay open={false} onClose={vi.fn()} engine={stubEngine()} />);
        expect(container.firstChild).toBeNull();
    });

    it('closed, it does no work at all: no asset load, no frame, no window or document listener', async () => {
        const onWindow = vi.spyOn(window, 'addEventListener');
        const onDocument = vi.spyOn(document, 'addEventListener');
        render(<InvadersGameOverlay open={false} onClose={vi.fn()} engine={stubEngine()} />);
        await act(async () => { await Promise.resolve(); });
        expect(mocks.loadAtlas).not.toHaveBeenCalled();
        expect(mocks.createBackground).not.toHaveBeenCalled();
        expect(clock.pending()).toBe(0);
        expect(onWindow).not.toHaveBeenCalled();
        expect(onDocument).not.toHaveBeenCalled();
    });

    it('a second game in the same Mission Control visit reuses the sprites and background built for the first (no second decode)', async () => {
        const { reopen } = await openOverlay();
        expect(mocks.loadAtlas).toHaveBeenCalledTimes(1);
        // The canvas unmounts once the closed overlay's exit animation ends; the overlay itself stays mounted.
        // Framer reads the frozen fake clock, so the exit is skipped rather than played.
        MotionGlobalConfig.skipAnimations = true;
        try {
            reopen(false);
            await waitFor(() => expect(screen.queryByLabelText('Microbe Patrol play field')).toBeNull());
        } finally {
            MotionGlobalConfig.skipAnimations = false;
        }
        reopen(true);
        await waitFor(() => expect(screen.getByRole('button', { name: '▶ Play' })).toBeEnabled());
        expect(mocks.loadAtlas).toHaveBeenCalledTimes(1);
        expect(mocks.createBackground).toHaveBeenCalledTimes(1);
        expect(mocks.createRenderer).toHaveBeenCalledTimes(2); // a new canvas needs its own renderer
    });

    // Review of 0982653 (perf F1): the kept canvases (29-117 MB) lived for the app's lifetime. Leaving Mission
    // Control unmounts this overlay, which now frees them at once (0 x 0); the next visit decodes again.
    it('leaving Mission Control (the overlay unmounts) frees the kept sprites and background; the next visit builds them again', async () => {
        const { unmount } = await openOverlay();
        const atlas = await (vi.mocked(mocks.loadAtlas).mock.results[0].value as Promise<Atlas>);
        const bg = vi.mocked(mocks.createBackground).mock.results[0].value as Background;
        const size = (image: CanvasImageSource) => (image instanceof HTMLCanvasElement ? [image.width, image.height] : null);
        expect(size(atlas.image)).toEqual([300, 150]);

        unmount();
        expect(size(atlas.image)).toEqual([0, 0]);
        expect(size(bg.base.image)).toEqual([0, 0]);

        await openOverlay();
        expect(mocks.loadAtlas).toHaveBeenCalledTimes(2);
    });

    it('a field that could not load offers Retry, which loads again (closing would burn the token)', async () => {
        mocks.loadAtlas.mockImplementationOnce(() => Promise.reject(new Error('decode failed')));
        const onClose = vi.fn();
        render(<InvadersGameOverlay open onClose={onClose} engine={stubEngine()} />);
        await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/could not load/));
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
        await waitFor(() => expect(screen.getByRole('button', { name: '▶ Play' })).toBeEnabled());
        expect(mocks.loadAtlas).toHaveBeenCalledTimes(2);
        expect(screen.queryByRole('alert')).toBeNull();
        expect(onClose).not.toHaveBeenCalled();
    });

    it('opens on the start screen; Play waits for the field, then starts the game', async () => {
        render(<InvadersGameOverlay open onClose={vi.fn()} engine={stubEngine()} />);
        expect(screen.getByRole('heading', { name: '🦠 Microbe Patrol' })).toBeDefined();
        expect(screen.getByText('Touch the left or right side to move!')).toBeDefined();
        expect(screen.getByText('Grab capsules, answer questions to power up!')).toBeDefined();
        expect(screen.getByRole('button', { name: 'Loading…' })).toBeDisabled();
        await waitFor(() => expect(screen.getByRole('button', { name: '▶ Play' })).toBeEnabled());

        fireEvent.click(screen.getByRole('button', { name: '▶ Play' }));
        expect(screen.queryByRole('button', { name: '▶ Play' })).toBeNull();
        clock.frame();
        expect(drawnWorld().frame).toBe(1);
        clock.frames(2);
        expect(drawnWorld().frame).toBe(3);
    });

    it('the Close button reports the final score, exactly once', async () => {
        const { onClose } = await play();
        drawnWorld().score = 1230;
        const close = screen.getByRole('button', { name: '✕ Close' });
        fireEvent.click(close);
        fireEvent.click(close);
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(onClose).toHaveBeenCalledWith(1230);
    });

    it('ESC reports the final score, exactly once, and stops the game', async () => {
        const { onClose } = await play();
        const world = drawnWorld();
        world.score = 470;
        fireEvent.keyDown(window, { key: 'Escape' });
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(onClose).toHaveBeenCalledWith(470);
        const frozen = world.frame;
        clock.frames(5);
        expect(world.frame).toBe(frozen);
    });

    it('a reopened game can be closed again (once per opening)', async () => {
        const { onClose, reopen } = await openOverlay();
        fireEvent.keyDown(window, { key: 'Escape' });
        reopen(false);
        reopen(true);
        await waitFor(() => expect(screen.getByRole('button', { name: '▶ Play' })).toBeEnabled());
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledTimes(2);
    });

    it(`the HUD re-renders only when its numbers change, on the ${HUD_EVERY_FRAMES}th frame`, async () => {
        const { commits } = await play(); // loop frame 1
        expect(screen.getByLabelText('Score 0').textContent).toBe('SCORE 000000');
        const before = commits();
        clock.frames(HUD_EVERY_FRAMES * 2 - 1); // frames 2..12, two HUD checks
        expect(commits()).toBe(before); // nothing changed: React did nothing

        drawnWorld().score = 4250;
        clock.frames(HUD_EVERY_FRAMES - 1); // frames 13..17
        expect(screen.queryByLabelText('Score 4250')).toBeNull();
        clock.frame();
        expect(screen.getByLabelText('Score 4250').textContent).toBe('SCORE 004250');
        expect(commits()).toBe(before + 1);
        expect(screen.getByLabelText('Level 1')).toBeDefined();
        expect(screen.getByRole('img', { name: '3 lives left' }).querySelectorAll('img')).toHaveLength(3);
    });

    it('a caught capsule opens the power-up quiz, at the level difficulty, over the stopped field', async () => {
        const { engine } = await play();
        expect(screen.getByRole('list', { name: 'Weapons' }).textContent).toBe('Power Cannon');
        capsuleOnShip(drawnWorld());
        clock.frame();
        expect(screen.getByRole('dialog', { name: '🧪 Power-up: Power Cannon +1' })).toBeDefined(); // the base step
        expect(screen.getByText('1 right: power-up! 3 right: one more!')).toBeDefined(); // what 1 and 3 right earn
        expect(engine.setDifficulty).toHaveBeenCalledWith(0, 0);
        expect(screen.getByText('1 + 1 =')).toBeDefined(); // the stub engine's question, served by our generator
    });

    it('after the first answer, the hint\'s line names the cards 3 right adds: the path\'s next two', async () => {
        await play();
        capsuleOnShip(drawnWorld());
        clock.frame();
        expect(screen.queryByText('3 right: Drill Shot or Rockets!')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: '2' }));
        fireEvent.click(screen.getByRole('button', { name: '✓' }));
        expect(screen.queryByText('1 right: power-up! 3 right: one more!')).toBeNull();
        expect(screen.getByText('3 right: Drill Shot or Rockets!')).toBeDefined();
    });

    it('a wrong first answer does not end the quiz: the right answer shows, then the second question, the cards still named', async () => {
        await play();
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        capsuleOnShip(drawnWorld());
        clock.frame();
        fireEvent.click(screen.getByRole('button', { name: '3' })); // 1 + 1 is 2
        fireEvent.click(screen.getByRole('button', { name: '✓' }));
        expect(screen.getByText('The answer is 2')).toBeDefined();
        expect(screen.getByText('3 right: Drill Shot or Rockets!')).toBeDefined(); // 3 of the 3 left can still be right
        act(() => { vi.advanceTimersByTime(QUIZ_REVEAL_MS); });
        expect(screen.getByLabelText('Question 2: not answered yet')).toBeDefined();
        expect(screen.queryByRole('status')).toBeNull(); // no result line: the quiz goes on
        expect(screen.getByRole('button', { name: '✓' })).toBeDefined();
    });

    it('out of lives: "Another round?" with Another round and Done; a tap at once is ignored, then Done closes with the score', async () => {
        const { onClose } = await play();
        const world = drawnWorld();
        world.score = 990;
        world.lives = 1;
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        bombOnShip(world);
        clock.frame();
        expect(screen.getByText('Another round? Answer 3 of 4 right.')).toBeDefined();
        expect(screen.getByRole('button', { name: 'Another round' })).toBeDefined();
        fireEvent.click(screen.getByRole('button', { name: 'Done' })); // the finger still mashing the field
        expect(onClose).not.toHaveBeenCalled();
        afterTapGuard();
        fireEvent.click(screen.getByRole('button', { name: 'Done' }));
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(onClose).toHaveBeenCalledWith(990);
    });

    it('Another round opens the continue quiz', async () => {
        await play();
        const world = drawnWorld();
        world.lives = 1;
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        bombOnShip(world);
        clock.frame();
        afterTapGuard();
        act(() => { fireEvent.click(screen.getByRole('button', { name: 'Another round' })); });
        expect(screen.getByRole('dialog', { name: '🔁 Another round? 3 of 4 right!' })).toBeDefined();
        expect(screen.queryByText('1 right: power-up! 3 right: one more!')).toBeNull(); // the upgrade quiz's hint, not this quiz's
    });

    it('a blurred window shows "Paused — touch to continue"; focus alone keeps it, a touch plays on', async () => {
        await play();
        const world = drawnWorld();
        act(() => { window.dispatchEvent(new Event('blur')); });
        const card = screen.getByRole('button', { name: 'Paused — touch to continue' });
        const frozen = world.frame;
        act(() => { window.dispatchEvent(new Event('focus')); });
        clock.frames(3);
        expect(world.frame).toBe(frozen);
        fireEvent.click(card);
        expect(screen.queryByRole('button', { name: 'Paused — touch to continue' })).toBeNull();
        clock.frame();
        expect(world.frame).toBe(frozen + 1);
    });
});

/** QuizBatchOverlay's reveal after a miss the run goes on from (QuizBatchOverlay.tsx REVEAL_MS). */
const QUIZ_REVEAL_MS = 1800;

/** Past the "Another round?" screen's tap guard (fake setTimeout installed before it appeared). */
function afterTapGuard(): void {
    act(() => { vi.advanceTimersByTime(TAP_GUARD_MS); });
}
