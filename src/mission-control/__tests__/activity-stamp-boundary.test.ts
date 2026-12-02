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
// What counts as a write (writesOf): a property in an object literal, written
// out (`f: x`) or as a shorthand (`{ ...m, f }`); a member on the left of any
// assignment operator (`=`, `??=`, `||=`, `+=` ...), of `++`/`--`, of a delete
// or of a destructuring assignment, however it is reached (`m.f`, `m['f']`,
// `m.f.length`, `m.f[0]`); a call of an array mutator on the member (`push`,
// `splice`, `pop`, `shift`, `unshift`, `sort`, `reverse`, `fill`,
// `copyWithin`, optional chaining included), for a stamp that is ever an array;
// a rest-destructure that drops it; and a type member declaring it. A read is
// not a write.
// Known gap: an alias (`const list = m.f; list.push(x)`), `Object.assign` and
// `Object.defineProperty` are not followed.
//
// verifiedRedBy: add `lastActiveAt: undefined` to the CANCEL_MISSION case in
// mcReducer.ts — the third test names the case and fails; or write the field
// from missionStreak.ts — the second test names the file and line and fails.
// Add `startsAtChangedAt: undefined` to freshAttempt (store/missionAttempt.ts)
// — the second test names store/missionAttempt.ts and fails (proven 2026-11-13).
// The line regexp this guard used before stayed green on three other writes in
// freshAttempt: a bare `startsAtChangedAt,`, `m.lastActiveAt ??= nowIso;` and
// `m.startsAtChangedAt ||= nowIso;`. On the parser each of them turns the guard
// red (proven 2026-12-02).
// ============================================================

import { describe, it, expect } from 'vitest';
import ts from 'typescript';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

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

const MUTATORS = new Set(['push', 'splice', 'pop', 'shift', 'unshift', 'sort', 'reverse', 'fill', 'copyWithin']);

function unwrap(e: ts.Expression): ts.Expression {
    while (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isSatisfiesExpression(e) || ts.isNonNullExpression(e) || ts.isTypeAssertionExpression(e)) e = e.expression;
    return e;
}

/** The name a property access or an element access with a string key reaches: `.f`, `['f']`. */
function memberName(e: ts.Node): string | undefined {
    if (ts.isPropertyAccessExpression(e)) return e.name.text;
    if (ts.isElementAccessExpression(e) && ts.isStringLiteralLike(e.argumentExpression)) return e.argumentExpression.text;
    return undefined;
}

function keyName(name: ts.PropertyName | ts.BindingName): string | undefined {
    if (ts.isComputedPropertyName(name)) return ts.isStringLiteralLike(name.expression) ? name.expression.text : undefined;
    return ts.isIdentifier(name) || ts.isStringLiteralLike(name) || ts.isNumericLiteral(name) ? name.text : undefined;
}

/** Whether `e` is the member `field` or goes through it: `m.f`, `m?.['f']!`, `m.f.length`, `m.f[0].savedAt`. */
function reaches(e: ts.Expression, field: string): boolean {
    let cur = unwrap(e);
    while (ts.isPropertyAccessExpression(cur) || ts.isElementAccessExpression(cur)) {
        if (memberName(cur) === field) return true;
        cur = unwrap(cur.expression);
    }
    return false;
}

/** What an assignment (or a for-in/of head) stores into: the expression itself, or each member of a destructuring pattern. */
function targetsOf(e: ts.Expression): ts.Expression[] {
    const t = unwrap(e);
    if (ts.isArrayLiteralExpression(t)) return t.elements.flatMap(el => targetsOf(ts.isSpreadElement(el) ? el.expression : el));
    if (ts.isObjectLiteralExpression(t)) {
        return t.properties.flatMap(p => (ts.isPropertyAssignment(p) ? targetsOf(p.initializer) : ts.isSpreadAssignment(p) ? targetsOf(p.expression) : []));
    }
    return [t];
}

/** `const { f, ...rest } = m` (or `{ f: _, ...rest }`) copies `m` without `f`: a clear. */
function droppedByRest(el: ts.BindingElement, field: string): boolean {
    return ts.isObjectBindingPattern(el.parent) && el.dotDotDotToken === undefined
        && el.parent.elements.some(e => e.dotDotDotToken !== undefined)
        && keyName(el.propertyName ?? el.name) === field;
}

const isAssignment = (kind: ts.SyntaxKind) => kind >= ts.SyntaxKind.FirstAssignment && kind <= ts.SyntaxKind.LastAssignment;

/** The 1-based lines on which `field` is written in `file`, in any form (see the header). */
function writesOf(file: ts.SourceFile, field: string): number[] {
    const lines = new Set<number>();
    const hit = (n: ts.Node) => lines.add(file.getLineAndCharacterOfPosition(n.getStart(file)).line + 1);
    const writesTo = (target: ts.Expression) => { if (reaches(target, field)) hit(target); };
    const visit = (node: ts.Node): void => {
        if ((ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node) || ts.isPropertySignature(node)) && keyName(node.name) === field) hit(node);
        else if (ts.isBindingElement(node) && droppedByRest(node, field)) hit(node);
        else if (ts.isBinaryExpression(node) && isAssignment(node.operatorToken.kind)) targetsOf(node.left).forEach(writesTo);
        else if (ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) {
            if (node.operator === ts.SyntaxKind.PlusPlusToken || node.operator === ts.SyntaxKind.MinusMinusToken) writesTo(node.operand);
        } else if (ts.isDeleteExpression(node)) writesTo(node.expression);
        else if ((ts.isForInStatement(node) || ts.isForOfStatement(node)) && !ts.isVariableDeclarationList(node.initializer)) targetsOf(node.initializer).forEach(writesTo);
        else if (ts.isCallExpression(node)) {
            const callee = unwrap(node.expression);
            if ((ts.isPropertyAccessExpression(callee) || ts.isElementAccessExpression(callee)) && MUTATORS.has(memberName(callee) ?? '') && reaches(callee.expression, field)) hit(node);
        }
        ts.forEachChild(node, visit);
    };
    visit(file);
    return [...lines].sort((a, b) => a - b);
}

/** The lines on which the source text `text`, a file called `name`, writes `field`. */
function writeLines(text: string, name: string, field: string): number[] {
    if (!text.includes(field)) return [];
    const kind = name.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    return writesOf(ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true, kind), field);
}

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
