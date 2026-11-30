// InvadersCanvas with the render module mocked (jsdom has no canvas): sizing,
// one atlas per scale, the renderer's lifetime, and the still frame that keeps
// the field from going blank whenever the loop is not running.
import type { MutableRefObject } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { atlasScaleFor, type Atlas } from './render/atlas';
import { forgetGameAssets } from './render/assets';
import type { Background } from './render/background';
import type { Renderer } from './render/renderer';
import type { World } from './types';
import { createRng } from './rng';
import { newGameWorld } from './invadersSession';
import { InvadersCanvas, type CanvasStatus } from './InvadersCanvas';
import { fakeRenderer, type FakeRenderer } from './__tests__/gameHarness';

const mocks = vi.hoisted(() => ({
    loadAtlas: vi.fn(),
    createBackground: vi.fn(),
    createRenderer: vi.fn(),
}));
vi.mock('./render/atlas', async importOriginal => {
    const real = await importOriginal<typeof import('./render/atlas')>();
    // atlasScaleFor runs on every render of the canvas once it is sized: the render counter.
    return { ...real, loadAtlas: mocks.loadAtlas, atlasScaleFor: vi.fn(real.atlasScaleFor) };
});
vi.mock('./render/background', () => ({ createBackground: mocks.createBackground }));
vi.mock('./render/renderer', () => ({ createRenderer: mocks.createRenderer }));

const fakeAtlas = (scale: number): Atlas => ({ image: document.createElement('canvas'), scale, frames: new Map() });
const fakeBackground = (): Background => ({
    base: { image: document.createElement('canvas'), sw: 2, sh: 800, speed: 0 },
    layers: [],
});

/** The zone's CSS size, as the browser would lay it out. */
let zoneSize = { w: 900, h: 600 };
let observed: Array<() => void> = [];
let renderers: FakeRenderer[] = [];

beforeEach(() => {
    forgetGameAssets();
    zoneSize = { w: 900, h: 600 };
    observed = [];
    renderers = [];
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => zoneSize.w);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => zoneSize.h);
    vi.stubGlobal('ResizeObserver', class {
        private readonly callback: () => void;
        constructor(callback: () => void) { this.callback = callback; }
        observe() { observed.push(this.callback); }
        unobserve() {}
        disconnect() { observed = observed.filter(c => c !== this.callback); }
    });
    mocks.loadAtlas.mockImplementation((scale: number) => Promise.resolve(fakeAtlas(scale)));
    mocks.createBackground.mockImplementation(fakeBackground);
    mocks.createRenderer.mockImplementation(() => {
        const r = fakeRenderer();
        renderers.push(r);
        return r;
    });
});
afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    mocks.loadAtlas.mockReset();
    mocks.createBackground.mockReset();
    mocks.createRenderer.mockReset();
});

const noPointer = {
    onPointerDown: vi.fn(), onPointerMove: vi.fn(), onPointerUp: vi.fn(),
    onPointerCancel: vi.fn(), onPointerLeave: vi.fn(), onLostPointerCapture: vi.fn(), onContextMenu: vi.fn(),
};

interface ViewProps { running: boolean; phase: string; attempt?: number }

function setup({ running = false, phase = 'waiting' } = {}) {
    const world = newGameWorld(createRng(3));
    const worldRef: MutableRefObject<World> = { current: world };
    const rendererRef: MutableRefObject<Renderer | null> = { current: null };
    const onStatus = vi.fn<(status: CanvasStatus) => void>();
    const view = (p: ViewProps) => (
        <InvadersCanvas
            worldRef={worldRef} rendererRef={rendererRef} running={p.running} phase={p.phase}
            attempt={p.attempt ?? 0} pointer={noPointer} onStatus={onStatus}
        />
    );
    const utils = render(view({ running, phase }));
    return { ...utils, world, rendererRef, onStatus, rerenderWith: (p: ViewProps) => utils.rerender(view(p)) };
}

const ready = () => waitFor(() => expect(renderers.length).toBeGreaterThan(0));

describe('InvadersCanvas', () => {
    it('says loading until the atlas is ready, then draws the field once and reports ready', async () => {
        const { world, rendererRef, onStatus } = setup();
        expect(screen.getByRole('status').textContent).toBe('Loading…');
        expect(onStatus).toHaveBeenLastCalledWith('loading');
        await ready();
        const r = renderers[0];
        expect(rendererRef.current).toBe(r);
        expect(r.render).toHaveBeenCalledWith(world);
        expect(onStatus).toHaveBeenLastCalledWith('ready');
        expect(screen.queryByRole('status')).toBeNull();
    });

    it('fits a 3:4 field into the zone and sizes the backing store for the device pixel ratio', async () => {
        vi.spyOn(window, 'devicePixelRatio', 'get').mockReturnValue(1.5);
        setup();
        await ready();
        const canvas = screen.getByLabelText('Microbe Patrol play field');
        // 900 x 600 zone: the height limits, 600 tall -> 450 wide.
        expect(canvas.style.width).toBe('450px');
        expect(canvas.style.height).toBe('600px');
        expect(renderers[0].resize).toHaveBeenLastCalledWith(450, 600, 1.5);
        // 450 css px * 1.5 / 600 world px = 1.125 canvas px per world px -> atlas scale 1.5.
        expect(mocks.loadAtlas).toHaveBeenCalledTimes(1);
        expect(mocks.loadAtlas).toHaveBeenCalledWith(1.5);
        expect(mocks.createBackground).toHaveBeenCalledWith(1.5);
    });

    it('draws one still frame per phase change while the loop is stopped, none while it runs', async () => {
        const { rerenderWith } = setup();
        await ready();
        const r = renderers[0];
        const drawn = r.render.mock.calls.length;
        rerenderWith({ running: false, phase: 'upgrade-quiz' });
        expect(r.render).toHaveBeenCalledTimes(drawn + 1);
        rerenderWith({ running: true, phase: 'playing' });
        expect(r.render).toHaveBeenCalledTimes(drawn + 1);
        rerenderWith({ running: false, phase: 'level-clear' });
        expect(r.render).toHaveBeenCalledTimes(drawn + 2);
    });

    it('a parent re-render with the same props (the HUD push every 6th frame) does not re-render the field', async () => {
        const { rerenderWith } = setup();
        await ready();
        const renders = vi.mocked(atlasScaleFor).mock.calls.length;
        expect(renders).toBeGreaterThan(0); // precondition: the counter counts
        rerenderWith({ running: false, phase: 'waiting' });
        rerenderWith({ running: false, phase: 'waiting' });
        expect(vi.mocked(atlasScaleFor).mock.calls.length).toBe(renders);
        rerenderWith({ running: true, phase: 'playing' });
        expect(vi.mocked(atlasScaleFor).mock.calls.length).toBeGreaterThan(renders);
    });

    it('a resize redraws at the new size; a new atlas scale swaps the renderer and disposes the old one', async () => {
        const { rendererRef } = setup();
        await ready();
        const first = renderers[0];
        zoneSize = { w: 900, h: 640 }; // same scale (1): only a resize
        act(() => observed.forEach(c => c()));
        expect(first.resize).toHaveBeenLastCalledWith(480, 640, 1);
        expect(mocks.loadAtlas).toHaveBeenCalledTimes(1);

        zoneSize = { w: 2000, h: 1600 }; // 1200 x 1600 field: 2 canvas px per world px
        act(() => observed.forEach(c => c()));
        await waitFor(() => expect(renderers).toHaveLength(2));
        expect(mocks.loadAtlas).toHaveBeenLastCalledWith(2);
        expect(first.dispose).toHaveBeenCalledTimes(1);
        expect(rendererRef.current).toBe(renderers[1]);
        expect(renderers[1].resize).toHaveBeenLastCalledWith(1200, 1600, 1);
    });

    it('unmounting disposes the renderer and clears the shared ref', async () => {
        const { unmount, rendererRef } = setup();
        await ready();
        unmount();
        expect(renderers[0].dispose).toHaveBeenCalledTimes(1);
        expect(rendererRef.current).toBeNull();
    });

    it('unmounting before the atlas arrives builds nothing', async () => {
        let resolve: (atlas: Atlas) => void = () => {};
        mocks.loadAtlas.mockImplementation(() => new Promise<Atlas>(r => { resolve = r; }));
        const { unmount } = setup();
        unmount();
        await act(async () => { resolve(fakeAtlas(1)); });
        expect(mocks.createBackground).not.toHaveBeenCalled();
        expect(mocks.createRenderer).not.toHaveBeenCalled();
    });

    it('an atlas that cannot load says so and reports failed', async () => {
        mocks.loadAtlas.mockImplementation(() => Promise.reject(new Error('decode failed')));
        const { onStatus } = setup();
        await waitFor(() => expect(onStatus).toHaveBeenLastCalledWith('failed'));
        expect(screen.getByRole('status').textContent).toMatch(/could not load/);
    });

    it('a later scale that fails to load leaves the working field as it is: no error over it', async () => {
        const { rendererRef, onStatus } = setup();
        await ready();
        const first = renderers[0];
        mocks.loadAtlas.mockImplementation(() => Promise.reject(new Error('decode failed')));
        zoneSize = { w: 2000, h: 1600 }; // a new atlas scale (2), which fails
        act(() => observed.forEach(c => c()));
        await waitFor(() => expect(mocks.loadAtlas).toHaveBeenLastCalledWith(2));
        await act(async () => { await Promise.resolve(); });
        expect(onStatus).toHaveBeenLastCalledWith('ready');
        expect(screen.queryByRole('status')).toBeNull();
        expect(rendererRef.current).toBe(first);
        expect(first.dispose).not.toHaveBeenCalled();
    });

    it('caps the device pixel ratio at 2 (a 3x screen would quadruple the pixels for no visible gain)', async () => {
        vi.spyOn(window, 'devicePixelRatio', 'get').mockReturnValue(3);
        setup();
        await ready();
        expect(renderers[0].resize).toHaveBeenLastCalledWith(450, 600, 2);
        // 450 css px * 2 / 600 world px = 1.5 canvas px per world px.
        expect(mocks.loadAtlas).toHaveBeenCalledWith(1.5);
    });

    it('Retry (a new attempt) loads again after a failure', async () => {
        mocks.loadAtlas.mockImplementationOnce(() => Promise.reject(new Error('decode failed')));
        const { onStatus, rerenderWith } = setup();
        await waitFor(() => expect(onStatus).toHaveBeenLastCalledWith('failed'));
        rerenderWith({ running: false, phase: 'waiting', attempt: 1 });
        await ready();
        expect(onStatus).toHaveBeenLastCalledWith('ready');
        expect(mocks.loadAtlas).toHaveBeenCalledTimes(2);
    });

    it('the whole zone is the touch area: no browser panning, the pointer handlers on it', async () => {
        setup();
        const zone = screen.getByTestId('invaders-zone');
        expect(zone.style.touchAction).toBe('none');
        fireEvent.pointerDown(zone, { pointerId: 1, pointerType: 'touch' });
        expect(noPointer.onPointerDown).toHaveBeenCalled();
        await ready();
    });
});
