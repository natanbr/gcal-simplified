// ============================================================
// Microbe Patrol — the play field: sizing, assets, the renderer.
// The canvas is the 3:4 field fitted into the pointer zone (all of the
// game area, so the child can hold beside the field instead of over
// it; the split is the zone's centre, which is the field's centre).
// Sizes come from a ResizeObserver (window resize as well, and alone
// where there is none), in CSS px and devicePixelRatio (capped at 2).
// The sprite atlas and background come from render/assets.ts, which
// keeps the latest scale's for the next game (async, a plain "loading"
// until the first one is ready; a new scale keeps the old renderer
// drawing until its own is built, and a new scale that fails to load
// leaves it drawing: 'failed' means there is no field at all). The
// assets it draws from are held (holdGameAssets) until it stops drawing
// them, so the cache frees an old scale only then. A new
// `attempt` (Retry) loads again. While the loop is not running this
// component draws ONE still frame per change, so the field is never
// blank behind a screen or a quiz.
// ⚠️  Internal to src/mission-control/games/invaders/ only.
// ============================================================

import { memo, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { WORLD_H, WORLD_W, type World } from './types';
import { atlasScaleFor } from './render/atlas';
import { holdGameAssets, loadGameAssets, type GameAssets } from './render/assets';
import { createRenderer, type Renderer } from './render/renderer';
import { canvasPxPerWorldPx } from './render/view';
import type { InvadersPointerHandlers } from './useInvadersInput';

export type CanvasStatus = 'loading' | 'ready' | 'failed';

/** Past 2 device px per CSS px the field looks the same and costs up to 2.25x the pixels. */
const MAX_DPR = 2;

interface FieldSize {
    readonly cssW: number;
    readonly cssH: number;
    readonly dpr: number;
}

/** What could not be built: the assets of this scale, at this attempt. */
interface Failure {
    readonly scale: number;
    readonly attempt: number;
}

interface InvadersCanvasProps {
    worldRef: Readonly<MutableRefObject<World>>;
    /** Shared with the loop (useInvadersGame): set here while a renderer exists. */
    rendererRef: MutableRefObject<Renderer | null>;
    /** The loop is drawing; no still frame needed. */
    running: boolean;
    /** Redraws the still frame when it changes (a new screen may come with a new world). */
    phase: string;
    /** Bumped by Retry: loads (and builds the renderer) again. */
    attempt: number;
    pointer: InvadersPointerHandlers;
    onStatus?: (status: CanvasStatus) => void;
}

/** The largest 3:4 field that fits width x height CSS px; null while there is no room yet. */
function fitField(width: number, height: number, dpr: number): FieldSize | null {
    if (!(width > 0) || !(height > 0)) return null;
    const cssH = Math.floor(Math.min(height, (width * WORLD_H) / WORLD_W));
    const cssW = Math.floor((cssH * WORLD_W) / WORLD_H);
    if (cssW < 1 || cssH < 1) return null;
    return { cssW, cssH, dpr: Number.isFinite(dpr) && dpr > 0 ? Math.min(dpr, MAX_DPR) : 1 };
}

const sameSize = (a: FieldSize, b: FieldSize) => a.cssW === b.cssW && a.cssH === b.cssH && a.dpr === b.dpr;

/** Memoised: the overlay re-renders at every HUD push, and none of those changes the field's props. */
export const InvadersCanvas = memo(function InvadersCanvas({
    worldRef, rendererRef, running, phase, attempt, pointer, onStatus,
}: InvadersCanvasProps) {
    const zoneRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [size, setSize] = useState<FieldSize | null>(null);
    const [assets, setAssets] = useState<GameAssets | null>(null);
    const [renderer, setRenderer] = useState<Renderer | null>(null);
    const [failure, setFailure] = useState<Failure | null>(null);

    // Measure the zone. A zone with no room (mid-animation) keeps the last good size.
    useEffect(() => {
        const zone = zoneRef.current;
        if (!zone) return;
        const measure = () => {
            const next = fitField(zone.clientWidth, zone.clientHeight, window.devicePixelRatio);
            if (next) setSize(prev => (prev && sameSize(prev, next) ? prev : next));
        };
        measure();
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
        observer?.observe(zone);
        // Also catches a devicePixelRatio change (window zoom, another monitor) at the same CSS size.
        window.addEventListener('resize', measure);
        return () => {
            observer?.disconnect();
            window.removeEventListener('resize', measure);
        };
    }, []);

    // Held while this canvas may draw them; let go when new assets replace them or it unmounts. Declared
    // before the load below on purpose: a new scale asked in the same commit drops the old kept entry,
    // and finds these held instead of freeing them under the renderer about to be built over them.
    useEffect(() => (assets ? holdGameAssets(assets) : undefined), [assets]);

    // The atlas and background for the scale this size needs (kept across games by render/assets.ts).
    const scale = size ? atlasScaleFor(canvasPxPerWorldPx(size.cssW, size.cssH, size.dpr)) : null;
    useEffect(() => {
        if (scale === null) return;
        let cancelled = false;
        loadGameAssets(scale, () => !cancelled).then(
            loaded => {
                if (loaded && !cancelled) setAssets(loaded);
            },
            () => {
                if (!cancelled) setFailure({ scale, attempt });
            },
        );
        return () => {
            cancelled = true;
        };
    }, [scale, attempt]);

    // The renderer over the current assets; the loop finds it through rendererRef.
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || !assets) return;
        let made: Renderer;
        try {
            made = createRenderer(canvas, assets.atlas, assets.bg);
        } catch {
            setFailure({ scale: assets.atlas.scale, attempt });
            return;
        }
        rendererRef.current = made;
        setRenderer(made);
        return () => {
            made.dispose();
            if (rendererRef.current === made) rendererRef.current = null;
            setRenderer(current => (current === made ? null : current));
        };
    }, [assets, attempt, rendererRef]);

    // Size the backing store, then draw: a resize clears the canvas, and a paused loop would leave it blank.
    useEffect(() => {
        if (!renderer || !size) return;
        renderer.resize(size.cssW, size.cssH, size.dpr);
        renderer.render(worldRef.current);
    }, [renderer, size, worldRef]);

    // The still frame behind a screen, a quiz or a banner.
    useEffect(() => {
        if (renderer && !running) renderer.render(worldRef.current);
    }, [renderer, running, phase, worldRef]);

    // A working renderer is 'ready' whatever a later scale did; a failure counts for its own attempt only.
    const failed = failure !== null && failure.attempt === attempt && failure.scale === scale;
    const status: CanvasStatus = renderer ? 'ready' : failed ? 'failed' : 'loading';
    useEffect(() => {
        onStatus?.(status);
    }, [status, onStatus]);

    return (
        <div
            ref={zoneRef}
            data-testid="invaders-zone"
            className="absolute inset-3 flex items-center justify-center select-none"
            style={{ touchAction: 'none' }}
            {...pointer}
        >
            <canvas
                ref={canvasRef}
                aria-label="Microbe Patrol play field"
                className="block rounded-xl"
                style={{ width: size?.cssW ?? 0, height: size?.cssH ?? 0 }}
            />
            {status !== 'ready' && (
                <div role="status" className="absolute inset-0 flex items-center justify-center text-lg font-extrabold text-slate-300">
                    {status === 'failed' ? 'Microbe Patrol could not load.' : 'Loading…'}
                </div>
            )}
        </div>
    );
});
