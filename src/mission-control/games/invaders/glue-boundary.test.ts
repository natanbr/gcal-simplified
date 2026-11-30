// ============================================================
// Microbe Patrol — the glue's performance contract, read from source
// (docs/tasks/space-invaders/design.md "Performance contract", CLAUDE.md
// → Performance). Over every production file of the game folder:
//  * no setInterval, no Framer `repeat: Infinity`, no CSS `infinite`, no
//    Tailwind loop class: nothing here may animate or poll forever;
//  * requestAnimationFrame / cancelAnimationFrame only in the loop owner,
//    useInvadersGame.ts, and setTimeout only there (the banner) and in
//    useTapGuard.ts (the screens' tap guard), each one cleared;
//  * the per-frame function sets no React state directly: only through
//    pushHud behind the every-6th-frame check, or a phase change.
// The behavioural half (no rAF left after close, the render counts) is
// useInvadersGame.loop.test.tsx and useInvadersGame.flow.test.tsx.
// ============================================================

import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// Self-contained on purpose: Mission Control may not import src/__tests__/helpers
// (mission-control-isolation.test.ts counts test files too).

const HERE = dirname(fileURLToPath(import.meta.url));
const LOOP_OWNER = 'useInvadersGame.ts';
/** The 500 ms "ignore taps" window of the screens over the field (cleared on unmount). */
const TAP_GUARD = 'useTapGuard.ts';

/** Production .ts/.tsx files under `dir`: no tests, no declarations; links are not followed. */
function productionFiles(dir: string): string[] {
    const out: string[] = [];
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) out.push(...productionFiles(full));
        else if (entry.isFile() && /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
            out.push(full);
        }
    }
    return out.sort();
}

/** Drops comments, keeping strings and template literals whole (a `//` in a string is not a comment). */
function stripComments(source: string): string {
    let mode: 'code' | 'line' | 'block' | "'" | '"' | '`' = 'code';
    let out = '';
    for (let i = 0; i < source.length; i++) {
        const ch = source[i];
        const next = source[i + 1];
        if (mode === 'code') {
            if (ch === '/' && next === '/') { mode = 'line'; i++; continue; }
            if (ch === '/' && next === '*') { mode = 'block'; i++; continue; }
            if (ch === "'" || ch === '"' || ch === '`') mode = ch;
            out += ch;
        } else if (mode === 'line') {
            if (ch === '\n') { mode = 'code'; out += ch; }
        } else if (mode === 'block') {
            if (ch === '*' && next === '/') { mode = 'code'; i++; }
            else if (ch === '\n') out += ch;
        } else if (ch === '\\') {
            out += ch + (next ?? '');
            i++;
        } else {
            if (ch === mode) mode = 'code';
            out += ch;
        }
    }
    return out;
}

/** Every production source of the game, comments stripped (a mention is not a use). */
const SOURCES = productionFiles(HERE).map(absolute => ({
    file: relative(HERE, absolute).split(sep).join('/'),
    code: stripComments(readFileSync(absolute, 'utf-8')),
}));

const FOREVER = [
    { name: 'setInterval', pattern: /\bsetInterval\s*\(/, probe: 'const t = setInterval(tick, 16);' },
    { name: 'Framer repeat: Infinity', pattern: /\brepeat\s*:\s*(?:Infinity|Number\.POSITIVE_INFINITY)\b/, probe: 'transition={{ repeat: Infinity }}' },
    { name: 'a CSS infinite iteration', pattern: /\binfinite\b/, probe: "animation: 'spin 1s linear infinite'" },
    { name: 'a Tailwind loop class', pattern: /\banimate-(?:spin|pulse|ping|bounce)\b/, probe: 'className="animate-pulse"' },
] as const;

const FRAME_API = /\b(?:requestAnimationFrame|cancelAnimationFrame)\s*\(/;
const TIMEOUT = /\bsetTimeout\s*\(/;

function owner(): string {
    const source = SOURCES.find(s => s.file === LOOP_OWNER);
    if (!source) throw new Error(`${LOOP_OWNER} not found`);
    return source.code;
}

/** The body of the per-frame function: from `const frame = (now: number) => {` to the next `const schedule`. */
function frameBody(code: string): string {
    const start = code.indexOf('const frame = (now: number) => {');
    const end = code.indexOf('const schedule = () => {', start);
    if (start < 0 || end < 0) throw new Error('the per-frame function moved: update this guard');
    return code.slice(start, end);
}

describe('invaders glue boundary — the scan is live', () => {
    it('reads the glue, render and sim sources, and finds the loop', () => {
        const files = SOURCES.map(s => s.file);
        for (const expected of [LOOP_OWNER, 'InvadersCanvas.tsx', 'InvadersGameOverlay.tsx', 'sim/step.ts', 'render/renderer.ts']) {
            expect(files).toContain(expected);
        }
        expect(files.some(f => f.endsWith('.test.ts') || f.endsWith('.test.tsx'))).toBe(false);
        expect(FRAME_API.test(owner())).toBe(true);
        expect(frameBody(owner())).toContain('step(world');
    });

    it('each pattern catches its probe, and a mention in a comment is not a use', () => {
        for (const rule of FOREVER) {
            expect(rule.pattern.test(rule.probe), rule.name).toBe(true);
            expect(rule.pattern.test(stripComments(`// ${rule.probe}\n/* ${rule.probe} */`)), rule.name).toBe(false);
        }
    });

    it('the stripper keeps code after a string holding // or /*', () => {
        const code = stripComments("const u = 'https://x/*y'; setInterval(t, 1); // gone");
        expect(code).toContain('setInterval(t, 1);');
        expect(code).not.toContain('gone');
    });
});

describe('invaders glue boundary — the contract holds', () => {
    for (const rule of FOREVER) {
        it(`no file has ${rule.name}`, () => {
            const hits = SOURCES.filter(s => rule.pattern.test(s.code)).map(s => s.file);
            expect(hits, `${rule.name}: nothing in Microbe Patrol may run or animate forever`).toEqual([]);
        });
    }

    it(`requestAnimationFrame / cancelAnimationFrame appear only in ${LOOP_OWNER}`, () => {
        const hits = SOURCES.filter(s => FRAME_API.test(s.code)).map(s => s.file);
        expect(hits, 'one rAF loop, owned by the hook').toEqual([LOOP_OWNER]);
        // Two request sites (the first frame, the next frame), pinned: a second loop is a reviewed edit.
        expect(owner().match(/\brequestAnimationFrame\s*\(/g)).toHaveLength(2);
    });

    it(`setTimeout appears only in ${LOOP_OWNER} and ${TAP_GUARD}, and each also clears it`, () => {
        const hits = SOURCES.filter(s => TIMEOUT.test(s.code));
        expect(hits.map(s => s.file)).toEqual([LOOP_OWNER, TAP_GUARD]);
        for (const source of hits) expect(source.code, source.file).toMatch(/\bclearTimeout\s*\(/);
    });

    it('the per-frame function sets no React state, except through the 6th-frame HUD push or a phase change', () => {
        const body = frameBody(owner());
        expect(body).not.toMatch(/\bset[A-Z]\w*\s*\(/);
        expect(body).not.toMatch(/\bgo\s*\(/);
        const pushes = body.match(/\bpushHud\s*\(/g) ?? [];
        expect(pushes).toHaveLength(1);
        expect(body).toMatch(/if \(frames % HUD_EVERY_FRAMES === 0\) pushHud\(\);/);
    });
});
