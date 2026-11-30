// ============================================================
// Render boundary — the performance contract of the canvas renderer,
// read from source (docs/tasks/space-invaders/design.md → Performance
// contract, items 3 and 5). A behavioural test cannot see an
// allocation or a per-frame gradient; this guard reads render/*.ts.
//
// Anywhere in render/: no Math.random, no save()/restore(), no shadows,
// no canvas `filter`, no timers or rAF (the loop is the hook's). Composite
// modes and gradients only inside the named one-time pre-render
// functions (PRE_RENDER: the flash and ice bakes, the background paint).
// Inside the PER-FRAME path (every top-level function of drawEntities.ts,
// drawEnemies.ts and drawPaths.ts; every one of renderer.ts except SETUP,
// plus its render() method; the named per-frame functions of
// background.ts and view.ts): no `new`, no array or object literal (a
// `|| []` / `&& {}` default too), no spread, no allocating array/string
// method (.toString, .substring, .replace, .values() ... included), no
// String() or Array(), no closure, no template literal, no string
// concatenation, and no call to a function outside the per-frame path.
// No generator anywhere in render/ (a top-level `function*` would also
// escape the per-frame scan). Those two files declare functions only with
// `function`, so a top-level arrow cannot slip past the scan.
//
// Known gaps: a method call on an object (`atlas.frames.get(…)`) is not
// followed; a helper imported from another render/ file must be listed
// in PER_FRAME to be scanned (the call check fails until it is).
//
// PROVEN RED (2026-11-26): each mutation was written into the real file,
// this suite run, seen red with the named finding, and the file restored
// (byte-identical, hash-checked). One failing test each, 5 passing:
//   ctx.save() in drawShip          → "render/drawEntities.ts: save()/restore()"
//   [world.frame, 1] in drawEnemies → "drawEntities.ts drawEnemies: an array literal"
//   globalCompositeOperation = 'lighter' in drawBackground
//                                   → "render/background.ts: composite mode or gradient outside PRE_RENDER"
//   Math.random() in arcPath        → "render/drawEntities.ts: Math.random"
//   const twice = (v) => … at the top of drawEntities.ts → "drawEntities.ts twice"
//   planAtlas(1) in renderFrame     → "renderer.ts renderFrame: calls planAtlas, which is not on the per-frame path"
//   new Float32Array(2) in blit     → "drawEntities.ts blit: `new` (an allocation)"
//   a template literal in drawPops  → "drawEntities.ts drawPops: a template literal"
// Widened (2026-11-26, review G), proven the same way: a top-level
// `function probeG(...)` appended to drawEntities.ts with one shape each,
// exactly one test red, the file restored byte-identical; 13 runs:
//   `world.pops || []`              → "drawEntities.ts probeG: an array literal"
//   `world.pops || {}`, `n && { x: 1 }` → "… probeG: an object literal"
//   `String(n)`, `Array(4)`         → "… probeG: a String() or Array() call"
//   `n.toString()`, `n.toFixed(1)`, `.values()`, `.entries()`,
//   `s.substring(1)`, `s.replace(s, s)`, `.slice(1)`
//                                   → "… probeG: an allocating array or string method"
//   `export function* probeG() {}`  → "render/drawEntities.ts: a generator"
// Widened (2026-11-28, weapons v2 WP4), proven the same way, file restored
// byte-identical (sha256):
//   `const probe = [world.frame, 1]` in drawEnemies.ts drawEnemies
//                                   → "drawEnemies.ts drawEnemies: an array literal"
//   'bakeIce' dropped from PRE_RENDER → "render/atlas.ts: composite mode or gradient outside PRE_RENDER"
// Widened (2026-11-28, weapons v2 WP3b), same method (sha256):
//   `const probe = [world.frame, 1]` in drawPaths.ts drawPaths
//                                   → "drawPaths.ts drawPaths: an array literal"
// ============================================================

import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RENDER_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');

/** One-time paint functions allowed a composite mode or a gradient. */
const PRE_RENDER: Readonly<Record<string, readonly string[]>> = {
    'atlas.ts': ['bakeFlash', 'bakeIce'],
    'background.ts': ['paintBase', 'paintCell'],
};

/** Files that are per-frame through and through: every top-level function is scanned. */
const PER_FRAME_FILES: readonly string[] = ['drawEntities.ts', 'drawEnemies.ts', 'drawPaths.ts'];

/** renderer.ts functions that run once (setup), not per frame. Every OTHER top-level function there is per-frame. */
const SETUP: readonly string[] = ['resolveFrames', 'createRendererFor', 'createRenderer'];

/** Per-frame functions in the other files, by name. */
const PER_FRAME: Readonly<Record<string, readonly string[]>> = {
    'background.ts': ['drawBackground', 'layerOffset'],
    'view.ts': ['snap'],
};

/** Comments removed (newlines kept), string and template contents blanked to spaces. */
function codeOnly(source: string): string {
    let out = '';
    let mode: 'code' | 'line' | 'block' | "'" | '"' | '`' = 'code';
    for (let i = 0; i < source.length; i++) {
        const ch = source[i];
        const next = source[i + 1];
        if (mode === 'code') {
            if (ch === '/' && next === '/') { mode = 'line'; i++; continue; }
            if (ch === '/' && next === '*') { mode = 'block'; i++; continue; }
            if (ch === "'" || ch === '"' || ch === '`') mode = ch;
            out += ch;
        } else if (mode === 'line' || mode === 'block') {
            if (mode === 'line' && ch === '\n') { mode = 'code'; out += ch; }
            else if (mode === 'block' && ch === '*' && next === '/') { mode = 'code'; i++; }
            else if (ch === '\n') out += ch;
        } else if (ch === '\\') {
            out += '  ';
            i++;
        } else if (ch === mode) {
            mode = 'code';
            out += ch;
        } else {
            out += ch === '\n' ? '\n' : ' ';
        }
    }
    return out;
}

function matching(code: string, open: number, a: string, b: string): number {
    let depth = 0;
    for (let i = open; i < code.length; i++) {
        if (code[i] === a) depth++;
        else if (code[i] === b && --depth === 0) return i;
    }
    throw new Error(`unbalanced ${a}${b} from offset ${open}`);
}

/** The body of the block whose `(` parameter list starts at `paren`. */
function bodyAfterParams(code: string, paren: number, name: string): string {
    const close = matching(code, paren, '(', ')');
    const rest = code.slice(close + 1);
    if (/^\s*:\s*\{/.test(rest)) throw new Error(`${name}: name its return type; an inline object type hides the body from this scan`);
    const open = code.indexOf('{', close);
    return code.slice(open + 1, matching(code, open, '{', '}'));
}

/** Top-level function declarations, name → body (code only). */
function topLevelFunctions(code: string): Map<string, string> {
    const found = new Map<string, string>();
    for (const m of code.matchAll(/^(?:export\s+)?(?:async\s+)?function\s+(\w+)\s*(?:<[^>]*>)?\s*\(/gm)) {
        const paren = (m.index ?? 0) + m[0].length - 1;
        found.set(m[1], bodyAfterParams(code, paren, m[1]));
    }
    return found;
}

const ANYWHERE: ReadonlyArray<{ what: string; re: RegExp }> = [
    { what: 'Math.random', re: /\bMath\.random\b/ },
    { what: 'save()/restore()', re: /\.(?:save|restore)\s*\(/ },
    { what: 'a shadow', re: /\bshadow(?:Blur|Color|OffsetX|OffsetY)\b/ },
    { what: 'a canvas filter', re: /\.filter\s*=(?!=)/ },
    { what: 'a timer or animation frame (the loop belongs to the hook)', re: /\b(?:requestAnimationFrame|setInterval|setTimeout)\b/ },
    // A top-level `function*` is not seen by topLevelFunctions, and each call makes an iterator.
    { what: 'a generator', re: /\bfunction\s*\*/ },
];

const PRE_RENDER_ONLY = /\b(?:globalCompositeOperation|create(?:Linear|Radial|Conic)Gradient|createPattern)\b/;

const PER_FRAME_BANS: ReadonlyArray<{ what: string; re: RegExp }> = [
    { what: '`new` (an allocation)', re: /\bnew\s+[A-Za-z_$]/ },
    { what: 'an array literal', re: /(?:^|[=(,:?!&|+\-*/%<>{};[]|\breturn|\bof|\bin)\s*\[/m },
    { what: 'an object literal', re: /(?:[=(,:?[]|\breturn|\|\||&&)\s*\{/ },
    { what: 'a spread', re: /\.\.\./ },
    {
        what: 'an allocating array or string method',
        re: /\.(?:map|filter|forEach|reduce|slice|concat|join|split|flat|flatMap|bind|toFixed|toPrecision|toString|padStart|padEnd|substring|substr|replace|replaceAll|values|entries|keys)\s*\(/,
    },
    { what: 'a String() or Array() call', re: /\b(?:String|Array)\s*\(/ },
    { what: 'a closure', re: /=>|\bfunction\b/ },
    { what: 'a template literal', re: /`/ },
    { what: 'string concatenation', re: /(['"])\s*\1\s*\+|\+\s*(['"])\s*\2/ },
];

const KEYWORDS = new Set(['if', 'for', 'while', 'switch', 'return', 'typeof', 'catch']);

/** What is wrong with one per-frame body; `perFrame` = every function the path may call. */
function perFrameFindings(body: string, perFrame: ReadonlySet<string>): string[] {
    const found = PER_FRAME_BANS.filter(b => b.re.test(body)).map(b => b.what);
    for (const m of body.matchAll(/(?<![.\w$])(?<!\bnew\s+)([A-Za-z_$][\w$]*)\s*\(/g)) {
        if (!KEYWORDS.has(m[1]) && !perFrame.has(m[1])) found.push(`calls ${m[1]}, which is not on the per-frame path`);
    }
    return found;
}

const files = readdirSync(RENDER_DIR).filter(f => f.endsWith('.ts') && !f.endsWith('.test.ts')).sort();
const code = new Map(files.map(f => [f, codeOnly(readFileSync(join(RENDER_DIR, f), 'utf-8'))]));
const read = (file: string): string => {
    const c = code.get(file);
    if (c === undefined) throw new Error(`render/${file} is missing`);
    return c;
};

function perFrameBodies(): Map<string, string> {
    const bodies = new Map<string, string>();
    for (const file of PER_FRAME_FILES) {
        for (const [name, body] of topLevelFunctions(read(file))) bodies.set(`${file} ${name}`, body);
    }
    for (const [name, body] of topLevelFunctions(read('renderer.ts'))) {
        if (!SETUP.includes(name)) bodies.set(`renderer.ts ${name}`, body);
    }
    const factory = topLevelFunctions(read('renderer.ts')).get('createRendererFor') ?? '';
    const method = /\brender\s*\(\s*world\b/.exec(factory);
    if (method) bodies.set('renderer.ts render()', bodyAfterParams(factory, factory.indexOf('(', method.index), 'render'));
    for (const [file, names] of Object.entries(PER_FRAME)) {
        const fns = topLevelFunctions(read(file));
        for (const name of names) bodies.set(`${file} ${name}`, fns.get(name) ?? '');
    }
    return bodies;
}

describe('render boundary — the scan is live', () => {
    it('reads the render sources and finds the per-frame path', () => {
        expect(files).toEqual(expect.arrayContaining([
            'atlas.ts', 'background.ts', 'drawEnemies.ts', 'drawEntities.ts', 'drawPaths.ts', 'renderer.ts', 'view.ts',
        ]));
        const bodies = perFrameBodies();
        expect(bodies.size).toBeGreaterThanOrEqual(20);
        expect(bodies.has('drawEnemies.ts drawEnemies')).toBe(true);
        expect(bodies.has('drawEnemies.ts drawHealthBars')).toBe(true);
        expect(bodies.has('drawPaths.ts drawPaths')).toBe(true);
        expect(bodies.has('renderer.ts render()')).toBe(true);
        expect([...bodies].filter(([, body]) => body.trim() === '').map(([name]) => name)).toEqual([]);
        for (const [file, names] of Object.entries(PRE_RENDER)) {
            const fns = topLevelFunctions(read(file));
            expect(names.filter(n => !fns.has(n)), `PRE_RENDER names a function ${file} no longer has`).toEqual([]);
        }
    });

    it('recognises each forbidden shape, and not index access, blocks, comments or strings', () => {
        const scan = (body: string) => perFrameFindings(codeOnly(body), new Set(['g']));
        expect(scan('const a = [1, 2];')).toEqual(['an array literal']);
        expect(scan('return { x: 1 };')).toEqual(['an object literal']);
        expect(scan('g(...xs);')).toEqual(['a spread']);
        expect(scan('xs.forEach(g);')).toEqual(['an allocating array or string method']);
        expect(scan('const h = () => 1;')).toEqual(['a closure']);
        expect(scan('const s = `a${b}`;')).toEqual(['a template literal']);
        expect(scan("const s = 'a' + b;")).toEqual(['string concatenation']);
        expect(scan('const v = new Float32Array(4);')).toEqual(['`new` (an allocation)']);
        expect(scan('planAtlas(1);')).toEqual(['calls planAtlas, which is not on the per-frame path']);
        // Widened 2026-11-26 (review G): a default after || / &&, the string builders, iterators.
        expect(scan('const a = b || [];')).toEqual(['an array literal']);
        expect(scan('const o = b || {};')).toEqual(['an object literal']);
        expect(scan('const o = ok && { x: 1 };')).toEqual(['an object literal']);
        for (const shape of ['n.toString();', 'n.toFixed(1);', 's.substring(1);', 's.replace(a, b);', 'xs.slice(1);', 'm.values();', 'm.entries();']) {
            expect(scan(shape), shape).toEqual(['an allocating array or string method']);
        }
        expect(scan('const s = String(n);')).toEqual(['a String() or Array() call', 'calls String, which is not on the per-frame path']);
        expect(scan('const a = Array(4);')).toEqual(['a String() or Array() call', 'calls Array, which is not on the per-frame path']);
        expect(scan('if (a && b) { g(a || b); }')).toEqual([]);
        expect(ANYWHERE.filter(b => b.re.test(codeOnly('export function* frames() {}'))).map(b => b.what)).toEqual(['a generator']);
        expect(scan('a[i] = b[c[d]]; if (x) { g(y); } else { ctx.fillRect(0, 0, 1, 1); } for (let i = 0; i < n; i++) g(i);')).toEqual([]);
        expect(scan("// const a = [1];\n/* { x } */ ctx.fillStyle = '[{...}]';")).toEqual([]);
        expect(ANYWHERE.filter(b => b.re.test(codeOnly('ctx.save(); x.restore();'))).map(b => b.what)).toEqual(['save()/restore()']);
        expect(ANYWHERE.filter(b => b.re.test(codeOnly("// ctx.save()\nconst s = 'Math.random';")))).toEqual([]);
        expect(PRE_RENDER_ONLY.test(codeOnly("type P = Pick<C, 'globalCompositeOperation'>;"))).toBe(false);
    });
});

describe('render boundary — the contract holds', () => {
    it('uses no forbidden API anywhere in render/', () => {
        const hits: string[] = [];
        for (const [file, src] of code) {
            for (const ban of ANYWHERE) if (ban.re.test(src)) hits.push(`render/${file}: ${ban.what}`);
        }
        expect(hits).toEqual([]);
    });

    it('sets a composite mode or makes a gradient only inside the one-time pre-render functions', () => {
        const hits: string[] = [];
        for (const [file, src] of code) {
            const allowed = PRE_RENDER[file];
            let rest = src;
            if (allowed) for (const [name, body] of topLevelFunctions(src)) if (allowed.includes(name)) rest = rest.replace(body, '');
            if (PRE_RENDER_ONLY.test(rest)) hits.push(`render/${file}: composite mode or gradient outside PRE_RENDER`);
        }
        expect(hits).toEqual([]);
    });

    it('allocates nothing and calls nothing else on the per-frame path', () => {
        const bodies = perFrameBodies();
        const names = new Set([...bodies.keys()].map(k => k.split(' ')[1]).filter(n => n !== 'render()'));
        const hits: string[] = [];
        for (const [where, body] of bodies) for (const f of perFrameFindings(body, names)) hits.push(`${where}: ${f}`);
        expect(hits).toEqual([]);
    });

    it('declares every per-frame-file function with `function`, so none escapes the scan', () => {
        const arrows = ['renderer.ts', ...PER_FRAME_FILES].flatMap(file => [
            ...read(file).matchAll(/^(?:export\s+)?const\s+(\w+)\s*(?::[^=]+)?=\s*(?:async\s+)?(?:\([^)]*\)|\w+)\s*(?::[^=]+)?=>|^(?:export\s+)?const\s+(\w+)\s*=\s*function\b/gm),
        ].map(m => `${file} ${m[1] ?? m[2]}`));
        expect(arrows, 'top-level arrow or function expression in a per-frame file').toEqual([]);
    });
});
