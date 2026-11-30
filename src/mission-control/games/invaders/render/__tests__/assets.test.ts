// The asset cache: one decode per atlas scale across games, only the latest scale kept,
// a failed load never kept, and nothing done until a canvas asks (nor for one that left).
// Its memory (review of 0982653, perf F1): what nothing keeps and no canvas draws from is
// freed at once (0 x 0), never while a renderer may still draw it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Atlas } from '../atlas';
import type { Background, BgLayer } from '../background';
import type { GameAssets } from '../assets';

const mocks = vi.hoisted(() => ({ loadAtlas: vi.fn(), createBackground: vi.fn() }));
vi.mock('../atlas', () => ({ loadAtlas: mocks.loadAtlas }));
vi.mock('../background', () => ({ createBackground: mocks.createBackground }));

function canvasOf(width: number, height: number): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
}
const atlasAt = (scale: number): Atlas => ({ image: canvasOf(2048, 1024), scale, frames: new Map() });
const tile = (): BgLayer => ({ image: canvasOf(600, 800), sw: 600, sh: 800, speed: 1 });
const background = (): Background => ({ base: { image: canvasOf(2, 800), sw: 2, sh: 800, speed: 0 }, layers: [tile(), tile(), tile()] });
const wanted = () => true;

/** Width x height of every canvas the assets hold (atlas, base, tiles): 0 x 0 once freed. */
function sizes(assets: GameAssets | null): string[] {
    if (assets === null) throw new Error('no assets');
    const images = [assets.atlas.image, assets.bg.base.image, ...assets.bg.layers.map(l => l.image)];
    return images.map(image => (image instanceof HTMLCanvasElement ? `${image.width}x${image.height}` : 'not a canvas'));
}
const FREED = ['0x0', '0x0', '0x0', '0x0', '0x0'];
const INTACT = ['2048x1024', '2x800', '600x800', '600x800', '600x800'];

beforeEach(() => {
    mocks.loadAtlas.mockImplementation((scale: number) => Promise.resolve(atlasAt(scale)));
    mocks.createBackground.mockImplementation(background);
});
afterEach(() => {
    mocks.loadAtlas.mockReset();
    mocks.createBackground.mockReset();
});

async function freshCache() {
    const cache = await import('../assets');
    cache.forgetGameAssets();
    return cache;
}

describe('render/assets — kept for the next game', () => {
    it('importing the module does no work', async () => {
        vi.resetModules();
        await import('../assets');
        expect(mocks.loadAtlas).not.toHaveBeenCalled();
        expect(mocks.createBackground).not.toHaveBeenCalled();
    });

    it('the same scale twice is decoded and painted once', async () => {
        const { loadGameAssets } = await freshCache();
        const first = await loadGameAssets(1.5, wanted);
        const second = await loadGameAssets(1.5, wanted);
        expect(second?.atlas).toBe(first?.atlas);
        expect(second?.bg).toBe(first?.bg);
        expect(mocks.loadAtlas).toHaveBeenCalledTimes(1);
        expect(mocks.createBackground).toHaveBeenCalledTimes(1);
        expect(mocks.createBackground).toHaveBeenCalledWith(1.5);
    });

    it('two canvases asking at once share one decode', async () => {
        const { loadGameAssets } = await freshCache();
        await Promise.all([loadGameAssets(2, wanted), loadGameAssets(2, wanted)]);
        expect(mocks.loadAtlas).toHaveBeenCalledTimes(1);
    });

    it('only the latest scale is kept: going back to an earlier one builds it again', async () => {
        const { loadGameAssets } = await freshCache();
        await loadGameAssets(1, wanted);
        await loadGameAssets(2, wanted);
        await loadGameAssets(1, wanted);
        expect(mocks.loadAtlas.mock.calls.map(([scale]) => scale)).toEqual([1, 2, 1]);
        expect(mocks.createBackground.mock.calls.map(([scale]) => scale)).toEqual([1, 2, 1]);
    });

    it('a load that failed is not kept: the next ask (Retry) loads again', async () => {
        const { loadGameAssets } = await freshCache();
        mocks.loadAtlas.mockImplementationOnce(() => Promise.reject(new Error('decode failed')));
        await expect(loadGameAssets(1, wanted)).rejects.toThrow('decode failed');
        await expect(loadGameAssets(1, wanted)).resolves.toMatchObject({ atlas: { scale: 1 } });
        expect(mocks.loadAtlas).toHaveBeenCalledTimes(2);
    });

    it('a canvas gone before its atlas arrived gets nothing and paints no background; the atlas is kept', async () => {
        const { loadGameAssets } = await freshCache();
        await expect(loadGameAssets(1, () => false)).resolves.toBeNull();
        expect(mocks.createBackground).not.toHaveBeenCalled();
        await loadGameAssets(1, wanted);
        expect(mocks.loadAtlas).toHaveBeenCalledTimes(1);
        expect(mocks.createBackground).toHaveBeenCalledTimes(1);
    });
});

describe('render/assets — the memory is let go (review of 0982653, perf F1)', () => {
    it('releaseGameAssets frees the kept atlas, base and tiles at once, and the next game builds them again', async () => {
        const { loadGameAssets, releaseGameAssets } = await freshCache();
        const kept = await loadGameAssets(1, wanted);
        expect(sizes(kept)).toEqual(INTACT);

        releaseGameAssets();
        expect(sizes(kept)).toEqual(FREED);

        const again = await loadGameAssets(1, wanted);
        expect(mocks.loadAtlas).toHaveBeenCalledTimes(2);
        expect(mocks.createBackground).toHaveBeenCalledTimes(2);
        expect(sizes(again)).toEqual(INTACT);
    });

    it('a canvas still drawing keeps its assets through a release; they are freed when it lets go', async () => {
        const { loadGameAssets, holdGameAssets, releaseGameAssets } = await freshCache();
        const drawn = await loadGameAssets(1, wanted);
        if (drawn === null) throw new Error('no assets');
        const letGo = holdGameAssets(drawn);

        releaseGameAssets();
        expect(sizes(drawn)).toEqual(INTACT); // drawImage of a 0 x 0 canvas throws: never under a live renderer
        letGo();
        expect(sizes(drawn)).toEqual(FREED);
    });

    it('closing the game (its canvas lets go) keeps the latest scale: the next game draws at once', async () => {
        const { loadGameAssets, holdGameAssets } = await freshCache();
        const first = await loadGameAssets(1, wanted);
        if (first === null) throw new Error('no assets');
        holdGameAssets(first)();
        expect(sizes(first)).toEqual(INTACT);
        await loadGameAssets(1, wanted);
        expect(mocks.loadAtlas).toHaveBeenCalledTimes(1);
    });

    it('a new scale frees the old one when the canvas lets go of it, not before (the old renderer draws until the new one is built)', async () => {
        const { loadGameAssets, holdGameAssets } = await freshCache();
        const old = await loadGameAssets(1, wanted);
        if (old === null) throw new Error('no assets');
        const letGoOld = holdGameAssets(old);

        const next = await loadGameAssets(2, wanted);
        if (next === null) throw new Error('no assets');
        expect(sizes(old)).toEqual(INTACT);
        holdGameAssets(next);
        letGoOld();
        expect(sizes(old)).toEqual(FREED);
        expect(sizes(next)).toEqual(INTACT);
    });

    it('a new scale that fails to load leaves the old one drawn and intact, freed only when its canvas lets go', async () => {
        const { loadGameAssets, holdGameAssets } = await freshCache();
        const old = await loadGameAssets(1, wanted);
        if (old === null) throw new Error('no assets');
        const letGo = holdGameAssets(old);
        mocks.loadAtlas.mockImplementationOnce(() => Promise.reject(new Error('decode failed')));
        await expect(loadGameAssets(2, wanted)).rejects.toThrow('decode failed');
        expect(sizes(old)).toEqual(INTACT);
        letGo();
        // Nothing keeps the old atlas now; the background stays kept for the next game at scale 1.
        expect(sizes(old)).toEqual(['0x0', ...INTACT.slice(1)]);
    });

    it('an old scale no canvas draws from is freed as soon as a new scale replaces it', async () => {
        const { loadGameAssets } = await freshCache();
        const old = await loadGameAssets(1, wanted);
        await loadGameAssets(2, wanted);
        expect(sizes(old)).toEqual(FREED);
    });

    it('an atlas still decoding at a release is handed to no canvas and freed when it arrives', async () => {
        const { loadGameAssets, releaseGameAssets } = await freshCache();
        let arrive: (atlas: Atlas) => void = () => {};
        mocks.loadAtlas.mockImplementationOnce(() => new Promise<Atlas>(r => { arrive = r; }));
        const asked = loadGameAssets(1, wanted);
        releaseGameAssets();
        const late = atlasAt(1);
        arrive(late);
        await expect(asked).resolves.toBeNull();
        expect(mocks.createBackground).not.toHaveBeenCalled();
        expect(late.image instanceof HTMLCanvasElement && [late.image.width, late.image.height]).toEqual([0, 0]);
    });
});
