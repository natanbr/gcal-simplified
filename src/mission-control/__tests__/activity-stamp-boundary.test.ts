// ============================================================
// Mission activity stamps — structural boundary pin (source-reading test,
// streak-writer-boundary style, on the TypeScript parser as
// settings-fixture-clock-boundary is).
//
// What this protects: two stamps on a mission, each with one writer,
// `stampMissionActivity` (missionActivity.ts), and nothing that clears them.
//   - `Mission.lastActiveAt` is how the scheduler knows today's occurrence
//     already ran: stamped on every start and end of a run, derived from the
//     `activeMission` transition. A stop records no outcome, so the stamp is the
//     only thing between a stopped mission and an instant restart (2026-09-22).
//   - `Mission.startsAtChangedAt` is how the scheduler knows a Settings save
//     moved the start time onto the run the phase already had: stamped from the
//     `startsAt` transition. Cleared (say in freshAttempt, beside the other
//     per-attempt fields) and a save hands the child a fresh full-timer attempt
//     again (2026-11-13).
//
// Both sit right beside fields that every mission-ending or new-attempt path
// clears. A tidy-up that clears or sets a stamp in a reducer case, in
// CANCEL_MISSION, in freshAttempt or in some NEW action, brings the bug back or
// splits the one writer in two. A new action is by definition not covered by
// an existing behavioural test, hence this guard.
//
// What counts as a write, and what the detector does not follow:
// fieldWrites.ts, beside this file. Also not covered here: the allowed files
// are exempt whole, so a second function in one of them passes.
//
// verifiedRedBy: add `lastActiveAt: undefined` to the CANCEL_MISSION case in
// mcReducer.ts — 'is written by no case of the reducer' names the case and fails;
// or write the field from missionStreak.ts — 'is not written anywhere outside the
// allowed files' names the file and line and fails. Add
// `startsAtChangedAt: undefined` to freshAttempt (store/missionAttempt.ts) — the
// outside-the-allowed-files case names store/missionAttempt.ts and fails (proven
// 2026-11-13). The line regexp this guard used before stayed green on three other
// writes in freshAttempt: a bare `startsAtChangedAt,`, `m.lastActiveAt ??= nowIso;`
// and `m.startsAtChangedAt ||= nowIso;`. On the parser each of them turns the
// guard red (proven 2026-12-02).
// In the detector, each of these turns the write-forms case red when removed:
// class fields, unwrapping a key, the conditional and the `??`/`||` key,
// recording assignment patterns (their reads are then flagged), the rest drop in
// a pattern, and the for-in/of head (proven 2026-12-02, Codex review of PR 218).
// A full Reset rebuilt field by field without the two stamps passes this guard
// and passed all of Mission Control's tests; store/mcReducer.reset-stamps.test.ts
// goes red on it (proven 2026-12-02).
// ============================================================

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeLines } from './fieldWrites';

const here = dirname(fileURLToPath(import.meta.url));
const mcRoot = resolve(here, '..');

function walk(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) walk(full, out);
        else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(full);
    }
    return out;
}

/**
 * Files allowed to write either field, each for a stated reason.
 *   types.ts               — the declaration.
 *   store/missionActivity.ts — the one writer.
 *   store/useMCStore.tsx   — hydration keeps a real past instant and drops anything else.
 */
const ALLOWED = new Set(['types.ts', 'store/missionActivity.ts', 'store/useMCStore.tsx']);

/** What breaks when the field is written elsewhere. */
const STAMPS = {
    lastActiveAt: 'a stopped mission restarts at once',
    startsAtChangedAt: 'a Settings save hands out a fresh attempt again',
} as const;

describe.each(Object.entries(STAMPS))('Mission.%s has exactly one writer', (field, breaks) => {
    const isWrite = (code: string) => writeLines(code, 'snippet.ts', field).length > 0;

    it('recognises every form of write, and not a read', () => {
        const writes = [
            `const next = { ...m, ${field}: undefined };`,
            `const next = { ...m, ${field} };`,
            `const next = { ...m, '${field}': undefined };`,
            `const next = { ...m, ['${field}']: undefined };`,
            `m.${field} = now;`,
            `m.${field} ??= [];`,
            `m.${field} ||= [];`,
            `m.${field} += 1;`,
            `m.${field}++;`,
            `stopped['${field}'] = undefined;`,
            `delete stopped['${field}'];`,
            `delete m.${field};`,
            `const { ${field}, ...rest } = m;`,
            `const { ${field}: dropped, ...rest } = m;`,
            `const { a, ${field}, ...rest } = m;`,
            `[m.${field}] = list;`,
            `({ other: m.${field} } = source);`,
            `m.${field}.length = 0;`,
            `m.${field}[0] = entry;`,
            `m.${field}[0].savedAt = now;`,
            `interface Copy { ${field}?: string }`,
            `delete next[flag ? '${field}' : 'other'];`,
            `delete next[key ?? '${field}'];`,
            `next[flag ? 'other' : '${field}'] = undefined;`,
            `const next = { ...m, [flag ? '${field}' : 'other']: undefined };`,
            `for (m.${field} of instants) {}`,
            `for (m.${field} in source) {}`,
            `class ResetPatch { ${field}: string | undefined = undefined }`,
            `class ResetPatch { constructor(public ${field}?: string) {} }`,
            `delete mission['${field}' as const];`,
            `m[('${field}')] = now;`,
            `const next = { ...m, ['${field}' as const]: undefined };`,
            `({ ${field}, ...rest } = m);`,
            `({ ${field}: dropped, ...rest } = m);`,
            `[{ ${field}, ...rest }] = list;`,
            ...['push', 'splice', 'pop', 'shift', 'unshift', 'sort', 'reverse', 'fill', 'copyWithin'].flatMap(fn => [
                `m.${field}.${fn}(entry);`,
                `m.${field}?.${fn}(entry);`,
                `m?.${field}.${fn}(entry);`,
                `m['${field}'].${fn}(entry);`,
                `m.${field}?.['${fn}'](entry);`,
            ]),
            `m.${field}!.sort();`,
            `(m.${field} as Entry[]).reverse();`,
        ];
        expect(writes.filter(code => !isWrite(code))).toEqual([]);

        const reads = [
            `const stamp = m?.${field};`,
            `if (m.${field} === x) return;`,
            `const { ${field} } = m;`,
            `const { ${field}: copy, other } = m;`,
            `const stamp = m[flag ? '${field}' : 'other'];`,
            `({ ${field} } = mission);`,
            `({ ${field}: copy } = mission);`,
            `({ ${field} = fallback } = mission);`,
            `[{ ${field} }] = list;`,
            `({ a: { ${field} } } = source);`,
            `({ a: { ${field} } = {} } = source);`,
            `for ({ ${field} } of list) {}`,
            `const list = m.${field} ?? [];`,
            `m.${field}?.map(w => w.savedAt);`,
            `m.${field}?.filter(Boolean).sort();`,
            `const sorted = [...(m.${field} ?? [])].sort();`,
            `const first = m.${field}?.[0];`,
            `const n = m.${field}.length + 1;`,
            `render(m.${field});`,
            `m.other = m.${field};`,
            `// m.${field} = now;`,
            `const text = 'm.${field} = now';`,
        ];
        expect(reads.filter(isWrite)).toEqual([]);
    });

    it('finds the one real writer, so the scan is not empty', () => {
        const text = readFileSync(join(mcRoot, 'store', 'missionActivity.ts'), 'utf-8');
        expect(writeLines(text, 'store/missionActivity.ts', field).length, `store/missionActivity.ts writes Mission.${field}`).toBeGreaterThan(0);
    });

    it('is not written anywhere outside the allowed files', () => {
        const offenders: string[] = [];
        for (const file of walk(mcRoot)) {
            const rel = relative(mcRoot, file).split(/[\\/]/).join('/');
            if (ALLOWED.has(rel)) continue;
            const text = readFileSync(file, 'utf-8');
            const lines = text.split('\n');
            for (const line of writeLines(text, file, field)) offenders.push(`${rel}:${line} — ${lines[line - 1]?.trim()}`);
        }
        expect(
            offenders,
            `These write Mission.${field}. Only stampMissionActivity may stamp it, and nothing ` +
            `may clear it, or ${breaks}:\n  ` + offenders.join('\n  '),
        ).toEqual([]);
    });

    it('is written by no case of the reducer, only by the wrapper through stampMissionActivity', () => {
        const source = readFileSync(join(mcRoot, 'store', 'mcReducer.ts'), 'utf-8');
        const lines = source.split('\n');
        const reducerStart = lines.findIndex(l => l.includes('function _mcReducer'));
        expect(reducerStart, 'could not locate _mcReducer').toBeGreaterThan(0);

        const writtenOn = new Set(writeLines(source, 'store/mcReducer.ts', field));
        const writingCases = new Set<string>();
        let currentCase = '(before any case)';
        lines.forEach((line, i) => {
            if (i < reducerStart) return;
            const caseMatch = /^\s*case\s+'([A-Z_]+)'/.exec(line);
            if (caseMatch) currentCase = caseMatch[1];
            if (writtenOn.has(i + 1)) writingCases.add(currentCase);
        });

        expect([...writingCases]).toEqual([]);
        expect(source, 'the exported mcReducer must run every result through stampMissionActivity')
            .toMatch(/stampMissionActivity\(state, _mcReducer\(state, action\)/);
    });
});
