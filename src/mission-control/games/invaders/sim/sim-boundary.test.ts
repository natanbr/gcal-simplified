// ============================================================
// sim/ boundary — the performance contract (design.md), read from source.
//
// Heap-free stepping is not provable in jsdom, so this guard reads every
// production file under sim/ and fails on what would allocate per tick or
// break the purity of the simulation:
//  * ALL sim files: no React / framer-motion / DOM / timers / wall clock,
//    no Math.random (the rng is injected), and imports only from sim/ itself
//    or ../types, ../config, ../levels, ../rng, ../ladder, ../pathLibrary,
//    ../upgradePath (Mission Control isolation: nothing outside
//    games/invaders/). From the three of those that declare functions
//    (levels, rng, upgradePath) a sim file may import, by value, only the
//    functions scanned as per-tick helpers below, named: no other function,
//    no `* as`, default, `export *` or dynamic import of them. Otherwise
//    an unscanned function (upgradeWindow allocates) could run per tick.
//  * PER-TICK files (all but BUILD_FILES), and the per-tick helpers outside
//    sim/ (levels.ts levelSpec and rungSpec, rng.ts randInt and the rng's `next`,
//    upgradePath.ts capsuleKindOf, mainStepOf and isEligible): no `new`, no array or object literal (a `|| []` / `&& {}` default too), no
//    arrow, nested function or generator (a closure or iterator per call),
//    no .map/.filter/.forEach/.push/.values()/... or Array(), no string
//    building (String(), .toString/.toFixed/.substring/.replace), no spread
//    or rest, no template literal. config.ts and ladder.ts (DATA_ONLY)
//    declare no function at all.
//  * BUILD_FILES may allocate, so they must be unreachable per tick: no
//    per-tick file imports world.ts, and preallocated.ts declares no function.
// The probes below pin what each pattern catches and that comments and
// strings are ignored, so a pattern cannot silently stop matching.
//
// Proven to fail (2026-11-26), each violation added alone and then removed:
//  `const tmp = [world.frame];` in step.ts            -> array-literal RED
//  `world.enemies.forEach(e => e)` in combat.ts      -> closure + helper RED
//  `const r = Math.random();` in bombs.ts             -> purity RED
//  `import '../../../components/x'` in ship.ts      -> imports RED
//  `import { createWorld } from './world'` in step.ts -> build-file RED
// Widened (2026-11-26, review G). Each probe written alone into the real
// file, this suite run, exactly one test red (the named rule), the file
// restored byte-identical (sha256 checked); 17 runs:
//  in combat.ts: `list || []` -> array literal; `hit || {}`, `ok && { x: 1 }`
//    -> object literal; `String(n)`, `n.toString()`, `n.toFixed(1)`,
//    `id.substring(1)`, `id.replace(a, b)` -> string building; `Array(4)`,
//    `shots.values()`, `shots.entries()`, `shots.slice(1)` -> allocating
//    helper; `export function* probe() {}` -> function/generator
//  `[index]` in levels.ts levelSpec, `{ min }` in rng.ts randInt,
//    `String(state)` in rng.ts next -> the per-tick-helper test of that rule
//  `export function probe()` in config.ts -> "config.ts declares no function"
// Weapons v2 WP1 (2026-11-28), same method (each probe alone, exactly one
// test red, the file restored byte-identical, sha256 checked):
//  `const probe = [index];` in levels.ts rungSpec -> the per-tick-helper
//    array-literal test
//  `export function probe()` in ladder.ts -> "ladder.ts declares no function"
// Weapons v2 WP3 (2026-11-28), same method (sha256 checked):
//  `const probe = [0];` in waves.ts, then alone in drops.ts -> "per-tick
//    files have no array literal"
// Weapons v2 WP3b (2026-11-28), same method: `const probe = [0];` in paths.ts,
//  then alone in dives.ts -> "per-tick files have no array literal";
//  `export function probe() {}` in pathLibrary.ts -> "pathLibrary.ts exports no function"
// v4 (2026-11-30), same method (sha256 checked): `const probe = [0];` alone in
//  upgradePath.ts capsuleKindOf, then mainStepOf, then isEligible -> the
//  per-tick-helper array-literal test; `Math.random();` in upgradePath.ts ->
//  "has no Math.random"
// Review of 0982653 (finding H), same method (sha256 checked): `upgradeWindow`
//  added to drops.ts's import from ../upgradePath -> the suite as it was
//  passed (the import check read paths only); now exactly "takes from
//  levels.ts, rng.ts and upgradePath.ts only ..." is red.
// ============================================================
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SIM_DIR = dirname(fileURLToPath(import.meta.url));
const GAME_DIR = resolve(SIM_DIR, '..');
/** The only sim files that may allocate: they build worlds and constants, never run per tick. */
const BUILD_FILES = ['world.ts', 'preallocated.ts'];
/**
 * What the sim may import from outside sim/. ladder.ts is data levels.ts parses at import; pathLibrary.ts builds its
 * tables at import; upgradePath.ts says what a capsule holds (capsuleKindOf, scanned below as a per-tick helper).
 */
const ALLOWED_OUTSIDE = ['types.ts', 'config.ts', 'levels.ts', 'rng.ts', 'ladder.ts', 'pathLibrary.ts', 'upgradePath.ts']
    .map(f => join(GAME_DIR, f));
/** Outside files that hold data only: they declare no function, so what per-tick code reads from them is a constant. */
const DATA_ONLY = ['config.ts', 'ladder.ts'];

/** Comments removed and string contents blanked, line breaks kept (so line numbers stay right). */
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
            if (mode === 'line' && ch === '\n') { mode = 'code'; out += ch; continue; }
            if (mode === 'block' && ch === '*' && next === '/') { mode = 'code'; i++; continue; }
            if (ch === '\n') out += ch;
        } else {
            if (ch === '\\') { out += '  '; i++; continue; }
            if (ch === mode) { mode = 'code'; out += ch; continue; }
            out += ch === '\n' ? ch : ' ';
        }
    }
    return out;
}

interface Rule { name: string; pattern: RegExp }

const PURITY: readonly Rule[] = [
    { name: 'DOM, timer or wall-clock global', pattern: /\b(document|window|requestAnimationFrame|cancelAnimationFrame|performance|Date|setTimeout|setInterval|localStorage|navigator|globalThis)\b/ },
    { name: 'Math.random (use the injected rng)', pattern: /\bMath\s*\.\s*random\b/ },
];

const PER_TICK: readonly Rule[] = [
    { name: '`new` expression', pattern: /\bnew\s+[A-Za-z_$]/ },
    { name: 'array literal', pattern: /(^|[=(,:?[]|\breturn|\byield|\|\||&&)\s*\[/ },
    { name: 'object literal', pattern: /(^|[=(,:?]|\breturn|\|\||&&)\s*\{/ },
    { name: 'arrow function (closure)', pattern: /=>/ },
    { name: 'function expression, generator or nested function', pattern: /\bfunction\s*[(*]|^[ \t]+(async\s+)?function\b/ },
    { name: 'allocating array/object helper', pattern: /\.(map|filter|forEach|reduce|flatMap|slice|concat|splice|sort|push|unshift|bind|join|split|values|entries|keys)\s*\(|\b(Array\s*(\.\s*(from|of)\s*)?\(|Object\s*\.\s*(keys|values|entries|assign|fromEntries)|JSON\s*\.)/ },
    { name: 'string building', pattern: /\.(toString|toFixed|toPrecision|substring|substr|replace|replaceAll|padStart|padEnd)\s*\(|\bString\s*\(/ },
    { name: 'spread or rest', pattern: /\.\.\./ },
    { name: 'template literal', pattern: /`/ },
];

/**
 * Per-tick functions outside sim/: step() calls levelSpec every tick, and bombs, waves
 * and drops call randInt and so the rng's inner `next`. Only these bodies are scanned
 * (levels.ts builds its table at import, createRng its closure once per game).
 */
const PER_TICK_HELPERS: ReadonlyArray<{ file: string; name: string; start: RegExp; inner?: true }> = [
    { file: 'levels.ts', name: 'levelSpec', start: /\bexport function levelSpec\s*\(/ },
    { file: 'levels.ts', name: 'rungSpec', start: /\bexport function rungSpec\s*\(/ },
    { file: 'rng.ts', name: 'randInt', start: /\bexport function randInt\s*\(/ },
    { file: 'rng.ts', name: 'next', start: /\breturn function next\s*\(/, inner: true },
    { file: 'upgradePath.ts', name: 'capsuleKindOf', start: /\bexport function capsuleKindOf\s*\(/ },
    { file: 'upgradePath.ts', name: 'mainStepOf', start: /\bexport function mainStepOf\s*\(/ },
    { file: 'upgradePath.ts', name: 'isEligible', start: /\bexport function isEligible\s*\(/ },
];

interface Source { file: string; path: string; code: string }

const sources: Source[] = readdirSync(SIM_DIR)
    .filter(f => f.endsWith('.ts') && !f.endsWith('.test.ts'))
    .map(file => {
        const path = join(SIM_DIR, file);
        return { file, path, code: codeOnly(readFileSync(path, 'utf8')) };
    });
const perTick = sources.filter(s => !BUILD_FILES.includes(s.file));
const outsideHelpers: Source[] = ALLOWED_OUTSIDE.map(path => ({
    file: path.slice(GAME_DIR.length + 1), path, code: codeOnly(readFileSync(path, 'utf8')),
}));

function hits(files: readonly Source[], rule: Rule): string[] {
    const out: string[] = [];
    for (const s of files) {
        s.code.split('\n').forEach((line, i) => {
            if (rule.pattern.test(line)) out.push(`${s.file}:${i + 1}: ${line.trim()}`);
        });
    }
    return out;
}

/** The body of the function whose header `start` finds: from the first `{` after it to its match. */
function bodyFrom(code: string, start: RegExp, label: string): string {
    const m = start.exec(code);
    if (!m) throw new Error(`${label} moved: update PER_TICK_HELPERS`);
    const open = code.indexOf('{', m.index + m[0].length);
    let depth = 0;
    for (let i = open; i < code.length; i++) {
        if (code[i] === '{') depth++;
        else if (code[i] === '}' && --depth === 0) return code.slice(open + 1, i);
    }
    throw new Error(`${label}: unbalanced braces`);
}

const helperBodies: Source[] = PER_TICK_HELPERS.map(h => {
    const path = join(GAME_DIR, h.file);
    const label = `${h.file} ${h.name}`;
    return { file: label, path, code: bodyFrom(codeOnly(readFileSync(path, 'utf8')), h.start, label) };
});

function imports(code: string): string[] {
    return [...code.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"]*)['"]/g)].map(m => m[1]);
}

/** Specifiers are blanked by codeOnly, so imports are read from the raw source minus comments. */
const withoutComments = (raw: string): string => raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

function rawImports(path: string): string[] {
    return imports(withoutComments(readFileSync(path, 'utf8')));
}

/**
 * What sim/ may import, by value, from each outside file that declares functions: the per-tick helpers scanned
 * above, by name (the rng's inner `next` is not an export).
 */
const IMPORTABLE: ReadonlyMap<string, readonly string[]> = new Map(
    [...new Set(PER_TICK_HELPERS.map(h => h.file))].map(file => [
        join(GAME_DIR, file), PER_TICK_HELPERS.filter(h => h.file === file && !h.inner).map(h => h.name),
    ]),
);

/** An import or re-export: the value names it takes, or 'unnamed' (`* as`, a default, `export *`, `import()`). */
interface ValueImport { spec: string; names: readonly string[] | 'unnamed' }

const STATEMENT = /\b(?:import|export)\s+(type\s+)?((?:[\w$]+\s*,\s*)?(?:\*\s*as\s+[\w$]+|\*|\{[^}]*\}|[\w$]+))\s*from\s*['"]([^'"]+)['"]/g;

/** Type-only imports (`import type`, `{ type X }`) take no value and are left out. */
function valueImports(source: string): ValueImport[] {
    const code = withoutComments(source);
    const out: ValueImport[] = [];
    for (const [, typeOnly, clause, spec] of code.matchAll(STATEMENT)) {
        if (typeOnly) continue;
        if (!clause.startsWith('{')) {
            out.push({ spec, names: 'unnamed' });
            continue;
        }
        const names = clause.slice(1, -1).split(',').map(n => n.trim()).filter(n => n !== '' && !/^type\s/.test(n));
        out.push({ spec, names: names.map(n => n.split(/\s+as\s+/)[0]) });
    }
    for (const [, spec] of code.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]/g)) out.push({ spec, names: 'unnamed' });
    return out;
}

/** The value imports of a sim file (`file`, its `source`) that IMPORTABLE does not allow. */
function unscannedImports(file: string, source: string): string[] {
    const bad: string[] = [];
    for (const { spec, names } of valueImports(source)) {
        const target = spec.startsWith('.') ? resolve(SIM_DIR, spec) : spec;
        const allowed = IMPORTABLE.get(`${target}.ts`) ?? IMPORTABLE.get(target);
        if (allowed === undefined) continue;
        if (names === 'unnamed') bad.push(`${file}: an unnamed import of ${spec}`);
        else for (const name of names) if (!allowed.includes(name)) bad.push(`${file}: ${name} from ${spec}`);
    }
    return bad;
}

describe('sim boundary — the scan sees what it guards', () => {
    it('reads the simulation files, split into build and per-tick files', () => {
        const names = sources.map(s => s.file);
        const expected = ['step.ts', 'world.ts', 'weapons.ts', 'collisions.ts', 'bombs.ts', 'drops.ts', 'waves.ts', 'ship.ts'];
        for (const f of [...expected, 'formation.ts', 'paths.ts', 'dives.ts']) expect(names).toContain(f);
        for (const f of BUILD_FILES) expect(names).toContain(f);
        expect(perTick.length).toBeGreaterThanOrEqual(10);
    });

    it('each pattern catches its probes and ignores the same text in a comment or a string', () => {
        const probes: Record<string, readonly string[]> = {
            '`new` expression': ['const a = new Thing();'],
            'array literal': ['const a = [1, 2];', 'const a = list || [];', 'const a = ok && [x];'],
            'object literal': ['world.signal = { type: x };', 'const o = hit || {};', 'const o = ok && { x: 1 };'],
            'arrow function (closure)': ['const f = (a) => a;'],
            'function expression, generator or nested function': ['    function inner() {}', 'export function* frames() {}', 'const g = function () {};'],
            'allocating array/object helper': [
                'world.shots.filter(isLive);', 'const a = Array(4);', 'const a = Array.from(xs);',
                'const t = world.shots.slice(1);', 'for (const s of world.shots.values()) {}', 'const e = list.entries();',
            ],
            'string building': [
                'const s = String(n);', 'const s = n.toString();', 'const s = n.toFixed(1);',
                'const s = id.substring(1);', 'const s = id.replace(a, b);',
            ],
            'spread or rest': ['call(...args);'],
            'template literal': ['const s = `x`;'],
            'DOM, timer or wall-clock global': ['const t = performance.now();'],
            'Math.random (use the injected rng)': ['const r = Math.random();'],
        };
        for (const rule of [...PER_TICK, ...PURITY]) {
            const list = probes[rule.name];
            expect(list, `no probe for ${rule.name}`).toBeDefined();
            for (const probe of list) {
                expect(rule.pattern.test(codeOnly(probe)), `${rule.name}: ${probe}`).toBe(true);
                expect(rule.pattern.test(codeOnly(`// ${probe}`)), `${rule.name} in a comment: ${probe}`).toBe(false);
                if (!probe.includes('`')) {
                    expect(rule.pattern.test(codeOnly(`const s = '${probe.replace(/'/g, '')}';`)), `${rule.name} in a string: ${probe}`).toBe(false);
                }
            }
        }
        // Code that must NOT trip the per-tick rules: index access, type annotations, blocks, destructuring.
        const clean = codeOnly([
            'export function f(world: World, list: readonly Enemy[]): number {',
            '    const { ship } = world;',
            '    if (list[0].active) { return list[1].hp; }',
            '    for (let i = 0; i < list.length; i++) world.enemies[i].x += ship.x;',
            '    if (list[0].active && list[1].active) { ship.x = list[0].x || ship.x; }',
            '    if (Array.isArray(list)) { ship.x = Number(ship.x); }',
            '    return world.shots[world.shots.length - 1].vx;',
            '}',
        ].join('\n'));
        for (const rule of PER_TICK) expect(rule.pattern.test(clean), rule.name).toBe(false);
    });

    it('the import check reads names: it refuses an unscanned function or an unnamed import, and lets types through', () => {
        expect(IMPORTABLE.get(join(GAME_DIR, 'upgradePath.ts'))).toEqual(['capsuleKindOf', 'mainStepOf', 'isEligible']);
        expect(IMPORTABLE.get(join(GAME_DIR, 'rng.ts'))).toEqual(['randInt']);
        const refused: Record<string, readonly string[]> = {
            "import { capsuleKindOf, upgradeWindow } from '../upgradePath';": ['upgradeWindow from ../upgradePath'],
            "import { randInt as r, createRng } from '../rng';": ['createRng from ../rng'],
            "import {\n    levelSpec,\n    LADDER_LENGTH,\n} from '../levels';": ['LADDER_LENGTH from ../levels'],
            "export { upgradeWindow } from '../upgradePath';": ['upgradeWindow from ../upgradePath'],
            "import * as levels from '../levels';": ['an unnamed import of ../levels'],
            "import levels, { rungSpec } from '../levels';": ['an unnamed import of ../levels'],
            "export * from '../rng';": ['an unnamed import of ../rng'],
            "const m = await import('../upgradePath');": ['an unnamed import of ../upgradePath'],
        };
        for (const [source, expected] of Object.entries(refused)) {
            expect(unscannedImports('probe.ts', source), source).toEqual(expected.map(e => `probe.ts: ${e}`));
        }
        const allowed = [
            "import { capsuleKindOf } from '../upgradePath';",
            "import { levelSpec, rungSpec, type LevelSpec } from '../levels';",
            "import type { UpgradeStep } from '../upgradePath';",
            "import { createRng } from '../somewhereElse';",
            "// import { upgradeWindow } from '../upgradePath';",
            "import { WORLD_W } from '../types';",
        ];
        for (const source of allowed) expect(unscannedImports('probe.ts', source), source).toEqual([]);
    });
});

describe('sim boundary — purity (every sim file, and the helpers it imports)', () => {
    for (const rule of PURITY) {
        it(`has no ${rule.name}`, () => {
            expect(hits([...sources, ...outsideHelpers], rule)).toEqual([]);
        });
    }

    it('imports only from sim/ itself, ../types, ../config, ../levels, ../rng, ../ladder, ../pathLibrary and ../upgradePath', () => {
        const bad: string[] = [];
        for (const s of sources) {
            for (const spec of rawImports(s.path)) {
                const target = spec.startsWith('.') ? resolve(SIM_DIR, spec) : spec;
                const inSim = target.startsWith(SIM_DIR + sep);
                const allowed = ALLOWED_OUTSIDE.some(f => f === `${target}.ts` || f === target);
                if (!inSim && !allowed) bad.push(`${s.file}: ${spec}`);
            }
        }
        expect(bad).toEqual([]);
    });

    it('takes from levels.ts, rng.ts and upgradePath.ts only the functions scanned per tick, by name', () => {
        const bad = sources.flatMap(s => unscannedImports(s.file, readFileSync(s.path, 'utf8')));
        expect(bad).toEqual([]);
    });
});

describe('sim boundary — nothing allocates per tick', () => {
    for (const rule of PER_TICK) {
        it(`per-tick files have no ${rule.name}`, () => {
            expect(hits(perTick, rule)).toEqual([]);
        });
    }

    it('no per-tick file imports world.ts (the builder is unreachable from step)', () => {
        const bad = perTick.filter(s => rawImports(s.path).some(spec => /^\.\/world(\.ts)?$/.test(spec)));
        expect(bad.map(s => s.file)).toEqual([]);
    });

    it('preallocated.ts holds constants only: no function declaration runs per tick', () => {
        const pre = sources.find(s => s.file === 'preallocated.ts');
        expect(pre?.code).toBeDefined();
        expect(/^(export\s+)?function\b/m.test(pre?.code ?? '')).toBe(false);
    });

    for (const rule of PER_TICK) {
        it(`the per-tick helpers outside sim/ (levelSpec, rungSpec, randInt, the rng's next, capsuleKindOf, mainStepOf, isEligible) have no ${rule.name}`, () => {
            expect(helperBodies.map(b => b.code.trim() === '' ? b.file : null).filter(Boolean)).toEqual([]);
            expect(hits(helperBodies, rule)).toEqual([]);
        });
    }

    for (const file of DATA_ONLY) {
        it(`${file} declares no function, so what per-tick code reads from it is a plain constant`, () => {
            const data = outsideHelpers.find(s => s.file === file);
            expect(data?.code).toBeDefined();
            expect(/\bfunction\b|=>/.test(data?.code ?? 'function')).toBe(false);
        });
    }

    it('pathLibrary.ts exports no function, so per-tick code can only read its tables (and the pattern catches one)', () => {
        const EXPORTS_FUNCTION =
            /\bexport\s+(default\b|function\b|async\b|class\b|\{|\*)|\bexport\s+(const|let|var)\s+[\w$]+\s*(:[^=]*)?=\s*(async\s+)?(function\b|\([^)]*\)\s*=>|[\w$]+\s*=>)/;
        for (const probe of ['export function probe() {}', 'export const probe = () => 1;', 'export const f = x => x;', 'export { build };', 'export default build;']) {
            expect(EXPORTS_FUNCTION.test(codeOnly(probe)), probe).toBe(true);
        }
        expect(EXPORTS_FUNCTION.test(codeOnly('export const PATHS: Readonly<Paths> = Object.freeze(built);'))).toBe(false);
        const lib = outsideHelpers.find(s => s.file === 'pathLibrary.ts');
        expect(lib?.code).toBeDefined();
        expect(EXPORTS_FUNCTION.test(lib?.code ?? 'export function')).toBe(false);
    });
});
