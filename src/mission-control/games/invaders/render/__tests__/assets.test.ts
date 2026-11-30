// The asset cache: one decode per atlas scale across games, only the latest scale kept,
// a failed load never kept, and nothing done until a canvas asks (nor for one that left).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Atlas } from '../atlas';
import type { Background } from '../background';

const mocks = vi.hoisted(() => ({ loadAtlas: vi.fn(), createBackground: vi.fn() }));
vi.mock('../atlas', () => ({ loadAtlas: mocks.loadAtlas }));
vi.mock('../background', () => ({ createBackground: mocks.createBackground }));

const atlasAt = (scale: number): Atlas => ({ image: document.createElement('canvas'), scale, frames: new Map() });
const background = (): Background => ({ base: { image: document.createElement('canvas'), sw: 2, sh: 800, speed: 0 }, layers: [] });
const wanted = () => true;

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
